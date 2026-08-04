import { Module } from '@nestjs/common';
import { CatalogosModulo } from '../catalogos/catalogos.modulo';
import { ClientesModulo } from '../clientes/clientes.modulo';
import { ContactosModulo } from '../contactos/contactos.modulo';
import { NotificacionesModulo } from '../notificaciones/notificaciones.modulo';
import { UsuariosModulo } from '../usuarios/usuarios.modulo';
import { TICKET_REPOSITORIO } from './dominio/ticket.repositorio';
import { TicketRepositorioPrisma } from './infraestructura/ticket.repositorio.prisma';
import { TicketsControlador } from './tickets.controlador';
import { TicketsServicio } from './tickets.servicio';

/**
 * Modulo de tickets.
 *
 * Ya no hay proveedor de calculo de SLA: `CalculadorSla` es una clase de dominio
 * pura, sin estado ni dependencias, asi que no necesita inyeccion. Los plazos
 * salen de la politica referenciada por cada ticket.
 */
@Module({
  imports: [
    CatalogosModulo,
    ClientesModulo,
    ContactosModulo,
    UsuariosModulo,
    NotificacionesModulo,
  ],
  controllers: [TicketsControlador],
  providers: [
    TicketsServicio,
    { provide: TICKET_REPOSITORIO, useClass: TicketRepositorioPrisma },
  ],
  exports: [TicketsServicio, TICKET_REPOSITORIO],
})
export class TicketsModulo {}
