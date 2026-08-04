import { Module } from '@nestjs/common';
import { CatalogosModulo } from '../catalogos/catalogos.modulo';
import { ClientesControlador } from './clientes.controlador';
import { ClientesServicio } from './clientes.servicio';
import { CLIENTE_REPOSITORIO } from './dominio/cliente.repositorio';
import { ClienteRepositorioPrisma } from './infraestructura/cliente.repositorio.prisma';

@Module({
  // Necesario para validar la ciudad contra el catalogo geografico.
  imports: [CatalogosModulo],
  controllers: [ClientesControlador],
  providers: [
    ClientesServicio,
    { provide: CLIENTE_REPOSITORIO, useClass: ClienteRepositorioPrisma },
  ],
  exports: [ClientesServicio, CLIENTE_REPOSITORIO],
})
export class ClientesModulo {}
