import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { NOTIFICACION_REPOSITORIO } from './dominio/notificacion.repositorio';
import { SERVICIO_CORREO } from './dominio/servicio-correo';
import { GmailCorreoServicio } from './infraestructura/gmail-correo.servicio';
import { NotificacionRepositorioPrisma } from './infraestructura/notificacion.repositorio.prisma';
import { NotificacionesControlador } from './notificaciones.controlador';
import { NotificacionesServicio } from './notificaciones.servicio';
import { VigilanteTickets } from './vigilante-tickets';

@Module({
  // Habilita las tareas programadas. VigilanteTickets registra la suya al
  // arrancar, con el intervalo que indique el entorno.
  imports: [ScheduleModule.forRoot()],
  controllers: [NotificacionesControlador],
  providers: [
    NotificacionesServicio,
    VigilanteTickets,
    { provide: NOTIFICACION_REPOSITORIO, useClass: NotificacionRepositorioPrisma },
    // Aqui se elige el proveedor de correo. Para pasar a Resend o SES basta
    // escribir otro adaptador de ServicioCorreo y cambiar esta linea.
    { provide: SERVICIO_CORREO, useClass: GmailCorreoServicio },
  ],
  // Tickets lo usa para avisar de las asignaciones.
  exports: [NotificacionesServicio],
})
export class NotificacionesModulo {}
