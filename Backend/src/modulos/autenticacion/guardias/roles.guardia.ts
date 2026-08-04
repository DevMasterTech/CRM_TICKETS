import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Rol } from '@prisma/client';
import { ErrorAccesoDenegado } from '../../../comun/excepciones/errores-dominio';
import { CLAVE_ROLES } from '../decoradores/roles.decorador';
import { UsuarioAutenticado } from '../dominio/carga-jwt';

/**
 * Control de acceso basado en roles (RBAC).
 *
 * Se ejecuta despues del guardia JWT, por lo que puede confiar en que
 * `request.usuario` ya esta poblado y verificado.
 */
@Injectable()
export class RolesGuardia implements CanActivate {
  /**
   * Jerarquia de roles: un rol hereda los permisos de los inferiores.
   * Declararla aqui evita listar todos los roles en cada decorador.
   */
  private static readonly NIVEL: Record<Rol, number> = {
    [Rol.AGENTE]: 1,
    [Rol.SUPERVISOR]: 2,
    [Rol.ADMINISTRADOR]: 3,
    // Autoridad maxima: gobierna el sistema, no atiende tickets.
    [Rol.SUPERADMIN]: 4,
  };

  constructor(private readonly reflector: Reflector) {}

  canActivate(contexto: ExecutionContext): boolean {
    const rolesRequeridos = this.reflector.getAllAndOverride<Rol[]>(CLAVE_ROLES, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);

    // Sin @Roles() el endpoint solo pide autenticacion.
    if (!rolesRequeridos?.length) {
      return true;
    }

    const peticion = contexto
      .switchToHttp()
      .getRequest<{ usuario?: UsuarioAutenticado }>();
    const usuario = peticion.usuario;

    if (!usuario) {
      throw new ErrorAccesoDenegado('Debes iniciar sesion para continuar.');
    }

    const nivelUsuario = RolesGuardia.NIVEL[usuario.rol];
    const nivelMinimo = Math.min(
      ...rolesRequeridos.map((rol) => RolesGuardia.NIVEL[rol]),
    );

    if (nivelUsuario < nivelMinimo) {
      throw new ErrorAccesoDenegado(
        'Tu rol no tiene permisos suficientes para esta operacion.',
      );
    }

    return true;
  }
}
