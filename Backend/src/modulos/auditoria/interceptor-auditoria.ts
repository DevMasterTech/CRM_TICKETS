import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { resolverEstadoHttp } from '../../comun/excepciones/resolver-estado-http';
import { UsuarioAutenticado } from '../autenticacion/dominio/carga-jwt';
import {
  AUDITORIA_REPOSITORIO,
  AuditoriaRepositorio,
} from './dominio/auditoria.repositorio';

/**
 * Registra en la bitacora toda operacion que modifica datos.
 *
 * Solo se auditan POST, PATCH, PUT y DELETE: registrar tambien las lecturas
 * multiplicaria el volumen por veinte sin aportar nada, porque un GET no cambia
 * el estado del sistema.
 *
 * Se ejecuta despues del controlador para conocer el codigo de respuesta, de
 * modo que la bitacora distingue un intento rechazado de uno consumado.
 */
@Injectable()
export class InterceptorAuditoria implements NestInterceptor {
  /** Metodos que modifican estado. */
  private static readonly METODOS_AUDITADOS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

  /**
   * Campos que nunca deben quedar escritos en la bitacora, ni siquiera
   * cifrados. Se comparan en minusculas y por coincidencia parcial, para
   * cubrir variantes como `claveActual` o `claveNueva`.
   */
  private static readonly CAMPOS_SENSIBLES = [
    'clave',
    'password',
    'token',
    'secreto',
    'secret',
    'authorization',
  ];

  /** Rutas que no se auditan por ser ruido operativo. */
  private static readonly RUTAS_EXCLUIDAS = ['/salud', '/notificaciones'];

  constructor(
    @Inject(AUDITORIA_REPOSITORIO)
    private readonly repositorio: AuditoriaRepositorio,
  ) {}

  intercept(contexto: ExecutionContext, siguiente: CallHandler): Observable<unknown> {
    const http = contexto.switchToHttp();
    const peticion = http.getRequest<Request & { usuario?: UsuarioAutenticado }>();

    if (!this.debeAuditar(peticion)) {
      return siguiente.handle();
    }

    // `tap` con los tres callbacks: se audita el exito y tambien el error, para
    // que un intento denegado (403) deje rastro. Es justamente lo que interesa
    // revisar en una auditoria.
    return siguiente.handle().pipe(
      tap({
        next: () => {
          const respuesta = http.getResponse<Response>();
          void this.guardar(peticion, respuesta.statusCode);
        },
        error: (fallo: unknown) => {
          // Se usa el mismo mapeo que el filtro global. Deducirlo aqui por
          // separado hacia que todo error de dominio se anotara como 500, y una
          // auditoria que no distingue un permiso denegado de una caida del
          // servidor no sirve para auditar.
          void this.guardar(peticion, resolverEstadoHttp(fallo));
        },
      }),
    );
  }

  private debeAuditar(peticion: Request): boolean {
    if (!InterceptorAuditoria.METODOS_AUDITADOS.has(peticion.method)) {
      return false;
    }

    return !InterceptorAuditoria.RUTAS_EXCLUIDAS.some((ruta) =>
      peticion.path.includes(ruta),
    );
  }

  private async guardar(
    peticion: Request & { usuario?: UsuarioAutenticado },
    codigoEstado: number,
  ): Promise<void> {
    const usuario = peticion.usuario;
    const { entidad, entidadId } = this.deducirEntidad(peticion.path);

    await this.repositorio.registrar({
      metodo: peticion.method,
      ruta: peticion.originalUrl ?? peticion.path,
      entidad,
      entidadId,
      codigoEstado,
      usuarioId: usuario?.id ?? null,
      // Se guardan correo y rol del momento: si el usuario cambia de rol mas
      // tarde, el registro sigue reflejando con que autoridad actuo.
      correoUsuario: usuario?.correo ?? null,
      rolUsuario: usuario?.rol ?? null,
      direccionIp: this.obtenerIp(peticion),
      cargaUtil: this.depurar(peticion.body),
    });
  }

  /**
   * Deduce la entidad y su identificador de la ruta.
   * "/api/v1/tickets/abc-123/estado" -> { entidad: "tickets", entidadId: "abc-123" }
   */
  private deducirEntidad(ruta: string): { entidad: string; entidadId: string | null } {
    // Se descarta el prefijo de la API para quedarse con los segmentos utiles.
    const segmentos = ruta
      .split('/')
      .filter(Boolean)
      .filter((segmento) => segmento !== 'api' && !/^v\d+$/.test(segmento));

    const entidad = segmentos[0] ?? 'desconocida';

    // El identificador es el primer segmento con forma de UUID o de numero.
    const identificador =
      segmentos
        .slice(1)
        .find(
          (segmento) =>
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              segmento,
            ) || /^\d+$/.test(segmento),
        ) ?? null;

    return { entidad, entidadId: identificador };
  }

  /**
   * Copia el cuerpo sustituyendo los campos sensibles.
   *
   * Sin esto, la bitacora guardaria las contrasenas en claro de cada alta de
   * usuario y de cada cambio de credenciales: convertiria la auditoria en el
   * mayor agujero de seguridad del sistema.
   */
  private depurar(cuerpo: unknown): unknown {
    if (cuerpo === null || cuerpo === undefined) return null;

    if (Array.isArray(cuerpo)) {
      return cuerpo.map((elemento) => this.depurar(elemento));
    }

    if (typeof cuerpo !== 'object') return cuerpo;

    const resultado: Record<string, unknown> = {};

    for (const [clave, valor] of Object.entries(cuerpo as Record<string, unknown>)) {
      const esSensible = InterceptorAuditoria.CAMPOS_SENSIBLES.some((sensible) =>
        clave.toLowerCase().includes(sensible),
      );

      if (esSensible) {
        resultado[clave] = '[omitido]';
        continue;
      }

      if (typeof valor === 'object' && valor !== null) {
        resultado[clave] = this.depurar(valor);
        continue;
      }

      // Los textos largos se recortan: la bitacora no es el lugar para guardar
      // la descripcion completa de un ticket.
      resultado[clave] =
        typeof valor === 'string' && valor.length > 500
          ? `${valor.slice(0, 500)}... [recortado]`
          : valor;
    }

    return resultado;
  }

  /** IP real del cliente, teniendo en cuenta el proxy de nginx. */
  private obtenerIp(peticion: Request): string | null {
    const reenviada = peticion.headers['x-forwarded-for'];

    if (typeof reenviada === 'string') {
      return reenviada.split(',')[0]?.trim() ?? null;
    }

    if (Array.isArray(reenviada)) {
      return reenviada[0]?.split(',')[0]?.trim() ?? null;
    }

    return peticion.ip ?? null;
  }
}
