import { Module } from '@nestjs/common';
import { SESION_REPOSITORIO } from './dominio/sesion.repositorio';
import { SesionRepositorioPrisma } from './infraestructura/sesion.repositorio.prisma';
import { SesionesControlador } from './sesiones.controlador';
import { SesionesServicio } from './sesiones.servicio';

@Module({
  controllers: [SesionesControlador],
  providers: [
    SesionesServicio,
    { provide: SESION_REPOSITORIO, useClass: SesionRepositorioPrisma },
  ],
  // Autenticacion lo necesita para abrir sesiones y para validarlas en cada
  // peticion desde la estrategia JWT.
  exports: [SesionesServicio],
})
export class SesionesModulo {}
