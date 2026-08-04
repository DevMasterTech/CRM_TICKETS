import { Global, Module } from '@nestjs/common';
import { AuditoriaControlador } from './auditoria.controlador';
import { AUDITORIA_REPOSITORIO } from './dominio/auditoria.repositorio';
import { AuditoriaRepositorioPrisma } from './infraestructura/auditoria.repositorio.prisma';

/**
 * Se marca @Global porque el interceptor de auditoria se registra en el modulo
 * raiz y necesita resolver el token del repositorio desde ahi.
 */
@Global()
@Module({
  controllers: [AuditoriaControlador],
  providers: [
    { provide: AUDITORIA_REPOSITORIO, useClass: AuditoriaRepositorioPrisma },
  ],
  exports: [AUDITORIA_REPOSITORIO],
})
export class AuditoriaModulo {}
