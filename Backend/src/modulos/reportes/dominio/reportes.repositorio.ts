import { EstadoTicket, PrioridadTicket } from '@prisma/client';

/** Rango de fechas sobre el que se calculan las metricas. */
export interface RangoFechas {
  desde: Date;
  hasta: Date;
}

/** Indicadores principales del tablero. */
export interface ResumenTablero {
  totalTickets: number;
  activos: number;
  sinAsignar: number;
  resueltosEnRango: number;
  /** Tickets que vencieron su plazo de resolucion. */
  slaIncumplidos: number;
  /** Tickets que vencieron su plazo de primera respuesta. */
  respuestasIncumplidas: number;
  /** Porcentaje de cumplimiento de SLA sobre el total del rango (0-100). */
  cumplimientoSla: number;
  /** Promedio en horas desde la creacion hasta la resolucion. */
  horasPromedioResolucion: number | null;
  /** Promedio en horas hasta la primera respuesta. */
  horasPromedioPrimeraRespuesta: number | null;
}

export interface ConteoPorEstado {
  estado: EstadoTicket;
  cantidad: number;
}

export interface ConteoPorPrioridad {
  prioridad: PrioridadTicket;
  cantidad: number;
}

export interface RendimientoAgente {
  agenteId: string;
  nombreCompleto: string;
  asignados: number;
  resueltos: number;
  slaIncumplidos: number;
  horasPromedioResolucion: number | null;
}

/** Distribucion por categoria del catalogo. */
export interface ConteoPorCategoria {
  categoriaId: string | null;
  nombre: string;
  cantidad: number;
}

export interface TicketsPorCliente {
  clienteId: string;
  razonSocial: string;
  /** Ciudad y sucursal resueltas desde el catalogo. */
  ciudad: string | null;
  sucursal: string | null;
  total: number;
  activos: number;
}

export interface PuntoSerieTiempo {
  fecha: string;
  creados: number;
  resueltos: number;
}

/**
 * Contrato de consultas analiticas (puerto).
 *
 * Se separa del repositorio de tickets a proposito: leer para operar y leer
 * para medir son responsabilidades distintas, con consultas y necesidades de
 * rendimiento distintas (SRP + ISP).
 */
export interface ReportesRepositorio {
  obtenerResumen(rango: RangoFechas, agenteId?: string): Promise<ResumenTablero>;
  contarPorEstado(rango: RangoFechas, agenteId?: string): Promise<ConteoPorEstado[]>;
  contarPorPrioridad(rango: RangoFechas, agenteId?: string): Promise<ConteoPorPrioridad[]>;
  contarPorCategoria(rango: RangoFechas, agenteId?: string): Promise<ConteoPorCategoria[]>;
  obtenerRendimientoAgentes(rango: RangoFechas): Promise<RendimientoAgente[]>;
  obtenerTopClientes(rango: RangoFechas, limite: number): Promise<TicketsPorCliente[]>;
  obtenerSerieDiaria(rango: RangoFechas, agenteId?: string): Promise<PuntoSerieTiempo[]>;
}

export const REPORTES_REPOSITORIO = Symbol('ReportesRepositorio');
