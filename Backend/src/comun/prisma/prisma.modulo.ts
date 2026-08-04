import { Global, Module } from '@nestjs/common';
import { PrismaServicio } from './prisma.servicio';

/**
 * Modulo global de persistencia.
 *
 * Se marca @Global porque practicamente todos los repositorios lo necesitan;
 * declararlo en cada modulo seria ruido sin beneficio.
 */
@Global()
@Module({
  providers: [PrismaServicio],
  exports: [PrismaServicio],
})
export class PrismaModulo {}
