import { Notificacion, Rol, TipoNotificacion, Usuario } from '@prisma/client';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';

export interface DatosNotificacion {
  usuarioId: string;
  tipo: TipoNotificacion;
  titulo: string;
  cuerpo: string;
  ticketId?: string | null;
}

export interface FiltrosNotificacion extends PaginacionDto {
  /** true devuelve solo las no leidas. */
  soloNoLeidas?: boolean;
}

/** Ticket con todo lo necesario para redactar una alerta, en una sola consulta. */
export interface TicketParaAlerta {
  id: string;
  folio: number;
  asunto: string;
  descripcion: string;
  estado: string;
  prioridad: string;
  creadoEn: Date;
  razonSocialCliente: string;
  nombreContacto: string | null;
  nombreCategoria: string | null;
  nombreAgente: string | null;
  vencimientoResolucion: Date;
  slaIncumplido: boolean;
  horasAbierto: number;
}

/** Contrato de persistencia de notificaciones (puerto). */
export interface NotificacionRepositorio {
  crear(datos: DatosNotificacion): Promise<Notificacion>;
  /** Crea varias de una vez: una misma alerta va a todos los administradores. */
  crearVarias(datos: DatosNotificacion[]): Promise<Notificacion[]>;

  listarDeUsuario(
    usuarioId: string,
    filtros: FiltrosNotificacion,
  ): Promise<ResultadoPaginado<Notificacion>>;

  contarNoLeidas(usuarioId: string): Promise<number>;

  /** Marca una notificacion como leida. Devuelve null si no es del usuario. */
  marcarLeida(id: string, usuarioId: string): Promise<Notificacion | null>;
  marcarTodasLeidas(usuarioId: string): Promise<number>;

  /** Registra el resultado del envio por correo. */
  registrarEnvioCorreo(id: string, error?: string): Promise<void>;

  /** Usuarios activos con alguno de los roles indicados. */
  buscarDestinatariosPorRol(roles: Rol[]): Promise<Usuario[]>;

  // --- Vigilancia de tickets ---

  /**
   * Tickets sin cerrar con mas antiguedad que el umbral y sin alerta previa del
   * tipo indicado. La exclusion de los ya avisados se hace en SQL: traerlos
   * todos y filtrarlos en memoria no escalaria.
   */
  buscarTicketsEstancadosSinAlertar(
    horasUmbral: number,
    tipo: TipoNotificacion,
  ): Promise<TicketParaAlerta[]>;

  /**
   * Anota que ya se alerto de un ticket. La restriccion unica
   * [ticketId, tipo] es la que garantiza que no se avise dos veces.
   */
  registrarAlerta(
    ticketId: string,
    tipo: TipoNotificacion,
    horasAlEmitir: number,
  ): Promise<void>;
}

export const NOTIFICACION_REPOSITORIO = Symbol('NotificacionRepositorio');
