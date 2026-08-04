import { Module } from '@nestjs/common';
import { REPORTES_REPOSITORIO } from './dominio/reportes.repositorio';
import { ReportesRepositorioPrisma } from './infraestructura/reportes.repositorio.prisma';
import { ReportesControlador } from './reportes.controlador';
import { ReportesServicio } from './reportes.servicio';

@Module({
  controllers: [ReportesControlador],
  providers: [
    ReportesServicio,
    { provide: REPORTES_REPOSITORIO, useClass: ReportesRepositorioPrisma },
  ],
})
export class ReportesModulo {}
