import { SetMetadata } from '@nestjs/common';
import { Rol } from '@prisma/client';

export const CLAVE_ROLES = 'rolesPermitidos';

/**
 * Declara que roles pueden ejecutar un endpoint.
 *
 * Uso: @Roles(Rol.ADMINISTRADOR, Rol.SUPERVISOR)
 * Sin el decorador, basta con estar autenticado.
 */
export const Roles = (...roles: Rol[]) => SetMetadata(CLAVE_ROLES, roles);
