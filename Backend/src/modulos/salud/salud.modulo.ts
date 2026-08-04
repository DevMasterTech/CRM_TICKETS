import { Module } from '@nestjs/common';
import { SaludControlador } from './salud.controlador';

@Module({
  // PrismaServicio llega por el modulo global de persistencia.
  controllers: [SaludControlador],
})
export class SaludModulo {}
