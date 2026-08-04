import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { CLAVE_RUTA_PUBLICA } from '../decoradores/publico.decorador';

/**
 * Guardia de autenticacion registrado de forma global.
 *
 * Exige token en todos los endpoints salvo los marcados con @Publico().
 */
@Injectable()
export class JwtAuthGuardia extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(contexto: ExecutionContext) {
    // Se consulta metodo y clase: permite abrir un controlador completo.
    const esPublica = this.reflector.getAllAndOverride<boolean>(CLAVE_RUTA_PUBLICA, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);

    if (esPublica) {
      return true;
    }

    return super.canActivate(contexto);
  }

  /**
   * Passport deja el usuario en `request.user`. Se expone tambien como
   * `request.usuario` para mantener el codigo propio en un solo idioma.
   */
  handleRequest<TUsuario>(error: unknown, usuario: TUsuario, info: unknown, contexto: ExecutionContext): TUsuario {
    const resultado = super.handleRequest(error, usuario, info, contexto) as TUsuario;
    contexto.switchToHttp().getRequest().usuario = resultado;
    return resultado;
  }
}
