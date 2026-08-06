/**
 * Puerto hacia el ERP.
 *
 * El servicio de facturacion depende de esta interfaz y no del cliente HTTP de
 * Insoft. Asi la logica de agrupar lineas en facturas se prueba con un doble en
 * memoria, sin red, y el dia que el ERP cambie (o Insoft entregue por fin un
 * endpoint de facturas) se reescribe el adaptador y nada mas.
 */

export const ERP_PUERTO = Symbol('ERP_PUERTO');

/** Linea de transaccion tal como llega del ERP, ya depurada de campos nulos. */
export interface LineaTransaccionErp {
  numeroDocumento: string;
  codigoTipoDocumento: string;
  tipoDocumento: string;
  fechaTransaccion: string;

  codigoCliente: number | string;
  identificacionCliente: string;

  codigoSucursal: string;
  codigoVendedor: number | string | null;
  codigoFormaPago: string | null;
  tipoVenta: string | null;
  tipoPrecio: string | null;

  codigoProducto: string;
  cantidad: number;
  precioUnitario: number;
  descuento: number;
  /** Venta neta sin impuesto. */
  ventaNeta: number;
  impuesto: number;
}

/** Producto del catalogo, con lo unico que hace falta para mostrar una linea. */
export interface ProductoErp {
  codigo: string;
  nombre: string;
  marca: string | null;
  unidadMedida: string | null;
}

/** Establecimiento del ERP. */
export interface SucursalErp {
  codigo: string;
  nombre: string;
  activa: boolean;
}

/** Vendedor, para mostrar quien facturo. */
export interface VendedorErp {
  codigo: string;
  nombre: string;
}

/** Forma de pago (CONTADO, CREDITO...). */
export interface FormaPagoErp {
  codigo: string;
  nombre: string;
}

/** Documento pendiente de cobro. */
export interface CarteraErp {
  numeroDocumento: string;
  nombreCliente: string;
  saldo: number;
}

export interface ErpPuerto {
  /**
   * Lineas de venta del rango. El ERP solo admite filtrar por fechas, asi que
   * cualquier otro filtro se aplica despues, en memoria.
   */
  listarLineasVenta(desde: string, hasta: string): Promise<LineaTransaccionErp[]>;

  /** Catalogo de productos. Pesa varios MB: el adaptador lo cachea. */
  obtenerProductos(): Promise<Map<string, ProductoErp>>;

  obtenerSucursales(): Promise<Map<string, SucursalErp>>;

  obtenerVendedores(): Promise<Map<string, VendedorErp>>;

  obtenerFormasPago(): Promise<Map<string, FormaPagoErp>>;

  /**
   * Saldos pendientes a una fecha de corte, por numero de documento
   * NORMALIZADO (ver `normalizarNumero`).
   */
  obtenerCartera(fechaCorte: string): Promise<Map<string, CarteraErp>>;
}
