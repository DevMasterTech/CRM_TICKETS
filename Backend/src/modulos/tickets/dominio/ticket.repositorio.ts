import {
  AccionHistorial,
  CanalOrigen,
  ComentarioTicket,
  EstadoTicket,
  HistorialTicket,
  ItemFacturaTicket,
  PrioridadTicket,
  Prisma,
  Ticket,
} from '@prisma/client';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';

export interface DatosCrearTicket {
  asunto: string;
  descripcion: string;
  clienteId: string;
  creadoPorId: string;
  prioridad: PrioridadTicket;
  canal: CanalOrigen;
  /// Version de la politica de SLA vigente al crear el ticket.
  politicaSlaId: string;
  contactoId?: string | null;
  agenteAsignadoId?: string | null;
  categoriaId?: string | null;
  /// Plazos fijados a mano. Nulos: se usan los de la politica.
  vencimientoRespuestaManual?: Date | null;
  vencimientoResolucionManual?: Date | null;
  /**
   * Factura y articulos sobre los que se trabaja, si el ticket nace de una.
   *
   * Va en el alta y no en una llamada posterior porque hay categorias que
   * EXIGEN factura: crear el ticket primero y vincular los items despues abre
   * una ventana en la que existe un ticket que incumple su propia regla, y si la
   * segunda llamada falla el incumplimiento se queda.
   */
  factura?: DatosFacturaTicket | null;
}

/** Factura del ERP con los articulos reportados, tal como se persisten. */
export interface DatosFacturaTicket {
  numeroFactura: string;
  numeroFacturaNormalizado: string;
  fechaFactura: Date;
  items: DatosItemFactura[];
}

/**
 * Numero de intentos al asignar el codigo de seguimiento.
 *
 * El codigo se genera al azar y podria, muy improbablemente, coincidir con uno
 * existente. El indice unico rechazaria el insert, asi que se reintenta con otro
 * codigo en lugar de devolver un error al usuario por una casualidad.
 */
export const INTENTOS_CODIGO = 5;

export interface DatosActualizarTicket {
  asunto?: string;
  descripcion?: string;
  prioridad?: PrioridadTicket;
  categoriaId?: string | null;
  contactoId?: string | null;
  agenteAsignadoId?: string | null;
  estado?: EstadoTicket;
  /// Cambiar la prioridad implica apuntar a la politica de esa prioridad.
  politicaSlaId?: string;
  primeraRespuestaEn?: Date;
  resueltoEn?: Date | null;
  cerradoEn?: Date | null;
}

export interface FiltrosTicket extends PaginacionDto {
  busqueda?: string;
  estado?: EstadoTicket[];
  prioridad?: PrioridadTicket[];
  clienteId?: string;
  categoriaId?: string;
  agenteAsignadoId?: string;
  sinAsignar?: boolean;
  /**
   * Filtra por incumplimiento de SLA. Al ser un atributo derivado, el
   * repositorio lo resuelve contra la vista `vista_sla_ticket`, no contra una
   * columna almacenada.
   */
  slaIncumplido?: boolean;
  desde?: Date;
  hasta?: Date;
}

/** Entrada del historial de auditoria. */
export interface DatosHistorial {
  ticketId: string;
  accion: AccionHistorial;
  usuarioId?: string | null;
  campo?: string;
  valorAnterior?: string;
  valorNuevo?: string;
  descripcion?: string;
}

/**
 * Ticket con sus relaciones resueltas.
 *
 * Incluye `politicaSla` porque los plazos se derivan de ella: sin la politica no
 * se puede calcular el SLA, y traerla en el mismo viaje evita una consulta extra.
 */
export type TicketConRelaciones = Prisma.TicketGetPayload<{
  include: {
    cliente: { select: { id: true; razonSocial: true } };
    contacto: { select: { id: true; nombreCompleto: true; correo: true } };
    categoria: { select: { id: true; nombre: true } };
    politicaSla: true;
    agenteAsignado: { select: { id: true; nombreCompleto: true } };
    creadoPor: { select: { id: true; nombreCompleto: true } };
    /// `itemsFactura` sostiene la regla de las categorias que exigen factura: al
    /// cambiar de categoria hay que saber si el ticket tiene respaldo, y el
    /// recuento evita traer todas las filas para responder si hay alguna.
    _count: { select: { comentarios: true; itemsFactura: true } };
  };
}>;

/**
 * Contrato de persistencia de tickets (puerto).
 *
 * Los metodos que combinan una escritura con su registro de auditoria lo hacen
 * dentro de una transaccion: el ticket y su historial se guardan juntos o no se
 * guardan. Es la garantia ACID que sostiene la trazabilidad.
 */
export interface TicketRepositorio {
  /**
   * Crea el ticket, sus items de factura y su entrada CREACION en el historial,
   * todo en una transaccion.
   */
  crear(datos: DatosCrearTicket): Promise<Ticket>;
  buscarPorId(id: string): Promise<TicketConRelaciones | null>;
  buscarPorFolio(folio: number): Promise<TicketConRelaciones | null>;
  listar(filtros: FiltrosTicket): Promise<ResultadoPaginado<TicketConRelaciones>>;
  /** Actualiza el ticket y registra en el historial cada cambio, atomicamente. */
  actualizar(
    id: string,
    datos: DatosActualizarTicket,
    historial: DatosHistorial[],
  ): Promise<Ticket>;

  agregarComentario(datos: {
    ticketId: string;
    autorId: string;
    cuerpo: string;
    esInterno: boolean;
    /** Si corresponde, sella la primera respuesta en la misma transaccion. */
    marcarPrimeraRespuesta: boolean;
  }): Promise<ComentarioTicket>;

  listarComentarios(
    ticketId: string,
    incluirInternos: boolean,
  ): Promise<ComentarioTicket[]>;

  listarHistorial(ticketId: string): Promise<HistorialTicket[]>;

  // -------------------------------------------------------------------------
  // Items de factura reportados
  // -------------------------------------------------------------------------

  /**
   * Vincula items facturados al ticket y lo deja anotado en el historial, en una
   * sola transaccion.
   *
   * Reemplaza los items del ticket para esa factura en lugar de acumularlos: es
   * la operacion que hace la pantalla al guardar la seleccion, y si solo
   * agregara, desmarcar un item en la interfaz no lo quitaria nunca.
   */
  reemplazarItemsFactura(datos: {
    ticketId: string;
    usuarioId: string;
    numeroFactura: string;
    numeroFacturaNormalizado: string;
    fechaFactura: Date;
    items: DatosItemFactura[];
  }): Promise<ItemFacturaTicket[]>;

  listarItemsFactura(ticketId: string): Promise<ItemFacturaTicket[]>;
}

/** Item facturado que presenta el problema. */
export interface DatosItemFactura {
  codigoProducto: string;
  descripcionProducto: string;
  cantidad: number;
  precioUnitario: number;
  cantidadAfectada: number;
  detalleProblema?: string | null;
}

export const TICKET_REPOSITORIO = Symbol('TicketRepositorio');
