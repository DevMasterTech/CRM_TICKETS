import { HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ErrorAccesoDenegado,
  ErrorCredencialesInvalidas,
  ErrorDominio,
  ErrorRecursoDuplicado,
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
  ErrorTransicionInvalida,
} from './errores-dominio';

/**
 * Traduccion de excepcion a codigo HTTP.
 *
 * Vive aqui y no dentro del filtro porque hay dos consumidores: el filtro
 * global, que construye la respuesta, y el interceptor de auditoria, que
 * necesita el mismo codigo para registrarlo. Cuando el mapeo estaba solo en el
 * filtro, la auditoria anotaba 500 en toda operacion rechazada y hacia
 * indistinguible un fallo del servidor de un permiso denegado.
 */

/** Mapa error de dominio -> codigo HTTP. Abierto a extension (OCP). */
const MAPA_ESTADOS = new Map<Function, HttpStatus>([
  [ErrorRecursoNoEncontrado, HttpStatus.NOT_FOUND],
  [ErrorRecursoDuplicado, HttpStatus.CONFLICT],
  [ErrorReglaNegocio, HttpStatus.CONFLICT],
  [ErrorTransicionInvalida, HttpStatus.CONFLICT],
  [ErrorAccesoDenegado, HttpStatus.FORBIDDEN],
  [ErrorCredencialesInvalidas, HttpStatus.UNAUTHORIZED],
]);

/** Codigos de Prisma que corresponden a un error del cliente, no del servidor. */
const MAPA_PRISMA: Record<string, HttpStatus> = {
  // Violacion de restriccion unica.
  P2002: HttpStatus.CONFLICT,
  // Clave foranea invalida o registro inexistente.
  P2003: HttpStatus.NOT_FOUND,
  P2025: HttpStatus.NOT_FOUND,
  // Borrado bloqueado por registros dependientes (onDelete: Restrict).
  P2014: HttpStatus.CONFLICT,
};

/** Devuelve el codigo HTTP que corresponde a la excepcion recibida. */
export function resolverEstadoHttp(excepcion: unknown): HttpStatus {
  if (excepcion instanceof ErrorDominio) {
    return MAPA_ESTADOS.get(excepcion.constructor) ?? HttpStatus.BAD_REQUEST;
  }

  if (excepcion instanceof HttpException) {
    return excepcion.getStatus();
  }

  if (excepcion instanceof Prisma.PrismaClientKnownRequestError) {
    return MAPA_PRISMA[excepcion.code] ?? HttpStatus.INTERNAL_SERVER_ERROR;
  }

  // Cualquier otra cosa es un fallo no previsto del servidor.
  return HttpStatus.INTERNAL_SERVER_ERROR;
}

/** Codigo de Prisma -> codigo de error propio, para la respuesta al cliente. */
export function codigoPrisma(error: Prisma.PrismaClientKnownRequestError): string {
  switch (error.code) {
    case 'P2002':
      return 'RECURSO_DUPLICADO';
    case 'P2003':
    case 'P2025':
      return 'RECURSO_NO_ENCONTRADO';
    case 'P2014':
      return 'REGLA_NEGOCIO_VIOLADA';
    default:
      return 'ERROR_BASE_DATOS';
  }
}
