import { ErrorReglaNegocio } from '../../../comun/excepciones/errores-dominio';
import { normalizarNumero } from '../dominio/factura';
import { ErpSimuladoAdaptador } from './erp-simulado.adaptador';

/**
 * Pruebas del ERP simulado.
 *
 * Lo que se prueba no es "que devuelva datos": es el DETERMINISMO. Un simulador
 * con datos al azar pasaria cualquier prueba de forma y aun asi romperia el
 * sistema, porque un ticket guardado dejaria de cuadrar con su factura en cuanto
 * alguien recargara la pantalla. Esa es la unica propiedad de la que depende el
 * resto, y es la que se verifica aqui.
 */
describe('ErpSimuladoAdaptador', () => {
  const adaptador = new ErpSimuladoAdaptador();

  const DESDE = '2026-06-01';
  const HASTA = '2026-06-02';

  describe('determinismo', () => {
    it('devuelve exactamente las mismas lineas en dos consultas iguales', async () => {
      const primera = await adaptador.listarLineasVenta(DESDE, HASTA);
      const segunda = await adaptador.listarLineasVenta(DESDE, HASTA);

      expect(primera).toEqual(segunda);
    });

    it('devuelve la misma factura aunque el rango consultado sea distinto', async () => {
      // Es el caso real: se busca una factura con un rango de 90 dias y luego se
      // abre su detalle con otro. Si los datos dependieran del rango, el detalle
      // mostraria otros articulos que el listado.
      const estrecho = await adaptador.listarLineasVenta('2026-06-01', '2026-06-01');
      const amplio = await adaptador.listarLineasVenta('2026-05-01', '2026-06-30');

      const numero = estrecho[0].numeroDocumento;

      expect(amplio.filter((linea) => linea.numeroDocumento === numero)).toEqual(
        estrecho.filter((linea) => linea.numeroDocumento === numero),
      );
    });

    it('crea un adaptador nuevo sin cambiar los datos', async () => {
      // Sin esto, un estado interno acumulado entre llamadas pasaria inadvertido:
      // las dos consultas anteriores comparten instancia.
      const lineas = await adaptador.listarLineasVenta(DESDE, HASTA);
      const otras = await new ErpSimuladoAdaptador().listarLineasVenta(DESDE, HASTA);

      expect(otras).toEqual(lineas);
    });
  });

  describe('forma de las facturas', () => {
    it('agrupa las lineas en facturas de dos a cinco articulos distintos', async () => {
      const lineas = await adaptador.listarLineasVenta(DESDE, HASTA);

      const porFactura = new Map<string, string[]>();
      for (const linea of lineas) {
        const codigos = porFactura.get(linea.numeroDocumento) ?? [];
        codigos.push(linea.codigoProducto);
        porFactura.set(linea.numeroDocumento, codigos);
      }

      expect(porFactura.size).toBeGreaterThan(0);

      for (const codigos of porFactura.values()) {
        // Varias lineas: elegir CUALES articulos se intervienen es justamente lo
        // que la pantalla tiene que permitir, y con un solo item no se ejercita.
        expect(codigos.length).toBeGreaterThanOrEqual(2);
        expect(codigos.length).toBeLessThanOrEqual(5);

        // Sin repetidos: items_factura_ticket tiene una restriccion unica por
        // (ticket, factura, producto) y un duplicado la haria fallar al guardar.
        expect(new Set(codigos).size).toBe(codigos.length);
      }
    });

    it('emite solo facturas, nunca notas de credito', async () => {
      const lineas = await adaptador.listarLineasVenta(DESDE, HASTA);

      // 18 es el unico tipo que InsoftAdaptador considera venta; otro valor
      // quedaria filtrado y el simulador no devolveria nada.
      expect(lineas.every((linea) => linea.codigoTipoDocumento === '18')).toBe(true);
    });

    it('usa identificaciones de cliente de 13 digitos', async () => {
      const lineas = await adaptador.listarLineasVenta(DESDE, HASTA);

      // El CRM cruza ERP y clientes por este campo: si no coincidiera con los de
      // la semilla, la pantalla diria "el cliente no esta registrado".
      for (const linea of lineas) {
        expect(linea.identificacionCliente).toMatch(/^\d{13}$/);
      }
    });

    it('respeta el rango de fechas pedido', async () => {
      const lineas = await adaptador.listarLineasVenta(DESDE, HASTA);

      for (const linea of lineas) {
        expect(linea.fechaTransaccion >= DESDE).toBe(true);
        expect(linea.fechaTransaccion <= HASTA).toBe(true);
      }
    });

    it('pone valor en los campos que el CRM usa para calcular totales', async () => {
      const lineas = await adaptador.listarLineasVenta(DESDE, HASTA);

      for (const linea of lineas) {
        expect(linea.cantidad).toBeGreaterThan(0);
        expect(linea.precioUnitario).toBeGreaterThan(0);
        expect(linea.ventaNeta).toBeGreaterThan(0);
        expect(linea.impuesto).toBeGreaterThan(0);
      }
    });
  });

  describe('rangos invalidos', () => {
    it('rechaza un rango al reves', async () => {
      await expect(
        adaptador.listarLineasVenta('2026-06-30', '2026-06-01'),
      ).rejects.toThrow(ErrorReglaNegocio);
    });

    it('rechaza un rango mas largo que el tope', async () => {
      // El ERP real tampoco aguanta rangos amplios: si el simulador los admitiera,
      // la pantalla pareceria funcionar y moriria contra Insoft.
      await expect(
        adaptador.listarLineasVenta('2020-01-01', '2026-06-01'),
      ).rejects.toThrow(ErrorReglaNegocio);
    });

    it('rechaza una fecha con otro formato', async () => {
      await expect(
        adaptador.listarLineasVenta('01/06/2026', '2026-06-02'),
      ).rejects.toThrow(ErrorReglaNegocio);
    });
  });

  describe('catalogos', () => {
    it('resuelve todos los codigos de producto que aparecen en las lineas', async () => {
      const [lineas, productos] = await Promise.all([
        adaptador.listarLineasVenta(DESDE, HASTA),
        adaptador.obtenerProductos(),
      ]);

      // Un codigo sin producto se mostraria como una fila con el codigo en lugar
      // de la descripcion: es el caso "cero huerfanos" que se verifico contra el
      // ERP real y que el simulador debe cumplir tambien.
      for (const linea of lineas) {
        expect(productos.has(linea.codigoProducto)).toBe(true);
      }
    });

    it('resuelve la sucursal, el vendedor y la forma de pago de cada linea', async () => {
      const [lineas, sucursales, vendedores, formasPago] = await Promise.all([
        adaptador.listarLineasVenta(DESDE, HASTA),
        adaptador.obtenerSucursales(),
        adaptador.obtenerVendedores(),
        adaptador.obtenerFormasPago(),
      ]);

      for (const linea of lineas) {
        expect(sucursales.has(linea.codigoSucursal)).toBe(true);
        expect(vendedores.has(String(linea.codigoVendedor))).toBe(true);
        expect(formasPago.has(String(linea.codigoFormaPago))).toBe(true);
      }
    });

    it('no expone el precio interno del catalogo', async () => {
      const productos = await adaptador.obtenerProductos();

      // El precio de una linea es el FACTURADO, no el del catalogo. Exponerlo
      // invitaria a leerlo de ahi y a mostrar el de hoy en un ticket antiguo.
      for (const producto of productos.values()) {
        expect(producto).not.toHaveProperty('precio');
      }
    });
  });

  describe('cartera', () => {
    it('indexa por numero normalizado, para poder cruzar con las lineas', async () => {
      const cartera = await adaptador.obtenerCartera(HASTA);

      expect(cartera.size).toBeGreaterThan(0);

      for (const [clave, documento] of cartera) {
        expect(clave).toBe(normalizarNumero(documento.numeroDocumento));
      }
    });

    it('deja con saldo solo a una parte de las facturas del rango', async () => {
      const [lineas, cartera] = await Promise.all([
        adaptador.listarLineasVenta(DESDE, HASTA),
        adaptador.obtenerCartera(HASTA),
      ]);

      const numeros = [
        ...new Set(lineas.map((linea) => normalizarNumero(linea.numeroDocumento))),
      ];

      const conSaldo = numeros.filter((numero) => cartera.has(numero));

      // Ni todas ni ninguna: hacen falta los dos casos para que la pantalla se
      // pruebe con facturas pendientes y pagadas a la vez.
      expect(conSaldo.length).toBeGreaterThan(0);
      expect(conSaldo.length).toBeLessThan(numeros.length);
    });

    it('cobra saldo positivo en los documentos pendientes', async () => {
      const cartera = await adaptador.obtenerCartera(HASTA);

      for (const documento of cartera.values()) {
        expect(documento.saldo).toBeGreaterThan(0);
        expect(documento.nombreCliente).not.toBe('');
      }
    });
  });
});
