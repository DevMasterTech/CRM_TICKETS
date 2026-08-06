import { EstadoTicket, PoliticaSla } from '@prisma/client';

/** Atributos de SLA derivados de un ticket. Ninguno se almacena. */
export interface SlaDerivado {
  vencimientoRespuesta: Date;
  vencimientoResolucion: Date;
  /** Minutos que faltan para vencer la resolucion. Negativo si ya vencio. */
  minutosRestantes: number | null;
  respuestaIncumplida: boolean;
  resolucionIncumplida: boolean;
  /** Activo y a menos de una hora de vencer (o ya vencido). */
  enRiesgo: boolean;
  /**
   * Si el plazo lo fijo una persona en lugar de la politica.
   *
   * Se expone para que la interfaz lo distinga: un plazo escrito a mano no se
   * puede explicar por la prioridad del ticket, y sin esta marca parecería un
   * error de calculo.
   */
  plazoManual: boolean;
}

/** Datos minimos del ticket necesarios para el calculo. */
export interface DatosSlaTicket {
  creadoEn: Date;
  estado: EstadoTicket;
  primeraRespuestaEn: Date | null;
  resueltoEn: Date | null;
  /** Plazos fijados a mano. Nulos significa "usar el de la politica". */
  vencimientoRespuestaManual?: Date | null;
  vencimientoResolucionManual?: Date | null;
}

/**
 * Calcula los atributos de SLA a partir de datos base.
 *
 * Estos valores NO viven en la tabla `tickets`: dependen de `creadoEn` y de la
 * politica referenciada, de modo que almacenarlos seria una dependencia
 * transitiva (violacion de 3FN) y permitiria que el valor guardado se
 * desincronizara del real.
 *
 * La misma aritmetica esta implementada en la vista `vista_sla_ticket` para las
 * consultas que filtran u ordenan por SLA en SQL. Esta clase es la version en
 * memoria, usada al devolver un ticket concreto; ambas deben coincidir y por
 * eso las reglas estan documentadas en un solo lugar (aqui).
 */
export class CalculadorSla {
  /** Margen para considerar un plazo "en riesgo" antes de vencer. */
  static readonly MINUTOS_RIESGO = 60;

  /** Estados en los que el ticket sigue consumiendo plazo. */
  private static readonly ESTADOS_ACTIVOS: readonly EstadoTicket[] = [
    EstadoTicket.ABIERTO,
    EstadoTicket.EN_PROGRESO,
    EstadoTicket.EN_ESPERA,
  ];

  /**
   * @param ticket Datos base del ticket.
   * @param politica Version de la politica vigente al crearse el ticket.
   * @param ahora Momento de referencia. Se inyecta para que las pruebas sean
   *              deterministas en lugar de depender del reloj del sistema.
   */
  static calcular(
    ticket: DatosSlaTicket,
    politica: Pick<PoliticaSla, 'minutosRespuesta' | 'minutosResolucion'>,
    ahora: Date = new Date(),
  ): SlaDerivado {
    // El plazo escrito a mano manda sobre el de la politica. Quien registra el
    // ticket sabe cosas que la prioridad no expresa (una pieza que hay que
    // importar, un compromiso pactado con el cliente).
    const vencimientoRespuesta =
      ticket.vencimientoRespuestaManual ??
      CalculadorSla.sumarMinutos(ticket.creadoEn, politica.minutosRespuesta);

    const vencimientoResolucion =
      ticket.vencimientoResolucionManual ??
      CalculadorSla.sumarMinutos(ticket.creadoEn, politica.minutosResolucion);

    const plazoManual =
      ticket.vencimientoRespuestaManual != null ||
      ticket.vencimientoResolucionManual != null;

    const estaActivo = CalculadorSla.ESTADOS_ACTIVOS.includes(ticket.estado);

    // Si ya se respondio, se compara contra el plazo. Si no y el ticket ya
    // cerro, nunca se respondio: se incumplio. Si sigue abierto, se compara el
    // plazo contra el momento actual.
    const respuestaIncumplida = ticket.primeraRespuestaEn
      ? ticket.primeraRespuestaEn > vencimientoRespuesta
      : estaActivo
        ? ahora > vencimientoRespuesta
        : true;

    // Los cancelados no cuentan: no llegaron a requerir solucion y penalizarlos
    // distorsionaria la metrica.
    const resolucionIncumplida =
      ticket.estado === EstadoTicket.CANCELADO
        ? false
        : ticket.resueltoEn
          ? ticket.resueltoEn > vencimientoResolucion
          : ahora > vencimientoResolucion;

    const minutosRestantes = estaActivo
      ? (vencimientoResolucion.getTime() - ahora.getTime()) / 60_000
      : null;

    return {
      vencimientoRespuesta,
      vencimientoResolucion,
      minutosRestantes: minutosRestantes === null ? null : Math.round(minutosRestantes),
      respuestaIncumplida,
      resolucionIncumplida,
      enRiesgo:
        estaActivo && minutosRestantes !== null
          ? minutosRestantes <= CalculadorSla.MINUTOS_RIESGO
          : false,
      plazoManual,
    };
  }

  private static sumarMinutos(fecha: Date, minutos: number): Date {
    return new Date(fecha.getTime() + minutos * 60_000);
  }
}
