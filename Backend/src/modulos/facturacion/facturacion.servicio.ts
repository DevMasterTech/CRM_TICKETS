import { Inject, Injectable } from '@nestjs/common';
import { ErrorRecursoNoEncontrado } from '../../comun/excepciones/errores-dominio';
import {
  CarteraErp,
  ERP_PUERTO,
  ErpPuerto,
  FormaPagoErp,
  LineaTransaccionErp,
  ProductoErp,
  SucursalErp,
  VendedorErp,
} from './dominio/erp.puerto';
import {
  EstadoFactura,
  FacturaDetalle,
  FacturaResumen,
  FiltrosFactura,
  LineaFactura,
  normalizarNumero,
} from './dominio/factura';

/** Catalogos resueltos, para no pedirlos linea por linea. */
interface Catalogos {
  productos: Map<string, ProductoErp>;
  sucursales: Map<string, SucursalErp>;
  vendedores: Map<string, VendedorErp>;
  formasPago: Map<string, FormaPagoErp>;
  cartera: Map<string, CarteraErp>;
}

/**
 * Armado de facturas a partir de las lineas del ERP.
 *
 * Toda la aritmetica vive aqui y en un solo sitio: los totales de la factura NO
 * los da el ERP, se suman de sus lineas. Tenerlo centralizado evita que el
 * listado y el detalle muestren cifras distintas para la misma factura.
 */
@Injectable()
export class FacturacionServicio {
  constructor(
    @Inject(ERP_PUERTO)
    private readonly erp: ErpPuerto,
  ) {}

  /** Facturas del rango, ya filtradas y ordenadas de la mas reciente a la mas antigua. */
  async listar(filtros: FiltrosFactura): Promise<FacturaResumen[]> {
    const { facturas } = await this.construir(filtros);
    return facturas.map(({ lineas: _lineas, ...resumen }) => resumen);
  }

  /**
   * Una factura con su detalle.
   *
   * Hace falta el rango de fechas porque el ERP no permite pedir un documento
   * por su numero: solo acepta fechas. Es la limitacion documentada en
   * documentos/requerimientos-api-insoft.md.
   */
  async obtener(
    numero: string,
    desde: string,
    hasta: string,
  ): Promise<FacturaDetalle> {
    const buscado = normalizarNumero(numero);

    const { facturas } = await this.construir({ desde, hasta });
    const factura = facturas.find((f) => f.numeroNormalizado === buscado);

    if (!factura) {
      throw new ErrorRecursoNoEncontrado('la factura', numero);
    }

    return factura;
  }

  /** Sucursales del ERP, para alimentar el filtro de la interfaz. */
  async listarSucursales(): Promise<SucursalErp[]> {
    const sucursales = await this.erp.obtenerSucursales();

    return [...sucursales.values()]
      .filter((sucursal) => sucursal.activa)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  // -------------------------------------------------------------------------

  private async construir(
    filtros: FiltrosFactura,
  ): Promise<{ facturas: FacturaDetalle[] }> {
    const [lineas, catalogos] = await Promise.all([
      this.erp.listarLineasVenta(filtros.desde, filtros.hasta),
      this.cargarCatalogos(filtros.hasta),
    ]);

    const agrupadas = this.agrupar(lineas);

    const facturas = [...agrupadas.values()]
      .map((grupo) => this.componer(grupo, catalogos))
      .filter((factura) => this.pasaFiltros(factura, filtros))
      // Mas reciente primero, y a igual fecha por numero, para que el orden sea
      // estable entre consultas y no baile en la pantalla.
      .sort(
        (a, b) =>
          b.fecha.localeCompare(a.fecha) || b.numero.localeCompare(a.numero),
      );

    return { facturas };
  }

  /**
   * Los catalogos se piden en paralelo y ninguno es indispensable.
   *
   * Si el catalogo de productos falla, la factura se muestra con los codigos en
   * lugar de los nombres: es peor no ver la factura que verla sin descripciones.
   * La cartera es la mas probable de fallar (es el endpoint mas lento) y sin
   * ella el estado queda en DESCONOCIDO, que es la verdad.
   */
  private async cargarCatalogos(fechaCorte: string): Promise<Catalogos> {
    const [productos, sucursales, vendedores, formasPago, cartera] =
      await Promise.all([
        this.erp.obtenerProductos().catch(() => new Map<string, ProductoErp>()),
        this.erp.obtenerSucursales().catch(() => new Map<string, SucursalErp>()),
        this.erp.obtenerVendedores().catch(() => new Map<string, VendedorErp>()),
        this.erp.obtenerFormasPago().catch(() => new Map<string, FormaPagoErp>()),
        this.erp.obtenerCartera(fechaCorte).catch(() => null),
      ]);

    return {
      productos,
      sucursales,
      vendedores,
      formasPago,
      // Un mapa vacio y "no se pudo consultar" son cosas distintas: con null se
      // distingue "sin saldo" de "no lo sabemos".
      cartera: cartera ?? new Map(),
    };
  }

  /** Agrupa las lineas por documento, conservando el orden de llegada. */
  private agrupar(
    lineas: LineaTransaccionErp[],
  ): Map<string, LineaTransaccionErp[]> {
    const mapa = new Map<string, LineaTransaccionErp[]>();

    for (const linea of lineas) {
      const clave = normalizarNumero(linea.numeroDocumento);
      const grupo = mapa.get(clave);

      if (grupo) grupo.push(linea);
      else mapa.set(clave, [linea]);
    }

    return mapa;
  }

  /** Convierte un grupo de lineas en una factura con su cabecera y su detalle. */
  private componer(
    grupo: LineaTransaccionErp[],
    catalogos: Catalogos,
  ): FacturaDetalle {
    const primera = grupo[0];

    const lineas: LineaFactura[] = grupo.map((linea) => {
      const producto = catalogos.productos.get(linea.codigoProducto);

      return {
        codigoProducto: linea.codigoProducto,
        // Sin catalogo se muestra el codigo: es peor una fila en blanco.
        descripcion: producto?.nombre ?? linea.codigoProducto,
        marca: producto?.marca ?? null,
        unidadMedida: producto?.unidadMedida ?? null,

        cantidad: linea.cantidad,
        precioUnitario: redondear(linea.precioUnitario, 4),
        descuento: redondear(linea.descuento),
        subtotal: redondear(linea.ventaNeta),
        impuesto: redondear(linea.impuesto),
        total: redondear(linea.ventaNeta + linea.impuesto),

        tipoPrecio: linea.tipoPrecio,
      };
    });

    const subtotal = redondear(sumar(lineas, (l) => l.subtotal));
    const impuesto = redondear(sumar(lineas, (l) => l.impuesto));

    const numeroNormalizado = normalizarNumero(primera.numeroDocumento);
    const enCartera = catalogos.cartera.get(numeroNormalizado);

    const sinCartera = catalogos.cartera.size === 0;
    const estado: EstadoFactura = sinCartera
      ? 'DESCONOCIDO'
      : enCartera
        ? 'PENDIENTE'
        : 'SIN_SALDO';

    const sucursal = catalogos.sucursales.get(primera.codigoSucursal);
    const vendedor =
      primera.codigoVendedor === null
        ? null
        : catalogos.vendedores.get(String(primera.codigoVendedor));
    const formaPago =
      primera.codigoFormaPago === null
        ? null
        : catalogos.formasPago.get(primera.codigoFormaPago);

    return {
      numero: primera.numeroDocumento,
      numeroNormalizado,
      fecha: primera.fechaTransaccion,

      identificacionCliente: primera.identificacionCliente,
      // El nombre solo llega por la cartera; el endpoint de transacciones no lo
      // trae. Por eso queda nulo en las facturas ya cobradas.
      nombreCliente: enCartera?.nombreCliente ?? null,

      codigoSucursal: primera.codigoSucursal,
      nombreSucursal: sucursal?.nombre ?? null,

      nombreVendedor: vendedor?.nombre ?? null,
      formaPago: formaPago?.nombre ?? null,
      tipoVenta: primera.tipoVenta,

      cantidadItems: lineas.length,
      subtotal,
      impuesto,
      total: redondear(subtotal + impuesto),

      saldo: redondear(enCartera?.saldo ?? 0),
      estado,
      // Siempre falso mientras el ERP no entregue el estado real: "sin saldo" es
      // una inferencia y una factura ANULADA se veria igual que una pagada.
      estadoConfiable: false,

      lineas,
    };
  }

  private pasaFiltros(factura: FacturaDetalle, filtros: FiltrosFactura): boolean {
    if (filtros.codigoSucursal && factura.codigoSucursal !== filtros.codigoSucursal) {
      return false;
    }

    if (filtros.estado && factura.estado !== filtros.estado) {
      return false;
    }

    if (
      filtros.identificacionCliente &&
      !factura.identificacionCliente.includes(filtros.identificacionCliente)
    ) {
      return false;
    }

    if (filtros.numero) {
      // Se compara sobre el numero normalizado y tambien sobre el original, para
      // que sirva tanto "38323" como "000038323" o "001-200-38323".
      const buscado = filtros.numero.trim().toUpperCase();
      const normalizadoBuscado = normalizarNumero(buscado);

      const coincide =
        factura.numero.toUpperCase().includes(buscado) ||
        factura.numeroNormalizado.includes(normalizadoBuscado) ||
        // Ultimo recurso: comparar solo el secuencial sin ceros, que es lo que
        // la gente dicta por telefono.
        factura.numeroNormalizado.split('-').pop() ===
          String(Number.parseInt(buscado.replace(/\D/g, ''), 10));

      if (!coincide) return false;
    }

    return true;
  }
}

function sumar<T>(lista: T[], valor: (item: T) => number): number {
  return lista.reduce((total, item) => total + valor(item), 0);
}

/** Redondeo a dos decimales por defecto, evitando el arrastre de coma flotante. */
function redondear(valor: number, decimales = 2): number {
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
}
