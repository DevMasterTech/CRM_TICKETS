import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, map } from 'rxjs';

/** Envoltura estandar de las respuestas exitosas. */
export interface RespuestaExitosa<T> {
  exito: true;
  datos: T;
  meta?: unknown;
}

/**
 * Unifica el formato de todas las respuestas 2xx.
 *
 * El frontend siempre recibe `{ exito, datos, meta? }`, tanto en exito como
 * en error (ver FiltroExcepcionesGlobal). Si un servicio ya devolvio un
 * ResultadoPaginado, se preserva su `meta` en lugar de anidarlo.
 */
@Injectable()
export class InterceptorRespuesta<T>
  implements NestInterceptor<T, RespuestaExitosa<unknown>>
{
  intercept(
    _contexto: ExecutionContext,
    siguiente: CallHandler<T>,
  ): Observable<RespuestaExitosa<unknown>> {
    return siguiente.handle().pipe(
      map((resultado) => {
        // Caso paginado: se aplana para no exponer `datos.datos`.
        if (this.esPaginado(resultado)) {
          return { exito: true, datos: resultado.datos, meta: resultado.meta };
        }

        return { exito: true, datos: resultado ?? null };
      }),
    );
  }

  private esPaginado(valor: unknown): valor is { datos: unknown[]; meta: unknown } {
    return (
      typeof valor === 'object' &&
      valor !== null &&
      'datos' in valor &&
      'meta' in valor &&
      Array.isArray((valor as { datos: unknown }).datos)
    );
  }
}
