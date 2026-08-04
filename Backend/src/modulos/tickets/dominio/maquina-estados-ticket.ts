import { EstadoTicket } from '@prisma/client';
import { ErrorTransicionInvalida } from '../../../comun/excepciones/errores-dominio';

/**
 * Transiciones validas del ciclo de vida de un ticket.
 *
 * SRP: esta clase es la unica autoridad sobre "que estado puede seguir a
 * cual". El servicio le pregunta en lugar de repartir condicionales por todo
 * el codigo, y las reglas quedan verificables con pruebas unitarias sin base
 * de datos ni framework.
 */
export class MaquinaEstadosTicket {
  private static readonly TRANSICIONES: Record<EstadoTicket, EstadoTicket[]> = {
    [EstadoTicket.ABIERTO]: [
      EstadoTicket.EN_PROGRESO,
      EstadoTicket.EN_ESPERA,
      EstadoTicket.CANCELADO,
    ],
    [EstadoTicket.EN_PROGRESO]: [
      EstadoTicket.EN_ESPERA,
      EstadoTicket.RESUELTO,
      EstadoTicket.CANCELADO,
    ],
    [EstadoTicket.EN_ESPERA]: [
      EstadoTicket.EN_PROGRESO,
      EstadoTicket.RESUELTO,
      EstadoTicket.CANCELADO,
    ],
    // Resuelto admite reapertura: el cliente puede reportar que no se soluciono.
    [EstadoTicket.RESUELTO]: [EstadoTicket.CERRADO, EstadoTicket.EN_PROGRESO],
    // Cerrado tambien se reabre, pero pasa por EN_PROGRESO: nunca vuelve a
    // ABIERTO, porque ya fue trabajado y eso distorsionaria las metricas.
    [EstadoTicket.CERRADO]: [EstadoTicket.EN_PROGRESO],
    // Cancelado es terminal: si se necesita retomar, se crea un ticket nuevo.
    [EstadoTicket.CANCELADO]: [],
  };

  /** Estados en los que el ticket sigue requiriendo atencion. */
  static readonly ESTADOS_ACTIVOS: readonly EstadoTicket[] = [
    EstadoTicket.ABIERTO,
    EstadoTicket.EN_PROGRESO,
    EstadoTicket.EN_ESPERA,
  ];

  /** Estados que detienen el conteo de SLA. */
  static readonly ESTADOS_FINALES: readonly EstadoTicket[] = [
    EstadoTicket.RESUELTO,
    EstadoTicket.CERRADO,
    EstadoTicket.CANCELADO,
  ];

  /** Indica si la transicion esta permitida. */
  static puedeTransicionar(desde: EstadoTicket, hacia: EstadoTicket): boolean {
    return MaquinaEstadosTicket.TRANSICIONES[desde].includes(hacia);
  }

  /** Valida la transicion o lanza ErrorTransicionInvalida. */
  static validarTransicion(desde: EstadoTicket, hacia: EstadoTicket): void {
    if (desde === hacia) {
      throw new ErrorTransicionInvalida(desde, hacia);
    }

    if (!MaquinaEstadosTicket.puedeTransicionar(desde, hacia)) {
      throw new ErrorTransicionInvalida(desde, hacia);
    }
  }

  /** Estados alcanzables desde el actual. Alimenta los menus del frontend. */
  static transicionesDisponibles(desde: EstadoTicket): EstadoTicket[] {
    return [...MaquinaEstadosTicket.TRANSICIONES[desde]];
  }

  static esActivo(estado: EstadoTicket): boolean {
    return MaquinaEstadosTicket.ESTADOS_ACTIVOS.includes(estado);
  }

  static esFinal(estado: EstadoTicket): boolean {
    return MaquinaEstadosTicket.ESTADOS_FINALES.includes(estado);
  }
}
