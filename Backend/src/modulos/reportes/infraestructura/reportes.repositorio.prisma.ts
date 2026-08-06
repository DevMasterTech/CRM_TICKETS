import { Injectable } from '@nestjs/common';
import { EstadoTicket, Prisma, PrioridadTicket } from '@prisma/client';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import { MaquinaEstadosTicket } from '../../tickets/dominio/maquina-estados-ticket';
import {
  ConteoPorCategoria,
  ConteoPorEstado,
  ConteoPorPrioridad,
  PuntoSerieTiempo,
  RangoFechas,
  RendimientoAgente,
  ReportesRepositorio,
  ResumenTablero,
  TicketsPorCliente,
} from '../dominio/reportes.repositorio';

/**
 * Consultas analiticas sobre PostgreSQL.
 *
 * Todas las agregaciones se resuelven en la base, nunca trayendo filas a memoria
 * para contarlas en JavaScript: con decenas de miles de tickets la diferencia es
 * entre milisegundos y agotar la memoria del proceso.
 *
 * El incumplimiento de SLA se lee de `vista_sla_ticket`. Al no estar almacenado,
 * la vista es la unica definicion de esa aritmetica y la API y los reportes no
 * pueden discrepar.
 */
@Injectable()
export class ReportesRepositorioPrisma implements ReportesRepositorio {
  constructor(private readonly prisma: PrismaServicio) {}

  async obtenerResumen(rango: RangoFechas, agenteId?: string): Promise<ResumenTablero> {
    const enRango: Prisma.TicketWhereInput = {
      creadoEn: { gte: rango.desde, lte: rango.hasta },
      ...(agenteId && { agenteAsignadoId: agenteId }),
    };

    const [totalTickets, activos, sinAsignar, resueltosEnRango, metricas] =
      await this.prisma.$transaction([
        this.prisma.ticket.count({ where: enRango }),

        this.prisma.ticket.count({
          where: {
            ...enRango,
            estado: { in: [...MaquinaEstadosTicket.ESTADOS_ACTIVOS] },
          },
        }),

        this.prisma.ticket.count({
          where: {
            ...enRango,
            agenteAsignadoId: null,
            estado: { in: [...MaquinaEstadosTicket.ESTADOS_ACTIVOS] },
          },
        }),

        this.prisma.ticket.count({
          where: { ...enRango, resueltoEn: { not: null } },
        }),

        // El SLA y los promedios se obtienen de la vista en una sola pasada.
        this.prisma.$queryRaw<
          {
            sla_incumplidos: bigint;
            respuestas_incumplidas: bigint;
            horas_resolucion: number | null;
            horas_respuesta: number | null;
          }[]
        >`
        SELECT
          COUNT(*) FILTER (WHERE v."sla_incumplido")        AS sla_incumplidos,
          COUNT(*) FILTER (WHERE v."respuesta_incumplida")  AS respuestas_incumplidas,
          AVG(v."minutos_resolucion_real") / 60.0           AS horas_resolucion,
          AVG(v."minutos_primera_respuesta") / 60.0         AS horas_respuesta
        FROM "vista_sla_ticket" v
        INNER JOIN "tickets" t ON t."id" = v."ticket_id"
        WHERE t."creado_en" >= ${rango.desde} AND t."creado_en" <= ${rango.hasta}
          AND (${agenteId ?? null}::uuid IS NULL OR t."agente_asignado_id" = ${agenteId ?? null}::uuid)
      `,
      ]);

    const fila = metricas[0];
    const slaIncumplidos = Number(fila?.sla_incumplidos ?? 0);

    return {
      totalTickets,
      activos,
      sinAsignar,
      resueltosEnRango,
      slaIncumplidos,
      respuestasIncumplidas: Number(fila?.respuestas_incumplidas ?? 0),
      // Se mide sobre el total del rango: un ticket activo que ya vencio su
      // plazo tambien es un incumplimiento, no solo los ya resueltos.
      cumplimientoSla:
        totalTickets > 0
          ? Math.round(((totalTickets - slaIncumplidos) / totalTickets) * 10_000) / 100
          : 100,
      horasPromedioResolucion: this.redondear(fila?.horas_resolucion),
      horasPromedioPrimeraRespuesta: this.redondear(fila?.horas_respuesta),
    };
  }

  async contarPorEstado(
    rango: RangoFechas,
    agenteId?: string,
  ): Promise<ConteoPorEstado[]> {
    const agrupado = await this.prisma.ticket.groupBy({
      by: ['estado'],
      where: {
        creadoEn: { gte: rango.desde, lte: rango.hasta },
        ...(agenteId && { agenteAsignadoId: agenteId }),
      },
      _count: { _all: true },
    });

    const mapa = new Map(agrupado.map((fila) => [fila.estado, fila._count._all]));

    // Se completan los estados sin tickets: una grafica con categorias ausentes
    // cambia de forma entre consultas y confunde al usuario.
    return Object.values(EstadoTicket).map((estado) => ({
      estado,
      cantidad: mapa.get(estado) ?? 0,
    }));
  }

  async contarPorPrioridad(
    rango: RangoFechas,
    agenteId?: string,
  ): Promise<ConteoPorPrioridad[]> {
    const agrupado = await this.prisma.ticket.groupBy({
      by: ['prioridad'],
      where: {
        creadoEn: { gte: rango.desde, lte: rango.hasta },
        ...(agenteId && { agenteAsignadoId: agenteId }),
      },
      _count: { _all: true },
    });

    const mapa = new Map(agrupado.map((fila) => [fila.prioridad, fila._count._all]));

    return Object.values(PrioridadTicket).map((prioridad) => ({
      prioridad,
      cantidad: mapa.get(prioridad) ?? 0,
    }));
  }

  /**
   * Tickets por categoria. Es un reporte que el modelo anterior no podia dar de
   * forma fiable: con la categoria como texto libre, "Redes" y "redes" contaban
   * como dos categorias distintas.
   */
  async contarPorCategoria(
    rango: RangoFechas,
    agenteId?: string,
  ): Promise<ConteoPorCategoria[]> {
    const filas = await this.prisma.$queryRaw<
      { categoria_id: string | null; nombre: string; cantidad: bigint }[]
    >`
      SELECT
        c."id"                          AS categoria_id,
        COALESCE(c."nombre", 'Sin categoría') AS nombre,
        COUNT(t."id")                   AS cantidad
      FROM "tickets" t
      LEFT JOIN "categorias_ticket" c ON c."id" = t."categoria_id"
      WHERE t."creado_en" >= ${rango.desde} AND t."creado_en" <= ${rango.hasta}
        AND (${agenteId ?? null}::uuid IS NULL OR t."agente_asignado_id" = ${agenteId ?? null}::uuid)
      GROUP BY c."id", c."nombre"
      ORDER BY cantidad DESC
    `;

    return filas.map((fila) => ({
      categoriaId: fila.categoria_id,
      nombre: fila.nombre,
      cantidad: Number(fila.cantidad),
    }));
  }

  async obtenerRendimientoAgentes(rango: RangoFechas): Promise<RendimientoAgente[]> {
    // Un solo JOIN agregado en lugar de N+1 consultas por agente.
    const filas = await this.prisma.$queryRaw<
      {
        agente_id: string;
        nombre_completo: string;
        asignados: bigint;
        resueltos: bigint;
        sla_incumplidos: bigint;
        horas_resolucion: number | null;
      }[]
    >`
      SELECT
        u."id"              AS agente_id,
        u."nombre_completo" AS nombre_completo,
        COUNT(t."id")                                        AS asignados,
        COUNT(t."id") FILTER (WHERE t."resuelto_en" IS NOT NULL) AS resueltos,
        COUNT(t."id") FILTER (WHERE v."sla_incumplido")       AS sla_incumplidos,
        AVG(v."minutos_resolucion_real") / 60.0               AS horas_resolucion
      FROM "usuarios" u
      LEFT JOIN "tickets" t
        ON t."agente_asignado_id" = u."id"
       AND t."creado_en" >= ${rango.desde}
       AND t."creado_en" <= ${rango.hasta}
      LEFT JOIN "vista_sla_ticket" v ON v."ticket_id" = t."id"
      WHERE u."activo" = true
      GROUP BY u."id", u."nombre_completo"
      ORDER BY resueltos DESC, asignados DESC
    `;

    return filas.map((fila) => ({
      agenteId: fila.agente_id,
      nombreCompleto: fila.nombre_completo,
      // Postgres devuelve COUNT como bigint: sin la conversion, el JSON falla.
      asignados: Number(fila.asignados),
      resueltos: Number(fila.resueltos),
      slaIncumplidos: Number(fila.sla_incumplidos),
      horasPromedioResolucion: this.redondear(fila.horas_resolucion),
    }));
  }

  async obtenerTopClientes(
    rango: RangoFechas,
    limite: number,
  ): Promise<TicketsPorCliente[]> {
    const estadosActivos = [...MaquinaEstadosTicket.ESTADOS_ACTIVOS];

    const filas = await this.prisma.$queryRaw<
      {
        cliente_id: string;
        razon_social: string;
        ciudad: string | null;
        sucursal: string | null;
        total: bigint;
        activos: bigint;
      }[]
    >`
      SELECT
        c."id"           AS cliente_id,
        c."razon_social" AS razon_social,
        ci."nombre"      AS ciudad,
        su."nombre"      AS sucursal,
        COUNT(t."id")    AS total,
        COUNT(t."id") FILTER (WHERE t."estado" = ANY(${estadosActivos}::"EstadoTicket"[])) AS activos
      FROM "clientes" c
      INNER JOIN "tickets" t ON t."cliente_id" = c."id"
      -- Ciudad y sucursal se componen navegando el catalogo, no leyendo columnas
      -- redundantes en la tabla de clientes.
      LEFT JOIN "ciudades" ci ON ci."id" = c."ciudad_id"
      LEFT JOIN "sucursales" su ON su."id" = c."sucursal_id"
      WHERE t."creado_en" >= ${rango.desde} AND t."creado_en" <= ${rango.hasta}
      GROUP BY c."id", c."razon_social", ci."nombre", su."nombre"
      ORDER BY total DESC
      LIMIT ${limite}
    `;

    return filas.map((fila) => ({
      clienteId: fila.cliente_id,
      razonSocial: fila.razon_social,
      ciudad: fila.ciudad,
      sucursal: fila.sucursal,
      total: Number(fila.total),
      activos: Number(fila.activos),
    }));
  }

  async obtenerSerieDiaria(
    rango: RangoFechas,
    agenteId?: string,
  ): Promise<PuntoSerieTiempo[]> {
    // generate_series garantiza que los dias sin actividad aparezcan en cero, de
    // modo que la grafica no invente una linea recta entre dos fechas lejanas.
    const filas = await this.prisma.$queryRaw<
      { fecha: Date; creados: bigint; resueltos: bigint }[]
    >`
      WITH dias AS (
        SELECT generate_series(
          date_trunc('day', ${rango.desde}::timestamptz),
          date_trunc('day', ${rango.hasta}::timestamptz),
          '1 day'::interval
        ) AS dia
      )
      SELECT
        d."dia"::date AS fecha,
        COUNT(tc."id") AS creados,
        COUNT(tr."id") AS resueltos
      FROM dias d
      LEFT JOIN "tickets" tc
        ON date_trunc('day', tc."creado_en") = d."dia"
       AND (${agenteId ?? null}::uuid IS NULL OR tc."agente_asignado_id" = ${agenteId ?? null}::uuid)
      LEFT JOIN "tickets" tr
        ON date_trunc('day', tr."resuelto_en") = d."dia"
       AND (${agenteId ?? null}::uuid IS NULL OR tr."agente_asignado_id" = ${agenteId ?? null}::uuid)
      GROUP BY d."dia"
      ORDER BY d."dia" ASC
    `;

    return filas.map((fila) => ({
      fecha: fila.fecha.toISOString().slice(0, 10),
      creados: Number(fila.creados),
      resueltos: Number(fila.resueltos),
    }));
  }

  /** Redondea a dos decimales, preservando null. */
  private redondear(valor: number | null | undefined): number | null {
    if (valor === null || valor === undefined) return null;
    return Math.round(Number(valor) * 100) / 100;
  }
}
