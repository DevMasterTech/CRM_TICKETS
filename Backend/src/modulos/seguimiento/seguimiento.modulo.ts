import { Module } from '@nestjs/common';
import { SEGUIMIENTO_REPOSITORIO } from './dominio/seguimiento.repositorio';
import { SeguimientoRepositorioPrisma } from './infraestructura/seguimiento.repositorio.prisma';
import { SeguimientoControlador } from './seguimiento.controlador';
import { SeguimientoServicio } from './seguimiento.servicio';

/**
 * Consulta publica de tickets.
 *
 * Tiene su propio repositorio en lugar de reutilizar TicketRepositorio, y es a
 * proposito: el repositorio de tickets devuelve el registro completo con todas
 * sus relaciones, justo lo que no debe salir por un canal sin autenticar. Un
 * puerto aparte, con solo tres metodos de lectura, hace imposible exponer de mas
 * por descuido (ISP).
 */
@Module({
  controllers: [SeguimientoControlador],
  providers: [
    SeguimientoServicio,
    { provide: SEGUIMIENTO_REPOSITORIO, useClass: SeguimientoRepositorioPrisma },
  ],
})
export class SeguimientoModulo {}
