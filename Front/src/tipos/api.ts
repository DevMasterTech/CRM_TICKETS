/**
 * Tipos que reflejan los contratos de la API.
 *
 * Se mantienen a mano y no se generan, para que un cambio en el backend rompa
 * la compilacion del frontend en lugar de fallar en tiempo de ejecucion.
 */

// ---------------------------------------------------------------------------
// Envoltura de respuestas
// ---------------------------------------------------------------------------

export interface MetaPaginacion {
  total: number;
  pagina: number;
  limite: number;
  totalPaginas: number;
  tieneSiguiente: boolean;
  tieneAnterior: boolean;
}

export interface RespuestaExitosa<T> {
  exito: true;
  datos: T;
  meta?: MetaPaginacion;
}

export interface RespuestaError {
  exito: false;
  codigo: string;
  mensaje: string;
  detalles?: string[];
  ruta: string;
  marcaTiempo: string;
}

// ---------------------------------------------------------------------------
// Enumeraciones (deben coincidir con el esquema de la base)
// ---------------------------------------------------------------------------

export type Rol = 'SUPERADMIN' | 'ADMINISTRADOR' | 'AGENTE';

export type EstadoTicket =
  | 'ABIERTO'
  | 'EN_PROGRESO'
  | 'EN_ESPERA'
  | 'RESUELTO'
  | 'CERRADO'
  | 'CANCELADO';

export type PrioridadTicket = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export type CanalOrigen = 'CORREO' | 'TELEFONO' | 'PRESENCIAL' | 'PORTAL_WEB' | 'CHAT';

export type AccionHistorial =
  | 'CREACION'
  | 'CAMBIO_ESTADO'
  | 'CAMBIO_PRIORIDAD'
  | 'REASIGNACION'
  | 'COMENTARIO'
  | 'ACTUALIZACION_DATOS'
  | 'CIERRE'
  | 'REAPERTURA';

// ---------------------------------------------------------------------------
// Autenticacion
// ---------------------------------------------------------------------------

export interface UsuarioAutenticado {
  id: string;
  correo: string;
  nombreUsuario: string;
  nombreCompleto: string;
  rol: Rol;
  /** Sesion con la que se autentico. Permite cerrarla o auditarla. */
  sesionId: string;
}

export interface SesionIniciada {
  token: string;
  expiraEn: string;
  usuario: UsuarioAutenticado;
}

export interface Usuario {
  id: string;
  nombreCompleto: string;
  /** Nombre de acceso corto (ADM102). Sirve para entrar, igual que el correo. */
  nombreUsuario: string;
  correo: string;
  rol: Rol;
  activo: boolean;
  ultimoAcceso: string | null;
  creadoEn: string;
}

// ---------------------------------------------------------------------------
// Catalogos
// ---------------------------------------------------------------------------

export interface Ciudad {
  id: string;
  nombre: string;
  /** Cuantas sucursales hay en esta ciudad. Quito tiene tres. */
  _count?: { sucursales: number };
}

export interface Sucursal {
  id: string;
  nombre: string;
  ciudadId: string;
  ciudad: Ciudad;
  direccion: string | null;
  telefono: string | null;
  activa: boolean;
}

export interface Categoria {
  id: string;
  nombre: string;
  descripcion: string | null;
  activa: boolean;
  /**
   * Si un ticket de esta categoria obliga a partir de una factura del ERP.
   *
   * Mantenimiento, garantia e instalacion se hacen SOBRE algo que se vendio: sin
   * la factura no se sabe que equipo es ni si sigue cubierto. El formulario de
   * alta lo usa para exigir la factura antes de guardar.
   */
  exigeFactura: boolean;
}

export interface PoliticaSla {
  id: string;
  prioridad: PrioridadTicket;
  minutosRespuesta: number;
  minutosResolucion: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
}

// ---------------------------------------------------------------------------
// Clientes y contactos
// ---------------------------------------------------------------------------

export interface Cliente {
  id: string;
  razonSocial: string;
  identificacion: string | null;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  notas: string | null;
  ciudadId: string | null;
  /** Ciudad y sucursal llegan resueltas desde el catalogo. */
  ciudad: Ciudad | null;
  sucursalId: string | null;
  sucursal: Sucursal | null;
  ejecutivoCuentaId: string | null;
  ejecutivoCuenta: { id: string; nombreCompleto: string } | null;
  activo: boolean;
  creadoEn: string;
  _count: { contactos: number; tickets: number };
}

export interface Contacto {
  id: string;
  nombreCompleto: string;
  cargo: string | null;
  correo: string | null;
  telefono: string | null;
  esPrincipal: boolean;
  clienteId: string;
  activo: boolean;
  creadoEn: string;
}

// ---------------------------------------------------------------------------
// Tickets
// ---------------------------------------------------------------------------

/**
 * Atributos de SLA. Ninguno se almacena en la base: el backend los deriva de
 * la fecha de creacion y de la politica vigente al crearse el ticket.
 */
export interface SlaDerivado {
  vencimientoRespuesta: string;
  vencimientoResolucion: string;
  minutosRestantes: number | null;
  respuestaIncumplida: boolean;
  resolucionIncumplida: boolean;
  enRiesgo: boolean;
}

export interface Ticket {
  id: string;
  folio: number;
  /** Codigo con el que el cliente consulta el ticket sin iniciar sesion. */
  codigoSeguimiento: string;
  asunto: string;
  descripcion: string;
  estado: EstadoTicket;
  prioridad: PrioridadTicket;
  canal: CanalOrigen;

  clienteId: string;
  cliente: { id: string; razonSocial: string };

  contactoId: string | null;
  contacto: { id: string; nombreCompleto: string; correo: string | null } | null;

  categoriaId: string | null;
  categoria: { id: string; nombre: string } | null;

  politicaSlaId: string;
  politicaSla: PoliticaSla;

  agenteAsignadoId: string | null;
  agenteAsignado: { id: string; nombreCompleto: string } | null;

  creadoPorId: string;
  creadoPor: { id: string; nombreCompleto: string };

  primeraRespuestaEn: string | null;
  resueltoEn: string | null;
  cerradoEn: string | null;
  creadoEn: string;
  actualizadoEn: string;

  /** Derivados que agrega el backend al responder. */
  sla: SlaDerivado;
  transicionesDisponibles: EstadoTicket[];

  _count: { comentarios: number };
}

export interface Comentario {
  id: string;
  cuerpo: string;
  esInterno: boolean;
  ticketId: string;
  autorId: string;
  autor: { id: string; nombreCompleto: string; rol: Rol };
  creadoEn: string;
}

export interface EntradaHistorial {
  id: string;
  accion: AccionHistorial;
  campo: string | null;
  valorAnterior: string | null;
  valorNuevo: string | null;
  descripcion: string | null;
  ticketId: string;
  usuarioId: string | null;
  usuario: { id: string; nombreCompleto: string } | null;
  creadoEn: string;
}

// ---------------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------------

export interface ResumenTablero {
  totalTickets: number;
  activos: number;
  sinAsignar: number;
  resueltosEnRango: number;
  slaIncumplidos: number;
  respuestasIncumplidas: number;
  cumplimientoSla: number;
  horasPromedioResolucion: number | null;
  horasPromedioPrimeraRespuesta: number | null;
}

export interface Tablero {
  rango: { desde: string; hasta: string };
  resumen: ResumenTablero;
  porEstado: { estado: EstadoTicket; cantidad: number }[];
  porPrioridad: { prioridad: PrioridadTicket; cantidad: number }[];
  porCategoria: { categoriaId: string | null; nombre: string; cantidad: number }[];
  serieDiaria: { fecha: string; creados: number; resueltos: number }[];
  topClientes: {
    clienteId: string;
    razonSocial: string;
    ciudad: string | null;
    sucursal: string | null;
    total: number;
    activos: number;
  }[];
}

export interface RendimientoAgente {
  agenteId: string;
  nombreCompleto: string;
  asignados: number;
  resueltos: number;
  slaIncumplidos: number;
  horasPromedioResolucion: number | null;
}

// ---------------------------------------------------------------------------
// Notificaciones
// ---------------------------------------------------------------------------

export type TipoNotificacion =
  | 'TICKET_ESTANCADO'
  | 'SLA_VENCIDO'
  | 'TICKET_ASIGNADO'
  | 'SISTEMA';

export interface Notificacion {
  id: string;
  tipo: TipoNotificacion;
  titulo: string;
  cuerpo: string;
  usuarioId: string;
  ticketId: string | null;
  ticket: { id: string; folio: number; estado: EstadoTicket } | null;
  leidaEn: string | null;
  /** Marca de envio por correo. Null si el canal estaba desactivado. */
  correoEnviadoEn: string | null;
  correoError: string | null;
  creadoEn: string;
}

/** Resultado de una ronda de vigilancia de tickets estancados. */
export interface ResumenVigilancia {
  ticketsDetectados: number;
  notificacionesCreadas: number;
  correosEnviados: number;
  correosFallidos: number;
}

// ---------------------------------------------------------------------------
// Sesiones (solo SUPERADMIN)
// ---------------------------------------------------------------------------

export interface Sesion {
  id: string;
  usuarioId: string;
  usuario: { id: string; nombreCompleto: string; correo: string; rol: Rol };
  direccionIp: string | null;
  agenteUsuario: string | null;
  expiraEn: string;
  revocadaEn: string | null;
  revocadaPorId: string | null;
  ultimaActividad: string;
  creadoEn: string;
}

// ---------------------------------------------------------------------------
// Auditoria (solo SUPERADMIN)
// ---------------------------------------------------------------------------

export interface RegistroAuditoria {
  id: string;
  metodo: string;
  ruta: string;
  entidad: string;
  entidadId: string | null;
  codigoEstado: number;
  usuarioId: string | null;
  usuario: { id: string; nombreCompleto: string; correo: string } | null;
  /** Correo y rol conservados del momento de la accion. */
  correoUsuario: string | null;
  rolUsuario: Rol | null;
  direccionIp: string | null;
  cargaUtil: unknown;
  creadoEn: string;
}

export interface ResumenAuditoria {
  porEntidad: { entidad: string; operaciones: number }[];
  porUsuario: { usuarioId: string | null; nombre: string; operaciones: number }[];
  fallidas: number;
  total: number;
}

// ---------------------------------------------------------------------------
// Consulta publica de tickets (sin iniciar sesion)
// ---------------------------------------------------------------------------

/** Un paso del avance del ticket. */
export interface PasoSeguimiento {
  estado: EstadoTicket;
  fecha: string;
  detalle: string | null;
}

/** Comentario visible para el cliente. Las notas internas nunca llegan aqui. */
export interface ComentarioPublico {
  autor: string;
  cuerpo: string;
  fecha: string;
}

/**
 * Lo que devuelve la consulta publica.
 *
 * Es un subconjunto deliberado de `Ticket`: sin identificadores internos, sin la
 * ficha del cliente, sin el indicador de incumplimiento de SLA y **sin la
 * prioridad**, que es una decision de triaje interno. Lo que el cliente
 * necesita saber de ella -para cuando estara resuelto- lo da `solucionEstimada`.
 */
export interface TicketPublico {
  folio: number;
  codigo: string;
  asunto: string;
  descripcion: string;
  estado: EstadoTicket;
  canal: CanalOrigen;
  categoria: string | null;
  cliente: string;
  atiendeAhora: string | null;
  creadoEn: string;
  primeraRespuestaEn: string | null;
  resueltoEn: string | null;
  cerradoEn: string | null;
  solucionEstimada: string;
  avance: PasoSeguimiento[];
  comentarios: ComentarioPublico[];
}

// ---------------------------------------------------------------------------
// Facturas del ERP (solo lectura)
//
// El ERP no expone facturas sino lineas de venta: la cabecera la deriva el
// backend agrupando por numero de documento. Estos tipos son lo que devuelve el
// CRM, no el ERP.
// ---------------------------------------------------------------------------

/**
 * Estado de la factura.
 *
 * `SIN_SALDO` es una INFERENCIA: significa que no aparece en la cartera de
 * pendientes. Una factura anulada tampoco aparece, asi que se veria igual que
 * una pagada. Por eso `estadoConfiable` es hoy siempre false.
 */
export type EstadoFactura = 'PENDIENTE' | 'SIN_SALDO' | 'DESCONOCIDO';

export interface SucursalErp {
  codigo: string;
  nombre: string;
  activa: boolean;
}

/** Una linea de la factura: un producto con su cantidad y precio. */
export interface LineaFactura {
  codigoProducto: string;
  descripcion: string;
  marca: string | null;
  unidadMedida: string | null;
  cantidad: number;
  precioUnitario: number;
  descuento: number;
  subtotal: number;
  impuesto: number;
  total: number;
  tipoPrecio: string | null;
}

export interface FacturaResumen {
  numero: string;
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
  saldo: number;
  estado: EstadoFactura;
  /** Si el estado se puede afirmar o solo se infiere. Hoy siempre false. */
  estadoConfiable: boolean;
}

export interface FacturaDetalle extends FacturaResumen {
  lineas: LineaFactura[];
}

/** Item facturado vinculado a un ticket. */
export interface ItemFacturaTicket {
  id: string;
  ticketId: string;
  numeroFactura: string;
  numeroFacturaNormalizado: string;
  fechaFactura: string;
  codigoProducto: string;
  descripcionProducto: string;
  /** Prisma serializa Decimal como string para no perder precision. */
  cantidad: string;
  precioUnitario: string;
  cantidadAfectada: string;
  detalleProblema: string | null;
  creadoEn: string;
}
