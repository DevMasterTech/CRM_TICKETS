import { Inject, Injectable } from '@nestjs/common';
import { ErrorReglaNegocio } from '../../comun/excepciones/errores-dominio';
import { UsuarioAutenticado } from '../autenticacion/dominio/carga-jwt';
import { PoliticaAccesoTicket } from '../tickets/dominio/politica-acceso-ticket';
import {
  ConteoPorCategoria,
  ConteoPorEstado,
  ConteoPorPrioridad,
  PuntoSerieTiempo,
  RangoFechas,
  REPORTES_REPOSITORIO,
  RendimientoAgente,
  ReportesRepositorio,
  ResumenTablero,
  TicketsPorCliente,
} from './dominio/reportes.repositorio';
import { RangoReporteDto } from './dto/rango-reporte.dto';

/** Respuesta completa del tablero, en una sola peticion. */
export interface Tablero {
  rango: { desde: string; hasta: string };
  resumen: ResumenTablero;
  porEstado: ConteoPorEstado[];
  porPrioridad: ConteoPorPrioridad[];
  porCategoria: ConteoPorCategoria[];
  serieDiaria: PuntoSerieTiempo[];
  topClientes: TicketsPorCliente[];
}

/** Casos de uso de reportes y metricas. */
@Injectable()
export class ReportesServicio {
  private static readonly DIAS_POR_DEFECTO = 30;
  /** Tope del rango: mas alla, las agregaciones dejan de ser interactivas. */
  private static readonly DIAS_MAXIMOS = 366;

  constructor(
    @Inject(REPORTES_REPOSITORIO)
    private readonly repositorio: ReportesRepositorio,
  ) {}

  /**
   * Tablero principal. Las consultas se lanzan en paralelo porque son
   * independientes: el tiempo total es el de la mas lenta, no la suma.
   */
  async obtenerTablero(
    parametros: RangoReporteDto,
    solicitante: UsuarioAutenticado,
  ): Promise<Tablero> {
    const rango = this.resolverRango(parametros);
    const agenteId = this.resolverAgente(parametros, solicitante);

    const [resumen, porEstado, porPrioridad, porCategoria, serieDiaria, topClientes] =
      await Promise.all([
        this.repositorio.obtenerResumen(rango, agenteId),
        this.repositorio.contarPorEstado(rango, agenteId),
        this.repositorio.contarPorPrioridad(rango, agenteId),
        this.repositorio.contarPorCategoria(rango, agenteId),
        this.repositorio.obtenerSerieDiaria(rango, agenteId),
        this.repositorio.obtenerTopClientes(rango, parametros.limite ?? 10),
      ]);

    return {
      rango: {
        desde: rango.desde.toISOString(),
        hasta: rango.hasta.toISOString(),
      },
      resumen,
      porEstado,
      porPrioridad,
      porCategoria,
      serieDiaria,
      topClientes,
    };
  }

  obtenerResumen(
    parametros: RangoReporteDto,
    solicitante: UsuarioAutenticado,
  ): Promise<ResumenTablero> {
    return this.repositorio.obtenerResumen(
      this.resolverRango(parametros),
      this.resolverAgente(parametros, solicitante),
    );
  }

  /** Comparativa entre agentes. Reservado a supervision (ver controlador). */
  obtenerRendimientoAgentes(parametros: RangoReporteDto): Promise<RendimientoAgente[]> {
    return this.repositorio.obtenerRendimientoAgentes(this.resolverRango(parametros));
  }

  obtenerTopClientes(parametros: RangoReporteDto): Promise<TicketsPorCliente[]> {
    return this.repositorio.obtenerTopClientes(
      this.resolverRango(parametros),
      parametros.limite ?? 10,
    );
  }

  /**
   * Normaliza el rango: aplica valores por defecto y valida los limites.
   * Centralizarlo evita que cada endpoint repita la misma comprobacion.
   */
  private resolverRango(parametros: RangoReporteDto): RangoFechas {
    const hasta = parametros.hasta ?? new Date();
    const desde =
      parametros.desde ??
      new Date(hasta.getTime() - ReportesServicio.DIAS_POR_DEFECTO * 86_400_000);

    if (desde > hasta) {
      throw new ErrorReglaNegocio('La fecha inicial no puede ser posterior a la final.');
    }

    const dias = (hasta.getTime() - desde.getTime()) / 86_400_000;
    if (dias > ReportesServicio.DIAS_MAXIMOS) {
      throw new ErrorReglaNegocio(
        `El rango no puede exceder ${ReportesServicio.DIAS_MAXIMOS} dias.`,
      );
    }

    return { desde, hasta };
  }

  /**
   * Un agente solo ve sus propias metricas, aunque pida las de otro. Los roles
   * de supervision pueden filtrar libremente.
   */
  private resolverAgente(
    parametros: RangoReporteDto,
    solicitante: UsuarioAutenticado,
  ): string | undefined {
    if (!PoliticaAccesoTicket.tieneVisibilidadTotal(solicitante)) {
      return solicitante.id;
    }

    return parametros.agenteId;
  }
}
