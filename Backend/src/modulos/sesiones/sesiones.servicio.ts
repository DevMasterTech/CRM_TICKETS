import { Inject, Injectable } from '@nestjs/common';
import { SesionUsuario } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import {
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
} from '../../comun/excepciones/errores-dominio';
import {
  DatosCrearSesion,
  SESION_REPOSITORIO,
  SesionConUsuario,
  SesionRepositorio,
} from './dominio/sesion.repositorio';
import { FiltrarSesionesDto } from './dto/filtrar-sesiones.dto';

/**
 * Casos de uso de sesiones.
 *
 * Un JWT es autocontenido: el servidor no guarda estado y por eso no se puede
 * "borrar" un token ya emitido. Registrando cada sesion y metiendo su
 * identificador en el token (jti), la validacion pasa a depender de una fila de
 * la base, que si se puede revocar. Es lo que permite cerrar la sesion de otra
 * persona sin esperar a que caduque.
 */
@Injectable()
export class SesionesServicio {
  constructor(
    @Inject(SESION_REPOSITORIO)
    private readonly repositorio: SesionRepositorio,
  ) {}

  /** Abre una sesion. Lo llama el flujo de inicio de sesion. */
  crear(datos: DatosCrearSesion): Promise<SesionUsuario> {
    return this.repositorio.crear(datos);
  }

  /** Comprueba que la sesion siga vigente. Lo llama la estrategia JWT. */
  estaVigente(id: string): Promise<SesionUsuario | null> {
    return this.repositorio.buscarVigente(id);
  }

  registrarActividad(id: string): Promise<void> {
    return this.repositorio.registrarActividad(id);
  }

  listar(filtros: FiltrarSesionesDto): Promise<ResultadoPaginado<SesionConUsuario>> {
    return this.repositorio.listar(filtros);
  }

  /** Cierra la sesion actual del propio usuario. */
  async cerrarPropia(sesionId: string, usuarioId: string): Promise<void> {
    const sesion = await this.repositorio.buscarVigente(sesionId);

    // Se comprueba la propiedad de forma explicita: aunque el identificador
    // venga del token, nunca se revoca sin confirmar de quien es la sesion.
    if (!sesion || sesion.usuarioId !== usuarioId) {
      throw new ErrorRecursoNoEncontrado('la sesión', sesionId);
    }

    await this.repositorio.revocar(sesionId, usuarioId);
  }

  /**
   * Revoca una sesion ajena. Reservado al superadministrador.
   *
   * Se impide revocar la sesion con la que se esta operando: dejaria al
   * superadministrador fuera del sistema en mitad de la tarea. Para eso existe
   * el cierre de sesion normal.
   */
  async revocar(
    id: string,
    sesionActualId: string,
    solicitanteId: string,
  ): Promise<SesionUsuario> {
    if (id === sesionActualId) {
      throw new ErrorReglaNegocio(
        'No puedes revocar la sesión con la que estas trabajando. ' +
          'Usa el cierre de sesión normal.',
      );
    }

    const sesion = await this.repositorio.revocar(id, solicitanteId);

    if (!sesion) {
      throw new ErrorRecursoNoEncontrado('la sesión', id);
    }

    return sesion;
  }

  /**
   * Cierra todas las sesiones de un usuario. Es la accion a ejecutar cuando se
   * sospecha que sus credenciales quedaron expuestas.
   */
  async revocarTodasDeUsuario(
    usuarioId: string,
    solicitanteId: string,
  ): Promise<{ revocadas: number }> {
    if (usuarioId === solicitanteId) {
      throw new ErrorReglaNegocio(
        'No puedes revocar todas tus propias sesiones desde aquí: ' +
          'perderias el acceso de inmediato.',
      );
    }

    return {
      revocadas: await this.repositorio.revocarTodasDeUsuario(usuarioId, solicitanteId),
    };
  }

  /** Limpia sesiones vencidas hace mas de 30 dias. */
  async purgar(): Promise<{ eliminadas: number }> {
    return { eliminadas: await this.repositorio.purgarVencidas(30) };
  }
}
