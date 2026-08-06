import { AccionHistorial, CanalOrigen, EstadoTicket } from '@prisma/client';

/**
 * Ticket tal como lo devuelve la consulta publica.
 *
 * La consulta selecciona campo por campo en lugar de traer el registro completo:
 * asi, si manana se agrega una columna sensible al ticket, no aparece sola en la
 * respuesta publica. Es la diferencia entre una lista blanca y una negra.
 */
export interface TicketSeguimiento {
  folio: number;
  codigoSeguimiento: string;
  asunto: string;
  descripcion: string;
  estado: EstadoTicket;
  // Sin prioridad a proposito: es triaje interno. Ver vista-publica.ts.
  canal: CanalOrigen;
  categoria: string | null;
  razonSocialCliente: string;
  nombreAgente: string | null;
  creadoEn: Date;
  primeraRespuestaEn: Date | null;
  resueltoEn: Date | null;
  cerradoEn: Date | null;
  vencimientoResolucion: Date;
}

/** Paso del historial que si se muestra al cliente. */
export interface PasoHistorial {
  accion: AccionHistorial;
  estadoNuevo: string | null;
  descripcion: string | null;
  creadoEn: Date;
}

/** Comentario visible para el cliente. */
export interface ComentarioVisible {
  cuerpo: string;
  nombreAutor: string;
  creadoEn: Date;
}

/**
 * Contrato de la consulta publica (puerto).
 *
 * Solo lectura y solo por codigo de seguimiento. No hay metodo de listado ni de
 * busqueda por folio: cualquiera de los dos abriria la puerta a recorrer los
 * tickets uno por uno.
 */
export interface SeguimientoRepositorio {
  buscarPorCodigo(codigo: string): Promise<TicketSeguimiento | null>;
  /** Solo los cambios de estado; las ediciones de datos no se exponen. */
  listarAvance(codigo: string): Promise<PasoHistorial[]>;
  /** Solo los comentarios con `esInterno = false`. */
  listarComentariosVisibles(codigo: string): Promise<ComentarioVisible[]>;
}

export const SEGUIMIENTO_REPOSITORIO = Symbol('SeguimientoRepositorio');
