import { Rol } from '@prisma/client';

/**
 * Contenido del token JWT.
 *
 * Se guarda lo minimo necesario para autorizar sin volver a consultar la base
 * en cada peticion: identificador, correo y rol. Nunca datos sensibles: el
 * payload de un JWT esta firmado, no cifrado, y cualquiera puede leerlo.
 */
export interface CargaJwt {
  /** Identificador del usuario (subject). */
  sub: string;
  correo: string;
  rol: Rol;
  /**
   * Identificador de la sesion (JWT ID).
   *
   * Es lo que hace revocable un token: la estrategia comprueba en cada peticion
   * que la sesion siga vigente. Sin esto, un JWT emitido no se puede invalidar
   * antes de que caduque.
   */
  jti: string;
}

/**
 * Usuario autenticado tal como queda disponible en `request.usuario`.
 * Lo construye la estrategia JWT tras validar el token.
 */
export interface UsuarioAutenticado {
  id: string;
  correo: string;
  nombreUsuario: string;
  nombreCompleto: string;
  rol: Rol;
  /** Sesion con la que se autentico, para poder cerrarla o auditarla. */
  sesionId: string;
}
