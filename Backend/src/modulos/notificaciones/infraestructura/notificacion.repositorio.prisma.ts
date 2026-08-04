import { Injectable } from '@nestjs/common';
import { Notificacion, Prisma, Rol, TipoNotificacion, Usuario } from '@prisma/client';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  DatosNotificacion,
  FiltrosNotificacion,
  NotificacionRepositorio,
  TicketParaAlerta,
} from '../dominio/notificacion.repositorio';

@Injectable()
export class NotificacionRepositorioPrisma implements NotificacionRepositorio {
  constructor(private readonly prisma: PrismaServicio) {}

  async crear(datos: DatosNotificacion): Promise<Notificacion> {
    return this.prisma.notificacion.create({ data: datos });
  }

  async crearVarias(datos: DatosNotificacion[]): Promise<Notificacion[]> {
    if (datos.length === 0) return [];

    // `createManyAndReturn` inserta en una sola sentencia y devuelve las filas
    // con su id, que hace falta para anotar despues el resultado del correo.
    return this.prisma.notificacion.createManyAndReturn({ data: datos });
  }

  async listarDeUsuario(
    usuarioId: string,
    filtros: FiltrosNotificacion,
  ): Promise<ResultadoPaginado<Notificacion>> {
    const condiciones: Prisma.NotificacionWhereInput = {
      usuarioId,
      ...(filtros.soloNoLeidas && { leidaEn: null }),
    };

    const [registros, total] = await this.prisma.$transaction([
      this.prisma.notificacion.findMany({
        where: condiciones,
        orderBy: { creadoEn: 'desc' },
        skip: filtros.saltar,
        take: filtros.limite,
        include: {
          ticket: { select: { id: true, folio: true, estado: true } },
        },
      }),
      this.prisma.notificacion.count({ where: condiciones }),
    ]);

    return new ResultadoPaginado(registros, total, filtros.pagina, filtros.limite);
  }

  async contarNoLeidas(usuarioId: string): Promise<number> {
    return this.prisma.notificacion.count({
      where: { usuarioId, leidaEn: null },
    });
  }

  async marcarLeida(id: string, usuarioId: string): Promise<Notificacion | null> {
    // El usuarioId va en el WHERE, no se comprueba despues: asi nadie puede
    // marcar como leida la notificacion de otra persona.
    const resultado = await this.prisma.notificacion.updateMany({
      where: { id, usuarioId, leidaEn: null },
      data: { leidaEn: new Date() },
    });

    if (resultado.count === 0) {
      // O no existe, o no es suya, o ya estaba leida.
      return this.prisma.notificacion.findFirst({ where: { id, usuarioId } });
    }

    return this.prisma.notificacion.findUnique({ where: { id } });
  }

  async marcarTodasLeidas(usuarioId: string): Promise<number> {
    const resultado = await this.prisma.notificacion.updateMany({
      where: { usuarioId, leidaEn: null },
      data: { leidaEn: new Date() },
    });

    return resultado.count;
  }

  async registrarEnvioCorreo(id: string, error?: string): Promise<void> {
    await this.prisma.notificacion.update({
      where: { id },
      data: error
        ? { correoError: error.slice(0, 500) }
        : { correoEnviadoEn: new Date(), correoError: null },
    });
  }

  async buscarDestinatariosPorRol(roles: Rol[]): Promise<Usuario[]> {
    return this.prisma.usuario.findMany({
      where: { rol: { in: roles }, activo: true },
      orderBy: { nombreCompleto: 'asc' },
    });
  }

  // -------------------------------------------------------------------------
  // Vigilancia de tickets
  // -------------------------------------------------------------------------

  async buscarTicketsEstancadosSinAlertar(
    horasUmbral: number,
    tipo: TipoNotificacion,
  ): Promise<TicketParaAlerta[]> {
    // Consulta en SQL directo por dos razones: se lee el SLA de la vista
    // derivada, y se descartan los ya avisados con NOT EXISTS en lugar de
    // traerlos a memoria.
    const filas = await this.prisma.$queryRaw<
      {
        id: string;
        folio: number;
        asunto: string;
        descripcion: string;
        estado: string;
        prioridad: string;
        creado_en: Date;
        razon_social: string;
        nombre_contacto: string | null;
        nombre_categoria: string | null;
        nombre_agente: string | null;
        vencimiento_resolucion: Date;
        sla_incumplido: boolean;
        horas_abierto: number;
      }[]
    >`
      SELECT
        t."id",
        t."folio",
        t."asunto",
        t."descripcion",
        t."estado"::text     AS estado,
        t."prioridad"::text  AS prioridad,
        t."creado_en",
        c."razon_social",
        ct."nombre_completo" AS nombre_contacto,
        cat."nombre"         AS nombre_categoria,
        ag."nombre_completo" AS nombre_agente,
        v."vencimiento_resolucion",
        v."sla_incumplido",
        EXTRACT(EPOCH FROM (NOW() - t."creado_en")) / 3600.0 AS horas_abierto
      FROM "tickets" t
      INNER JOIN "clientes" c   ON c."id"  = t."cliente_id"
      INNER JOIN "vista_sla_ticket" v ON v."ticket_id" = t."id"
      LEFT  JOIN "contactos" ct ON ct."id" = t."contacto_id"
      LEFT  JOIN "categorias_ticket" cat ON cat."id" = t."categoria_id"
      LEFT  JOIN "usuarios" ag  ON ag."id" = t."agente_asignado_id"
      WHERE
        -- Solo tickets sin cerrar: un resuelto o cancelado ya no estanca nada.
        t."estado" IN ('ABIERTO', 'EN_PROGRESO', 'EN_ESPERA')
        AND t."creado_en" <= NOW() - (${horasUmbral}::int * INTERVAL '1 hour')
        -- Idempotencia: se excluyen los que ya generaron esta alerta.
        AND NOT EXISTS (
          SELECT 1 FROM "alertas_ticket" a
          WHERE a."ticket_id" = t."id" AND a."tipo" = ${tipo}::"TipoNotificacion"
        )
      ORDER BY t."creado_en" ASC
    `;

    return filas.map((fila) => ({
      id: fila.id,
      folio: fila.folio,
      asunto: fila.asunto,
      descripcion: fila.descripcion,
      estado: fila.estado,
      prioridad: fila.prioridad,
      creadoEn: fila.creado_en,
      razonSocialCliente: fila.razon_social,
      nombreContacto: fila.nombre_contacto,
      nombreCategoria: fila.nombre_categoria,
      nombreAgente: fila.nombre_agente,
      vencimientoResolucion: fila.vencimiento_resolucion,
      slaIncumplido: fila.sla_incumplido,
      horasAbierto: Number(fila.horas_abierto),
    }));
  }

  async registrarAlerta(
    ticketId: string,
    tipo: TipoNotificacion,
    horasAlEmitir: number,
  ): Promise<void> {
    // `skipDuplicates` cubre la carrera improbable de dos ejecuciones
    // simultaneas del vigilante: la restriccion unica ya lo impediria, pero asi
    // no se lanza una excepcion por algo inocuo.
    await this.prisma.alertaTicket.createMany({
      data: [{ ticketId, tipo, horasAlEmitir: Math.round(horasAlEmitir) }],
      skipDuplicates: true,
    });
  }
}
