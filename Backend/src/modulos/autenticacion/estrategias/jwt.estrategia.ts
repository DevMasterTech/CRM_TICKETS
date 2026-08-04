import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { SesionesServicio } from '../../sesiones/sesiones.servicio';
import {
  USUARIO_REPOSITORIO,
  UsuarioRepositorio,
} from '../../usuarios/dominio/usuario.repositorio';
import { CargaJwt, UsuarioAutenticado } from '../dominio/carga-jwt';

/**
 * Valida el token en cada peticion protegida.
 *
 * Se comprueban dos cosas mas alla de la firma:
 *
 *  1. Que el usuario siga activo. Aunque el rol viaje firmado en el token, se
 *     relee de la base para que una baja o un cambio de rol surta efecto de
 *     inmediato y no al expirar el token.
 *  2. Que la sesion (jti) no haya sido revocada. Es lo que permite cerrar la
 *     sesion de alguien sin esperar a que caduque su token.
 *
 * Son dos consultas por clave primaria: el costo es despreciable frente al
 * riesgo de dejar operando a quien ya no deberia.
 */
@Injectable()
export class JwtEstrategia extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configuracion: ConfigService,
    @Inject(USUARIO_REPOSITORIO)
    private readonly repositorio: UsuarioRepositorio,
    private readonly sesiones: SesionesServicio,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      // Nunca se aceptan tokens vencidos.
      ignoreExpiration: false,
      secretOrKey: configuracion.getOrThrow<string>('autenticacion.jwtSecreto'),
    });
  }

  async validate(carga: CargaJwt): Promise<UsuarioAutenticado> {
    // Un token sin jti es de una version anterior del sistema: se rechaza en
    // lugar de aceptarlo sin poder revocarlo.
    if (!carga.jti) {
      throw new UnauthorizedException(
        'La sesion no es valida. Vuelve a iniciar sesion.',
      );
    }

    const [usuario, sesion] = await Promise.all([
      this.repositorio.buscarPorId(carga.sub),
      this.sesiones.estaVigente(carga.jti),
    ]);

    if (!usuario || !usuario.activo) {
      throw new UnauthorizedException('La sesion no es valida o fue revocada.');
    }

    if (!sesion) {
      throw new UnauthorizedException(
        'Tu sesion fue cerrada. Vuelve a iniciar sesion.',
      );
    }

    // Marca de actividad sin bloquear la respuesta: es informativa y su fallo
    // no debe impedir atender la peticion.
    void this.sesiones.registrarActividad(carga.jti);

    return {
      id: usuario.id,
      correo: usuario.correo,
      nombreUsuario: usuario.nombreUsuario,
      nombreCompleto: usuario.nombreCompleto,
      rol: usuario.rol,
      sesionId: carga.jti,
    };
  }
}
