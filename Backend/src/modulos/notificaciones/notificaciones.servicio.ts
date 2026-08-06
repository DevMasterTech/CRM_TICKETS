import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EstadoTicket,
  Notificacion,
  PrioridadTicket,
  Rol,
  TipoNotificacion,
} from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { ErrorRecursoNoEncontrado } from '../../comun/excepciones/errores-dominio';
import {
  NOTIFICACION_REPOSITORIO,
  NotificacionRepositorio,
  TicketParaAlerta,
} from './dominio/notificacion.repositorio';
import { PlantillasCorreo } from './dominio/plantillas-correo';
import { SERVICIO_CORREO, ServicioCorreo } from './dominio/servicio-correo';
import { FiltrarNotificacionesDto } from './dto/filtrar-notificaciones.dto';

/** Resultado de una ronda del vigilante, util para el registro y las pruebas. */
export interface ResumenVigilancia {
  ticketsDetectados: number;
  notificacionesCreadas: number;
  correosEnviados: number;
  correosFallidos: number;
}

/**
 * Casos de uso de notificaciones.
 *
 * Los avisos dentro de la aplicacion se persisten siempre; el correo es un
 * canal adicional que puede estar desactivado o fallar. Esa asimetria es
 * deliberada: si el envio de correo fallara y abortara la operacion, un
 * problema de SMTP dejaria al administrador sin ninguna notificacion.
 */
@Injectable()
export class NotificacionesServicio {
  private readonly registro = new Logger(NotificacionesServicio.name);

  /** Roles que reciben las alertas de tickets estancados. */
  private static readonly ROLES_ALERTA: Rol[] = [Rol.ADMINISTRADOR, Rol.SUPERADMIN];

  constructor(
    @Inject(NOTIFICACION_REPOSITORIO)
    private readonly repositorio: NotificacionRepositorio,
    @Inject(SERVICIO_CORREO)
    private readonly correo: ServicioCorreo,
    private readonly configuracion: ConfigService,
  ) {}

  // -------------------------------------------------------------------------
  // Consulta por parte del usuario
  // -------------------------------------------------------------------------

  listar(
    usuarioId: string,
    filtros: FiltrarNotificacionesDto,
  ): Promise<ResultadoPaginado<Notificacion>> {
    return this.repositorio.listarDeUsuario(usuarioId, filtros);
  }

  async contarNoLeidas(usuarioId: string): Promise<{ noLeidas: number }> {
    return { noLeidas: await this.repositorio.contarNoLeidas(usuarioId) };
  }

  async marcarLeida(id: string, usuarioId: string): Promise<Notificacion> {
    const notificacion = await this.repositorio.marcarLeida(id, usuarioId);

    if (!notificacion) {
      // Mismo error si no existe o si es de otra persona: no se revela la
      // existencia de notificaciones ajenas.
      throw new ErrorRecursoNoEncontrado('la notificación', id);
    }

    return notificacion;
  }

  async marcarTodasLeidas(usuarioId: string): Promise<{ marcadas: number }> {
    return { marcadas: await this.repositorio.marcarTodasLeidas(usuarioId) };
  }

  // -------------------------------------------------------------------------
  // Emision
  // -------------------------------------------------------------------------

  /**
   * Avisa a un agente de que se le asigno un ticket.
   * Solo dentro de la aplicacion: un correo por cada asignacion seria ruido.
   */
  async notificarAsignacion(
    agenteId: string,
    ticketId: string,
    folio: number,
    asunto: string,
  ): Promise<void> {
    try {
      await this.repositorio.crear({
        usuarioId: agenteId,
        tipo: TipoNotificacion.TICKET_ASIGNADO,
        titulo: `Se te asigno el ticket TCK-${String(folio).padStart(6, '0')}`,
        cuerpo: asunto,
        ticketId,
      });
    } catch (fallo) {
      // Que falle el aviso no debe deshacer la asignacion, que ya se guardo.
      this.registro.warn(
        `No se pudo notificar la asignacion del ticket ${folio}: ${
          fallo instanceof Error ? fallo.message : String(fallo)
        }`,
      );
    }
  }

  /**
   * Ronda de vigilancia: detecta tickets sin cerrar por encima del umbral y
   * avisa a administradores y superadministradores.
   *
   * Es idempotente. Cada ticket queda anotado en `alertas_ticket` y la
   * restriccion unica impide volver a avisar de lo mismo, asi que ejecutarla
   * cada quince minutos no genera correos repetidos.
   */
  async vigilarTicketsEstancados(): Promise<ResumenVigilancia> {
    const horasUmbral = this.configuracion.get<number>(
      'notificaciones.horasTicketEstancado',
      24,
    );

    const tickets = await this.repositorio.buscarTicketsEstancadosSinAlertar(
      horasUmbral,
      TipoNotificacion.TICKET_ESTANCADO,
    );

    const resumen: ResumenVigilancia = {
      ticketsDetectados: tickets.length,
      notificacionesCreadas: 0,
      correosEnviados: 0,
      correosFallidos: 0,
    };

    if (tickets.length === 0) return resumen;

    const destinatarios = await this.repositorio.buscarDestinatariosPorRol(
      NotificacionesServicio.ROLES_ALERTA,
    );

    if (destinatarios.length === 0) {
      this.registro.warn(
        `${tickets.length} ticket(s) superaron ${horasUmbral} h, pero no hay ` +
          'usuarios activos con rol ADMINISTRADOR o SUPERADMIN a quienes avisar.',
      );
      return resumen;
    }

    const urlAplicacion = this.configuracion.get<string>(
      'notificaciones.urlAplicacion',
      'http://localhost:8080',
    );

    for (const ticket of tickets) {
      const datos = this.aDatosAlerta(ticket);
      const resumenTexto = PlantillasCorreo.resumenTicketEstancado(datos);

      // Una notificacion por destinatario, todas en una sola sentencia.
      const creadas = await this.repositorio.crearVarias(
        destinatarios.map((destinatario) => ({
          usuarioId: destinatario.id,
          tipo: TipoNotificacion.TICKET_ESTANCADO,
          titulo: resumenTexto.titulo,
          cuerpo: resumenTexto.cuerpo,
          ticketId: ticket.id,
        })),
      );

      resumen.notificacionesCreadas += creadas.length;

      // La alerta se anota ANTES de enviar los correos: si el envio falla o el
      // proceso muere a medias, no se vuelve a avisar. Se prefiere perder un
      // correo (queda el aviso en la aplicacion y el error registrado) antes
      // que inundar la bandeja en la siguiente ronda.
      await this.repositorio.registrarAlerta(
        ticket.id,
        TipoNotificacion.TICKET_ESTANCADO,
        ticket.horasAbierto,
      );

      if (this.correo.estaHabilitado()) {
        const contenido = PlantillasCorreo.ticketEstancado(
          datos,
          urlAplicacion,
          horasUmbral,
        );

        for (const [indice, destinatario] of destinatarios.entries()) {
          const resultado = await this.correo.enviar({
            destinatario: destinatario.correo,
            asunto: contenido.asunto,
            textoPlano: contenido.textoPlano,
            cuerpoHtml: contenido.cuerpoHtml,
          });

          if (resultado.enviado) {
            resumen.correosEnviados += 1;
          } else {
            resumen.correosFallidos += 1;
          }

          // Se guarda el resultado en la notificacion correspondiente, para
          // poder auditar despues si el correo llego.
          const notificacion = creadas[indice];
          if (notificacion) {
            await this.repositorio.registrarEnvioCorreo(
              notificacion.id,
              resultado.enviado ? undefined : resultado.error,
            );
          }
        }
      }
    }

    this.registro.log(
      `Vigilancia: ${resumen.ticketsDetectados} ticket(s) por encima de ` +
        `${horasUmbral} h · ${resumen.notificacionesCreadas} aviso(s) creado(s) · ` +
        `${resumen.correosEnviados} correo(s) enviado(s)` +
        (resumen.correosFallidos > 0
          ? ` · ${resumen.correosFallidos} fallido(s)`
          : ''),
    );

    return resumen;
  }

  /** Traduce la fila del repositorio a los datos que esperan las plantillas. */
  private aDatosAlerta(ticket: TicketParaAlerta) {
    return {
      folio: ticket.folio,
      asunto: ticket.asunto,
      descripcion: ticket.descripcion,
      estado: ticket.estado as EstadoTicket,
      prioridad: ticket.prioridad as PrioridadTicket,
      cliente: ticket.razonSocialCliente,
      contacto: ticket.nombreContacto,
      categoria: ticket.nombreCategoria,
      agenteAsignado: ticket.nombreAgente,
      creadoEn: ticket.creadoEn,
      horasAbierto: ticket.horasAbierto,
      vencimientoResolucion: ticket.vencimientoResolucion,
      slaIncumplido: ticket.slaIncumplido,
    };
  }
}
