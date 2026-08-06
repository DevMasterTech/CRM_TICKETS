import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { ErrorDominio } from '../excepciones/errores-dominio';
import {
  codigoPrisma,
  resolverEstadoHttp,
} from '../excepciones/resolver-estado-http';

/** Forma unica de todas las respuestas de error de la API. */
interface RespuestaError {
  exito: false;
  codigo: string;
  mensaje: string;
  detalles?: unknown;
  ruta: string;
  marcaTiempo: string;
}

/**
 * Traduce cualquier excepcion a una respuesta HTTP uniforme.
 *
 * SRP: concentra toda la conversion error -> HTTP. Los servicios lanzan
 * errores de dominio y no vuelven a repetir codigos de estado.
 */
@Catch()
export class FiltroExcepcionesGlobal implements ExceptionFilter {
  private readonly registro = new Logger(FiltroExcepcionesGlobal.name);

  catch(excepcion: unknown, host: ArgumentsHost): void {
    const contexto = host.switchToHttp();
    const respuesta = contexto.getResponse<Response>();
    const peticion = contexto.getRequest<Request>();

    const { estado, cuerpo } = this.resolver(excepcion, peticion.url);

    // Los 5xx son fallas nuestras: se registran con traza completa.
    if (estado >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.registro.error(
        `${peticion.method} ${peticion.url} -> ${estado} ${cuerpo.mensaje}`,
        excepcion instanceof Error ? excepcion.stack : String(excepcion),
      );
    } else {
      this.registro.warn(`${peticion.method} ${peticion.url} -> ${estado} ${cuerpo.mensaje}`);
    }

    respuesta.status(estado).json(cuerpo);
  }

  private resolver(
    excepcion: unknown,
    ruta: string,
  ): { estado: HttpStatus; cuerpo: RespuestaError } {
    const base = { exito: false as const, ruta, marcaTiempo: new Date().toISOString() };

    // 1) Errores de dominio propios. El codigo lo resuelve el mapeo compartido,
    // que tambien usa el interceptor de auditoria.
    if (excepcion instanceof ErrorDominio) {
      return {
        estado: resolverEstadoHttp(excepcion),
        cuerpo: { ...base, codigo: excepcion.codigo, mensaje: excepcion.message },
      };
    }

    // 2) Excepciones HTTP de Nest (incluye los errores de validacion).
    if (excepcion instanceof HttpException) {
      const respuestaNest = excepcion.getResponse();
      const esObjeto = typeof respuestaNest === 'object' && respuestaNest !== null;
      const detalles = esObjeto
        ? (respuestaNest as Record<string, unknown>).message
        : undefined;

      return {
        estado: excepcion.getStatus(),
        cuerpo: {
          ...base,
          codigo: 'ERROR_SOLICITUD',
          mensaje: Array.isArray(detalles)
            ? 'La solicitud contiene datos inválidos.'
            : excepcion.message,
          ...(Array.isArray(detalles) ? { detalles } : {}),
        },
      };
    }

    // 3) Errores conocidos de Prisma: se traducen para no filtrar SQL interno.
    if (excepcion instanceof Prisma.PrismaClientKnownRequestError) {
      return this.resolverPrisma(excepcion, base, ruta);
    }

    // 4) Cualquier otra cosa es un fallo no previsto: nunca exponer detalles.
    return {
      estado: HttpStatus.INTERNAL_SERVER_ERROR,
      cuerpo: {
        ...base,
        codigo: 'ERROR_INTERNO',
        mensaje: 'Ocurrio un error interno. Intenta de nuevo mas tarde.',
      },
    };
  }

  private resolverPrisma(
    error: Prisma.PrismaClientKnownRequestError,
    base: Omit<RespuestaError, 'codigo' | 'mensaje'>,
    _ruta: string,
  ): { estado: HttpStatus; cuerpo: RespuestaError } {
    // El codigo HTTP y el codigo de error salen del mapeo compartido; aqui solo
    // se redacta el mensaje para el usuario.
    const estado = resolverEstadoHttp(error);

    if (estado === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.registro.error(`Error Prisma no mapeado: ${error.code}`, error.stack);
    }

    const mensajes: Record<string, string> = {
      P2002: (() => {
        const campos = (error.meta?.target as string[] | undefined)?.join(', ');
        return campos
          ? `Ya existe un registro con el mismo valor en: ${campos}.`
          : 'Ya existe un registro con esos datos.';
      })(),
      P2003: 'Alguno de los registros referenciados no existe.',
      P2025: 'Alguno de los registros referenciados no existe.',
      P2014: 'No se puede eliminar el registro porque tiene información asociada.',
    };

    return {
      estado,
      cuerpo: {
        ...base,
        codigo: codigoPrisma(error),
        // Nunca se expone el SQL ni el detalle interno de Prisma.
        mensaje: mensajes[error.code] ?? 'Ocurrio un error al acceder a la información.',
      },
    };
  }
}
