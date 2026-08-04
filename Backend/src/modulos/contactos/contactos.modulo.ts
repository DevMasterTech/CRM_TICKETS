import { Module } from '@nestjs/common';
import { ClientesModulo } from '../clientes/clientes.modulo';
import { ContactosControlador } from './contactos.controlador';
import { ContactosServicio } from './contactos.servicio';
import { CONTACTO_REPOSITORIO } from './dominio/contacto.repositorio';
import { ContactoRepositorioPrisma } from './infraestructura/contacto.repositorio.prisma';

@Module({
  // Necesario para validar que el cliente exista al crear un contacto.
  imports: [ClientesModulo],
  controllers: [ContactosControlador],
  providers: [
    ContactosServicio,
    { provide: CONTACTO_REPOSITORIO, useClass: ContactoRepositorioPrisma },
  ],
  exports: [ContactosServicio, CONTACTO_REPOSITORIO],
})
export class ContactosModulo {}
