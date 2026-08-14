import { Injectable } from '@nestjs/common';
import { ErrorReglaNegocio } from '../../../comun/excepciones/errores-dominio';
import { normalizarNumero } from '../dominio/factura';
import {
  CarteraErp,
  ErpPuerto,
  FormaPagoErp,
  LineaTransaccionErp,
  ProductoErp,
  SucursalErp,
  VendedorErp,
} from '../dominio/erp.puerto';

/**
 * Adaptador de ERP simulado, para trabajar sin la API real.
 *
 * Se activa cuando ERP_URL esta vacio (ver facturacion.modulo.ts). Existe por un
 * motivo concreto: el flujo del CRM es "factura -> articulos -> ticket", y hay
 * categorias que EXIGEN factura. Sin ERP no se podria registrar un mantenimiento
 * ni probar la pantalla, asi que la alternativa a este archivo seria dejar la
 * mitad del sistema inaccesible hasta que Insoft entregue la credencial.
 *
 * Dos decisiones que lo hacen util y no un estorbo:
 *
 *  1. Es DETERMINISTA. Los datos se derivan del numero de documento, no de
 *     Math.random: la misma factura devuelve siempre los mismos articulos y los
 *     mismos precios. Con datos al azar, recargar la pantalla cambiaria el
 *     precio de un equipo y un ticket ya guardado dejaria de cuadrar con su
 *     factura.
 *  2. Usa las identificaciones de los clientes de `npm run semilla:demo`. El CRM
 *     cruza ERP y clientes por la identificacion; si no coincidiera, la pantalla
 *     diria "el cliente no esta registrado" y el flujo no se podria recorrer.
 *
 * NO imita los defectos del ERP real que ya estan documentados (numeros con dos
 * formatos, campos siempre nulos, ausencia del estado ANULADO). Eso lo absorbe
 * InsoftAdaptador, que es donde corresponde. Aqui los datos salen limpios.
 */
@Injectable()
export class ErpSimuladoAdaptador implements ErpPuerto {
  /** Origen de la numeracion. Fija el secuencial de cada fecha. */
  private static readonly ORIGEN = Date.UTC(2020, 0, 1);

  /** Primer secuencial. Se parece a los numeros reales para no desconcertar. */
  private static readonly SECUENCIAL_BASE = 30_000;

  /** Facturas emitidas por dia. */
  private static readonly FACTURAS_POR_DIA = 3;

  /**
   * Tope del rango consultable.
   *
   * El ERP real tampoco admite rangos amplios sin agotar la espera. Limitarlo
   * aqui tambien mantiene honesto el simulador: si la pantalla funciona con un
   * rango de dos anos contra datos inventados pero muere contra el ERP, el
   * simulador estaria ocultando el problema en lugar de anticiparlo.
   */
  private static readonly DIAS_MAXIMOS = 366;

  /** IVA vigente en Ecuador. */
  private static readonly IVA = 0.15;

  /**
   * Catalogo. Son equipos de seguridad y redes, el giro real de la empresa: un
   * catalogo de "Producto A / Producto B" no permitiria juzgar si la pantalla se
   * lee bien con descripciones de verdad, que son largas.
   */
  private static readonly PRODUCTOS: (ProductoErp & { precio: number })[] = [
    {
      codigo: 'THC-B120-P',
      nombre: 'CAMARA TUBO 1080P 20M LENTE 2.8MM HILOOK',
      marca: 'HILOOK',
      unidadMedida: 'UNIDAD',
      precio: 10.44,
    },
    {
      codigo: 'THC-T120-PS',
      nombre: 'CAMARA DOMO 1080P 20M AUDIO LENTE 2.8MM HILOOK',
      marca: 'HILOOK',
      unidadMedida: 'UNIDAD',
      precio: 12.9,
    },
    {
      codigo: 'DVR-104G-K1',
      nombre: 'GRABADOR DVR 4 CANALES 1080P LITE HILOOK',
      marca: 'HILOOK',
      unidadMedida: 'UNIDAD',
      precio: 38.75,
    },
    {
      codigo: 'NVR-108MH-C',
      nombre: 'GRABADOR NVR 8 CANALES 4K 1 BAHIA HIKVISION',
      marca: 'HIKVISION',
      unidadMedida: 'UNIDAD',
      precio: 96.2,
    },
    {
      codigo: 'HDD-PURPLE-2TB',
      nombre: 'DISCO DURO 2TB PURPLE VIDEOVIGILANCIA WD',
      marca: 'WESTERN DIGITAL',
      unidadMedida: 'UNIDAD',
      precio: 68.4,
    },
    {
      codigo: 'FUENTE-12V-10A',
      nombre: 'FUENTE DE PODER 12V 10A CON DISTRIBUIDOR 9 SALIDAS',
      marca: 'GENERICO',
      unidadMedida: 'UNIDAD',
      precio: 15.6,
    },
    {
      codigo: 'CABLE-UTP-CAT6',
      nombre: 'CABLE UTP CATEGORIA 6 EXTERIOR ROLLO 305M',
      marca: 'NEXXT',
      unidadMedida: 'ROLLO',
      precio: 112.0,
    },
    {
      codigo: 'SW-POE-8P',
      nombre: 'SWITCH POE 8 PUERTOS 10/100 + 2 UPLINK GIGABIT',
      marca: 'TP-LINK',
      unidadMedida: 'UNIDAD',
      precio: 54.3,
    },
    {
      codigo: 'UPS-1200VA',
      nombre: 'UPS 1200VA 650W CON REGULADOR 8 TOMAS',
      marca: 'FORZA',
      unidadMedida: 'UNIDAD',
      precio: 89.9,
    },
    {
      codigo: 'MANO-OBRA-INST',
      nombre: 'MANO DE OBRA INSTALACION Y CONFIGURACION',
      marca: null,
      unidadMedida: 'SERVICIO',
      precio: 35.0,
    },
  ];

  /**
   * Clientes. Las identificaciones son EXACTAMENTE las de `semilla.ts`: el CRM
   * cruza ERP y clientes por ese campo y sin coincidencia el flujo se corta.
   */
  private static readonly CLIENTES = [
    { codigo: 1001, identificacion: '1791234567001', nombre: 'COMERCIAL ANDINA CIA. LTDA.' },
    {
      codigo: 1002,
      identificacion: '0991234567001',
      nombre: 'DISTRIBUIDORA DEL LITORAL S.A.',
    },
    { codigo: 1003, identificacion: '0191234567001', nombre: 'TEXTILES DEL AUSTRO' },
    {
      codigo: 1004,
      identificacion: '0991876543001',
      nombre: 'AGROINDUSTRIAL MILAGRO S.A.',
    },
  ];

  private static readonly SUCURSALES: SucursalErp[] = [
    { codigo: '001', nombre: 'QUITO MATRIZ', activa: true },
    { codigo: '002', nombre: 'GUAYAQUIL', activa: true },
    { codigo: '003', nombre: 'CUENCA', activa: true },
  ];

  private static readonly VENDEDORES: VendedorErp[] = [
    { codigo: '10', nombre: 'MARIA FERNANDA CEVALLOS' },
    { codigo: '11', nombre: 'JORGE ANDRES PAREDES' },
    { codigo: '12', nombre: 'DIANA CAROLINA VERA' },
  ];

  private static readonly FORMAS_PAGO: FormaPagoErp[] = [
    { codigo: '01', nombre: 'CONTADO' },
    { codigo: '02', nombre: 'CREDITO 30 DIAS' },
    { codigo: '03', nombre: 'TARJETA DE CREDITO' },
  ];

  // -------------------------------------------------------------------------
  // Lineas de venta
  // -------------------------------------------------------------------------

  async listarLineasVenta(
    desde: string,
    hasta: string,
  ): Promise<LineaTransaccionErp[]> {
    const inicio = ErpSimuladoAdaptador.aFecha(desde);
    const fin = ErpSimuladoAdaptador.aFecha(hasta);

    if (fin < inicio) {
      throw new ErrorReglaNegocio(
        'La fecha inicial del rango es posterior a la final.',
      );
    }

    const dias = Math.floor((fin - inicio) / 86_400_000) + 1;

    if (dias > ErpSimuladoAdaptador.DIAS_MAXIMOS) {
      throw new ErrorReglaNegocio(
        `El rango consultado abarca ${dias} dias y el maximo es ` +
          `${ErpSimuladoAdaptador.DIAS_MAXIMOS}. Acota las fechas.`,
      );
    }

    const lineas: LineaTransaccionErp[] = [];

    for (let dia = 0; dia < dias; dia++) {
      const fecha = inicio + dia * 86_400_000;

      for (const secuencial of ErpSimuladoAdaptador.secuencialesDe(fecha)) {
        lineas.push(...ErpSimuladoAdaptador.lineasDe(secuencial, fecha));
      }
    }

    return lineas;
  }

  // -------------------------------------------------------------------------
  // Catalogos
  // -------------------------------------------------------------------------

  async obtenerProductos(): Promise<Map<string, ProductoErp>> {
    return new Map(
      ErpSimuladoAdaptador.PRODUCTOS.map(({ precio: _precio, ...producto }) => [
        producto.codigo,
        producto,
      ]),
    );
  }

  async obtenerSucursales(): Promise<Map<string, SucursalErp>> {
    return new Map(
      ErpSimuladoAdaptador.SUCURSALES.map((sucursal) => [sucursal.codigo, sucursal]),
    );
  }

  async obtenerVendedores(): Promise<Map<string, VendedorErp>> {
    return new Map(
      ErpSimuladoAdaptador.VENDEDORES.map((vendedor) => [vendedor.codigo, vendedor]),
    );
  }

  async obtenerFormasPago(): Promise<Map<string, FormaPagoErp>> {
    return new Map(
      ErpSimuladoAdaptador.FORMAS_PAGO.map((forma) => [forma.codigo, forma]),
    );
  }

  // -------------------------------------------------------------------------
  // Cartera
  // -------------------------------------------------------------------------

  /**
   * Saldos pendientes al corte.
   *
   * Se cubre el ano anterior a la fecha de corte, que es el mismo tope que
   * admite el listado: asi una factura del rango consultado siempre tiene una
   * respuesta de cartera y su estado no queda en DESCONOCIDO por un hueco del
   * simulador.
   *
   * Un tercio de las facturas queda con saldo. Hace falta que convivan los tres
   * estados: si todas estuvieran pagadas, la columna de estado se veria bien en
   * la pantalla sin haberse probado nunca.
   */
  async obtenerCartera(fechaCorte: string): Promise<Map<string, CarteraErp>> {
    const corte = ErpSimuladoAdaptador.aFecha(fechaCorte);
    const mapa = new Map<string, CarteraErp>();

    for (let dia = ErpSimuladoAdaptador.DIAS_MAXIMOS - 1; dia >= 0; dia--) {
      const fecha = corte - dia * 86_400_000;

      for (const secuencial of ErpSimuladoAdaptador.secuencialesDe(fecha)) {
        if (secuencial % 3 !== 0) continue;

        const lineas = ErpSimuladoAdaptador.lineasDe(secuencial, fecha);
        const numero = lineas[0].numeroDocumento;

        const saldo = redondear(
          lineas.reduce((total, linea) => total + linea.ventaNeta + linea.impuesto, 0),
        );

        mapa.set(normalizarNumero(numero), {
          numeroDocumento: numero,
          nombreCliente: ErpSimuladoAdaptador.clienteDe(secuencial).nombre,
          saldo,
        });
      }
    }

    return mapa;
  }

  // -------------------------------------------------------------------------
  // Generacion determinista
  // -------------------------------------------------------------------------

  /** Secuenciales emitidos en una fecha. Derivan del dia, no de un contador. */
  private static secuencialesDe(fecha: number): number[] {
    const dias = Math.floor((fecha - ErpSimuladoAdaptador.ORIGEN) / 86_400_000);
    const base =
      ErpSimuladoAdaptador.SECUENCIAL_BASE + dias * ErpSimuladoAdaptador.FACTURAS_POR_DIA;

    return Array.from(
      { length: ErpSimuladoAdaptador.FACTURAS_POR_DIA },
      (_valor, indice) => base + indice,
    );
  }

  private static clienteDe(secuencial: number) {
    return ErpSimuladoAdaptador.CLIENTES[
      secuencial % ErpSimuladoAdaptador.CLIENTES.length
    ];
  }

  /**
   * Lineas de una factura.
   *
   * Todo sale del secuencial: los articulos, sus cantidades y el cliente. Es lo
   * que hace que la factura 30012 tenga hoy los mismos cuatro articulos que
   * manana, que es la unica forma de que un ticket guardado siga cuadrando con
   * ella.
   */
  private static lineasDe(secuencial: number, fecha: number): LineaTransaccionErp[] {
    const cliente = ErpSimuladoAdaptador.clienteDe(secuencial);
    const sucursal =
      ErpSimuladoAdaptador.SUCURSALES[secuencial % ErpSimuladoAdaptador.SUCURSALES.length];
    const vendedor =
      ErpSimuladoAdaptador.VENDEDORES[secuencial % ErpSimuladoAdaptador.VENDEDORES.length];
    const formaPago =
      ErpSimuladoAdaptador.FORMAS_PAGO[
        secuencial % ErpSimuladoAdaptador.FORMAS_PAGO.length
      ];

    const numeroDocumento = `${sucursal.codigo}-200-${secuencial}`;
    const fechaTransaccion = new Date(fecha).toISOString().slice(0, 10);

    // De 2 a 5 articulos. Una factura de un solo item no ejercita el caso que
    // importa: elegir CUALES de varios articulos se van a intervenir.
    const cantidadLineas = 2 + (secuencial % 4);
    const total = ErpSimuladoAdaptador.PRODUCTOS.length;

    return Array.from({ length: cantidadLineas }, (_valor, indice) => {
      // El paso 3 y las 10 posiciones del catalogo no tienen divisor comun, asi
      // que las posiciones no se repiten dentro de una misma factura. Repetir un
      // producto chocaria contra la restriccion unica de items_factura_ticket.
      const producto =
        ErpSimuladoAdaptador.PRODUCTOS[(secuencial * 7 + indice * 3) % total];

      const cantidad = 1 + ((secuencial + indice) % 4);
      const ventaNeta = redondear(cantidad * producto.precio);

      return {
        numeroDocumento,
        // 18 es FACTURA, el unico tipo que InsoftAdaptador considera venta.
        codigoTipoDocumento: '18',
        tipoDocumento: 'FACTURA',
        fechaTransaccion,

        codigoCliente: cliente.codigo,
        identificacionCliente: cliente.identificacion,

        codigoSucursal: sucursal.codigo,
        codigoVendedor: vendedor.codigo,
        codigoFormaPago: formaPago.codigo,
        tipoVenta: formaPago.codigo === '02' ? 'CREDITO' : 'CONTADO',
        tipoPrecio: 'LISTA',

        codigoProducto: producto.codigo,
        cantidad,
        precioUnitario: producto.precio,
        descuento: 0,
        ventaNeta,
        impuesto: redondear(ventaNeta * ErpSimuladoAdaptador.IVA),
      };
    });
  }

  /** Convierte 'AAAA-MM-DD' a milisegundos UTC a medianoche. */
  private static aFecha(texto: string): number {
    const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto).trim());

    if (!partes) {
      throw new ErrorReglaNegocio(
        `La fecha "${texto}" no tiene el formato AAAA-MM-DD.`,
      );
    }

    return Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  }
}

/** Redondeo a dos decimales, evitando el arrastre de coma flotante. */
function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}
