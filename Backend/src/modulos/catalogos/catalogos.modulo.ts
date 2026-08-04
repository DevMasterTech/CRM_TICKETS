import { Module } from '@nestjs/common';
import { CatalogosControlador } from './catalogos.controlador';
import { CatalogosServicio } from './catalogos.servicio';
import { CATALOGOS_REPOSITORIO } from './dominio/catalogos.repositorio';
import { CatalogosRepositorioPrisma } from './infraestructura/catalogos.repositorio.prisma';

@Module({
  controllers: [CatalogosControlador],
  providers: [
    CatalogosServicio,
    { provide: CATALOGOS_REPOSITORIO, useClass: CatalogosRepositorioPrisma },
  ],
  // Clientes y tickets lo consumen para validar ciudad, categoria y politica.
  exports: [CatalogosServicio],
})
export class CatalogosModulo {}
