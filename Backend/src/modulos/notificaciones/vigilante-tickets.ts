import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { NotificacionesServicio } from './notificaciones.servicio';

/**
 * Proceso programado que vigila los tickets estancados.
 *
 * SRP: aqui solo vive el "cuando". El "que" es responsabilidad de
 * NotificacionesServicio, de modo que la misma logica se puede disparar a mano
 * desde un endpoint (lo hace el superadministrador) o desde una prueba, sin
 * depender del reloj.
 *
 * El intervalo se registra en tiempo de ejecucion y no con el decorador @Cron
 * porque ese decorador exige una expresion literal, y aqui el periodo viene de
 * una variable de entorno.
 */
@Injectable()
export class VigilanteTickets implements OnModuleInit {
  private static readonly NOMBRE_TAREA = 'vigilancia-tickets-estancados';

  private readonly registro = new Logger(VigilanteTickets.name);

  /**
   * Evita que dos rondas se solapen. Si una ejecucion se alarga (muchos correos
   * por enviar), la siguiente se salta en lugar de duplicar trabajo.
   */
  private enEjecucion = false;

  constructor(
    private readonly notificaciones: NotificacionesServicio,
    private readonly configuracion: ConfigService,
    private readonly planificador: SchedulerRegistry,
  ) {}

  onModuleInit(): void {
    const minutos = this.configuracion.get<number>(
      'notificaciones.minutosRevision',
      15,
    );

    if (minutos <= 0) {
      this.registro.warn(
        'MINUTOS_REVISION_TICKETS es 0 o negativo: la vigilancia automatica ' +
          'queda desactivada. Se puede disparar a mano desde ' +
          'POST /api/v1/notificaciones/vigilar.',
      );
      return;
    }

    const tarea = new CronJob(`0 */${minutos} * * * *`, () => {
      void this.ejecutar();
    });

    this.planificador.addCronJob(VigilanteTickets.NOMBRE_TAREA, tarea);
    tarea.start();

    const horas = this.configuracion.get<number>(
      'notificaciones.horasTicketEstancado',
      24,
    );

    this.registro.log(
      `Vigilancia activa: revisión cada ${minutos} min, alerta a partir de ${horas} h.`,
    );
  }

  /** Una ronda de vigilancia, protegida contra solapamiento y contra fallos. */
  async ejecutar(): Promise<void> {
    if (this.enEjecucion) {
      this.registro.warn('La ronda anterior sigue en curso; se salta esta.');
      return;
    }

    this.enEjecucion = true;

    try {
      await this.notificaciones.vigilarTicketsEstancados();
    } catch (fallo) {
      // Una excepcion no atrapada en una tarea programada tumbaria el proceso.
      this.registro.error(
        `Fallo la ronda de vigilancia: ${
          fallo instanceof Error ? fallo.message : String(fallo)
        }`,
        fallo instanceof Error ? fallo.stack : undefined,
      );
    } finally {
      this.enEjecucion = false;
    }
  }
}
