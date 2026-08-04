import { ExecutionContext, createParamDecorator } from '@nestjs/common';
import { UsuarioAutenticado } from '../dominio/carga-jwt';

/**
 * Inyecta el usuario autenticado como parametro del controlador.
 *
 * Evita que cada metodo repita `@Req() peticion` y hurgue en el objeto de
 * Express, manteniendo los controladores independientes del transporte.
 *
 * Uso: obtenerPerfil(@UsuarioActual() usuario: UsuarioAutenticado)
 *      obtenerId(@UsuarioActual('id') id: string)
 */
export const UsuarioActual = createParamDecorator(
  (campo: keyof UsuarioAutenticado | undefined, contexto: ExecutionContext) => {
    const peticion = contexto
      .switchToHttp()
      .getRequest<{ usuario: UsuarioAutenticado }>();

    return campo ? peticion.usuario?.[campo] : peticion.usuario;
  },
);
