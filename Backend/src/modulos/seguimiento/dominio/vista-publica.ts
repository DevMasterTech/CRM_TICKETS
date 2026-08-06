import { CanalOrigen, EstadoTicket } from '@prisma/client';

/**
 * Lo que ve un cliente al consultar su ticket sin iniciar sesion.
 *
 * Este tipo existe para que la seleccion de campos sea una decision explicita y
 * revisable, no el resultado de olvidar quitar algo. Todo lo que NO aparece aqui
 * queda fuera de la respuesta publica:
 *
 *  - Las notas internas del equipo.
 *  - Los datos de contacto y la ficha del cliente.
 *  - Los identificadores internos (UUID de cliente, agente, politica de SLA).
 *  - Si el SLA se incumplio. El plazo comprometido si se muestra, porque es una
 *    promesa hecha al cliente; el incumplimiento es informacion de gestion
 *    interna y no le corresponde al canal publico.
 *  - Los cambios de datos del historial (ediciones de asunto, categoria...):
 *    solo se expone el avance del estado, que es lo que el cliente pregunta.
 *  - LA PRIORIDAD. Es una decision de triaje interno: sirve para ordenar la cola
 *    del equipo, no para informar a quien reporto. Mostrarla solo abre una
 *    discusion sobre la clasificacion ("por que mi caso es baja"), y lo que el
 *    cliente necesita saber -cuando estara resuelto- ya lo da
 *    `solucionEstimada`, que es la consecuencia concreta de esa prioridad.
 */

/** Un paso del avance del ticket. */
export interface PasoSeguimiento {
  /** Estado al que paso el ticket. */
  estado: EstadoTicket;
  fecha: string;
  /** Motivo, si el equipo lo anoto. */
  detalle: string | null;
}

/** Comentario visible para el cliente. Las notas internas nunca llegan aqui. */
export interface ComentarioPublico {
  autor: string;
  cuerpo: string;
  fecha: string;
}

export interface TicketPublico {
  folio: number;
  /** El propio codigo, formateado, para que el cliente lo reconozca. */
  codigo: string;

  asunto: string;
  descripcion: string;

  estado: EstadoTicket;
  canal: CanalOrigen;
  categoria: string | null;

  /** Razon social del propio cliente: es su ticket, ya la conoce. */
  cliente: string;
  /** Persona del equipo que lo atiende, o null si aun no se ha asignado. */
  atiendeAhora: string | null;

  creadoEn: string;
  primeraRespuestaEn: string | null;
  resueltoEn: string | null;
  cerradoEn: string | null;

  /** Fecha comprometida de solucion, derivada de la politica de SLA. */
  solucionEstimada: string;

  /** Avance del ticket, del paso mas antiguo al mas reciente. */
  avance: PasoSeguimiento[];
  comentarios: ComentarioPublico[];
}
