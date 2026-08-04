import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Rol } from '@prisma/client';
import {
  ErrorAccesoDenegado,
  ErrorCredencialesInvalidas,
} from '../../comun/excepciones/errores-dominio';
import { SesionesServicio } from '../sesiones/sesiones.servicio';
import { SERVICIO_HASH, ServicioHash } from '../usuarios/dominio/servicio-hash';
import {
  USUARIO_REPOSITORIO,
  UsuarioRepositorio,
} from '../usuarios/dominio/usuario.repositorio';
import { CargaJwt } from './dominio/carga-jwt';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto';

/** Datos de origen de la peticion, para registrarlos en la sesion. */
export interface OrigenPeticion {
  direccionIp?: string;
  agenteUsuario?: string;
}

/** Respuesta del inicio de sesion. */
export interface SesionIniciada {
  token: string;
  expiraEn: string;
  usuario: {
    id: string;
    nombreCompleto: string;
    nombreUsuario: string;
    correo: string;
    rol: Rol;
  };
}

/**
 * Casos de uso de autenticacion.
 *
 * SRP: solo emite y revoca credenciales. La gestion del ciclo de vida del
 * usuario (alta, edicion, baja) es responsabilidad de UsuariosServicio.
 */
@Injectable()
export class AutenticacionServicio {
  constructor(
    @Inject(USUARIO_REPOSITORIO)
    private readonly repositorio: UsuarioRepositorio,
    @Inject(SERVICIO_HASH)
    private readonly hash: ServicioHash,
    private readonly jwt: JwtService,
    private readonly sesiones: SesionesServicio,
    private readonly configuracion: ConfigService,
  ) {}

  async iniciarSesion(
    datos: IniciarSesionDto,
    origen: OrigenPeticion = {},
  ): Promise<SesionIniciada> {
    const usuario = await this.repositorio.buscarPorIdentificador(datos.identificador);

    // Si el usuario no existe se compara igual contra un hash ficticio: sin esto,
    // la respuesta seria notablemente mas rapida y permitiria deducir que
    // usuarios y correos estan registrados (enumeracion de cuentas).
    const hashComparacion =
      usuario?.claveHash ??
      '$2b$12$invalidoinvalidoinvalidoinvalidoinvalidoinvalidoinvalidoinvalid';

    const claveCorrecta = await this.hash.verificar(datos.clave, hashComparacion);

    if (!usuario || !claveCorrecta) {
      throw new ErrorCredencialesInvalidas();
    }

    if (!usuario.activo) {
      throw new ErrorAccesoDenegado(
        'Tu cuenta esta desactivada. Contacta al administrador.',
      );
    }

    const expiracion = this.configuracion.get<string>(
      'autenticacion.jwtExpiracion',
      '8h',
    );

    // La sesion se crea ANTES de firmar el token: su identificador va dentro,
    // y asi el token nunca puede referirse a una sesion que no existe.
    const sesion = await this.sesiones.crear({
      usuarioId: usuario.id,
      expiraEn: this.calcularExpiracion(expiracion),
      direccionIp: origen.direccionIp ?? null,
      agenteUsuario: origen.agenteUsuario ?? null,
    });

    // No bloquea la respuesta: si falla, el inicio de sesion sigue siendo valido.
    void this.repositorio.registrarAcceso(usuario.id);

    const carga: CargaJwt = {
      sub: usuario.id,
      correo: usuario.correo,
      rol: usuario.rol,
      jti: sesion.id,
    };

    return {
      token: await this.jwt.signAsync(carga),
      expiraEn: expiracion,
      usuario: {
        id: usuario.id,
        nombreCompleto: usuario.nombreCompleto,
        nombreUsuario: usuario.nombreUsuario,
        correo: usuario.correo,
        rol: usuario.rol,
      },
    };
  }

  /** Cierra la sesion actual, invalidando el token de inmediato. */
  async cerrarSesion(sesionId: string, usuarioId: string): Promise<void> {
    await this.sesiones.cerrarPropia(sesionId, usuarioId);
  }

  /**
   * Traduce la expiracion del token ("8h", "30m", "7d") a una fecha concreta,
   * para que la sesion caduque a la vez que el token.
   */
  private calcularExpiracion(expiracion: string): Date {
    const coincidencia = expiracion.trim().match(/^(\d+)\s*([smhd])$/i);

    if (!coincidencia) {
      // Formato no reconocido: se usan 8 horas, el valor por defecto.
      return new Date(Date.now() + 8 * 3_600_000);
    }

    const cantidad = Number(coincidencia[1]);
    const unidad = coincidencia[2].toLowerCase();

    const milisegundos: Record<string, number> = {
      s: 1_000,
      m: 60_000,
      h: 3_600_000,
      d: 86_400_000,
    };

    return new Date(Date.now() + cantidad * milisegundos[unidad]);
  }
}
