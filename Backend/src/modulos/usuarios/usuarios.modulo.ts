import { Module } from '@nestjs/common';
import { SERVICIO_HASH } from './dominio/servicio-hash';
import { USUARIO_REPOSITORIO } from './dominio/usuario.repositorio';
import { BcryptHashServicio } from './infraestructura/bcrypt-hash.servicio';
import { UsuarioRepositorioPrisma } from './infraestructura/usuario.repositorio.prisma';
import { UsuariosControlador } from './usuarios.controlador';
import { UsuariosServicio } from './usuarios.servicio';

/**
 * Modulo de usuarios: aqui se resuelve la inversion de dependencias.
 *
 * Los tokens abstractos se enlazan con sus implementaciones concretas. Cambiar
 * de Prisma a otro ORM, o de bcrypt a argon2, solo requiere editar este
 * archivo: ni los servicios ni los controladores se tocan (DIP + OCP).
 */
@Module({
  controllers: [UsuariosControlador],
  providers: [
    UsuariosServicio,
    { provide: USUARIO_REPOSITORIO, useClass: UsuarioRepositorioPrisma },
    { provide: SERVICIO_HASH, useClass: BcryptHashServicio },
  ],
  // Se exportan los tokens, no las clases concretas: los modulos que los
  // consumen (autenticacion, tickets) siguen dependiendo de abstracciones.
  exports: [UsuariosServicio, USUARIO_REPOSITORIO, SERVICIO_HASH],
})
export class UsuariosModulo {}
