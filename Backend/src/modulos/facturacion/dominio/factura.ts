/**
 * Facturas del ERP, tal como las consume el CRM.
 *
 * El ERP no expone facturas: expone LINEAS de transaccion, una por producto
 * vendido. La cabecera (cliente, totales, estado) no existe como tal y aqui se
 * deriva agrupando las lineas por numero de documento.
 *
 * Estos tipos son el contrato del CRM, no el del ERP. Se mantienen separados a
 * proposito: el ERP devuelve 41 campos por linea, de los cuales 17 vienen
 * siempre nulos, y nombres como `ventaNetaOrigen` que no significan nada para
 * quien atiende un ticket.
 */

/** Estado de la factura, en lo que se puede saber hoy. */
export type EstadoFactura =
  /** Tiene saldo pendiente en la cartera a la fecha de corte. */
  | 'PENDIENTE'
  /** Sin saldo en cartera. Ver la advertencia de `estadoConfiable`. */
  | 'SIN_SALDO'
  /** No se pudo determinar: la cartera no estaba disponible. */
  | 'DESCONOCIDO';

/** Una linea de la factura: un producto con su cantidad y precio. */
export interface LineaFactura {
  /** Codigo del producto en el ERP. Es lo que se dicta al proveedor. */
  codigoProducto: string;
  descripcion: string;
  marca: string | null;
  unidadMedida: string | null;

  cantidad: number;
  precioUnitario: number;
  descuento: number;
  /** Venta neta de la linea, sin impuesto. */
  subtotal: number;
  impuesto: number;
  /** Subtotal mas impuesto. */
  total: number;

  /** Lista, integrador, canal... Explica por que el precio es el que es. */
  tipoPrecio: string | null;
}

/** Cabecera derivada de las lineas. */
export interface FacturaResumen {
  /** Numero completo tal como lo emite el ERP (004-200-19501). */
  numero: string;
  /**
   * Numero normalizado, con el secuencial sin ceros a la izquierda.
   *
   * Existe porque el ERP devuelve el mismo documento con dos formatos segun el
   * endpoint: `001-200-512` en transacciones y `001-200-000031955` en cartera.
   * Sin normalizar, cruzar ambos da cero coincidencias.
   */
  numeroNormalizado: string;

  fecha: string;

  identificacionCliente: string;
  nombreCliente: string | null;

  codigoSucursal: string;
  nombreSucursal: string | null;

  nombreVendedor: string | null;
  formaPago: string | null;
  tipoVenta: string | null;

  cantidadItems: number;
  subtotal: number;
  impuesto: number;
  total: number;

  /** Saldo pendiente segun la cartera. Cero si no aparece en ella. */
  saldo: number;
  estado: EstadoFactura;
  /**
   * Si el estado se puede afirmar o solo se infiere.
   *
   * Hoy es SIEMPRE false: el ERP no expone el estado de la factura, asi que
   * "sin saldo" se deduce de que no aparezca en la cartera. Una factura ANULADA
   * tampoco aparece en cartera y se veria igual que una pagada. Pasara a true
   * cuando el ERP entregue `estadoFactura` (ver el documento de
   * requerimientos en documentos/).
   */
  estadoConfiable: boolean;
}

/** Factura con su detalle. */
export interface FacturaDetalle extends FacturaResumen {
  lineas: LineaFactura[];
}

/** Filtros del listado de facturas. */
export interface FiltrosFactura {
  desde: string;
  hasta: string;
  codigoSucursal?: string;
  /** Coincidencia parcial sobre el numero, sin distinguir el formato. */
  numero?: string;
  identificacionCliente?: string;
  estado?: EstadoFactura;
}

/**
 * Normaliza un numero de documento del ERP.
 *
 * `001-200-000031955` y `001-200-31955` son el MISMO documento; el ERP los
 * devuelve distinto segun el endpoint. Se deja el secuencial sin ceros a la
 * izquierda para poder compararlos.
 */
export function normalizarNumero(numero: string): string {
  const partes = String(numero).trim().split('-');

  if (partes.length !== 3) return String(numero).trim().toUpperCase();

  const secuencial = Number.parseInt(partes[2], 10);

  // Un secuencial no numerico se deja como esta: es mejor no cruzar que cruzar
  // con el documento equivocado.
  if (Number.isNaN(secuencial)) return String(numero).trim().toUpperCase();

  return `${partes[0]}-${partes[1]}-${secuencial}`;
}
