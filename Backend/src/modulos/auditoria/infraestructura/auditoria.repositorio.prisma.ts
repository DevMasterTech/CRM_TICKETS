import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  AuditoriaRepositorio,
  DatosAuditoria,
  FiltrosAuditoria,
  RegistroConUsuario,
} from '../dominio/auditoria.repositorio';

@Injectable()
export class AuditoriaRepositorioPrisma implements AuditoriaRepositorio {
  private readonly registroLog = new Logger(AuditoriaRepositorioPrisma.name);

  constructor(private readonly prisma: PrismaServicio) {}

  async registrar(datos: DatosAuditoria): Promise<void> {
    try {
      await this.prisma.registroAuditoria.create({
        data: {
          metodo: datos.metodo,
          ruta: datos.ruta.slice(0, 300),
          entidad: datos.entidad.slice(0, 60),
          entidadId: datos.entidadId?.slice(0, 60) ?? null,
          codigoEstado: datos.codigoEstado,
          usuarioId: datos.usuarioId ?? null,
          correoUsuario: datos.correoUsuario ?? null,
          rolUsuario: datos.rolUsuario ?? null,
          direccionIp: datos.direccionIp?.slice(0, 45) ?? null,
          cargaUtil: (datos.cargaUtil ?? null) as Prisma.InputJsonValue,
        },
      });
    } catch (fallo) {
      // Un fallo al auditar no debe romper la operacion ya completada: se deja
      // constancia en el log del servidor y se continua.
      this.registroLog.error(
        `No se pudo guardar el registro de auditoria: ${
          fallo instanceof Error ? fallo.message : String(fallo)
        }`,
      );
    }
  }

  async listar(
    filtros: FiltrosAuditoria,
  ): Promise<ResultadoPaginado<RegistroConUsuario>> {
    const condiciones: Prisma.RegistroAuditoriaWhereInput = {
      ...(filtros.usuarioId && { usuarioId: filtros.usuarioId }),
      ...(filtros.entidad && { entidad: filtros.entidad }),
      ...(filtros.entidadId && { entidadId: filtros.entidadId }),
      ...(filtros.metodo && { metodo: filtros.metodo.toUpperCase() }),
      ...(filtros.soloFallidas && { codigoEstado: { gte: 400 } }),
      ...((filtros.desde || filtros.hasta) && {
        creadoEn: {
          ...(filtros.desde && { gte: filtros.desde }),
          ...(filtros.hasta && { lte: filtros.hasta }),
        },
      }),
    };

    const [registros, total] = await this.prisma.$transaction([
      this.prisma.registroAuditoria.findMany({
        where: condiciones,
        include: {
          usuario: { select: { id: true, nombreCompleto: true, correo: true } },
        },
        orderBy: { creadoEn: 'desc' },
        skip: filtros.saltar,
        take: filtros.limite,
      }),
      this.prisma.registroAuditoria.count({ where: condiciones }),
    ]);

    return new ResultadoPaginado(registros, total, filtros.pagina, filtros.limite);
  }

  async resumen(desde: Date, hasta: Date) {
    const enRango: Prisma.RegistroAuditoriaWhereInput = {
      creadoEn: { gte: desde, lte: hasta },
    };

    // Las agregaciones se resuelven en la base; traer los registros para
    // contarlos en memoria no escalaria con una bitacora de auditoria.
    //
    // Se usa Promise.all y no $transaction: son cuatro lecturas independientes
    // de un resumen informativo, no hace falta que compartan instantanea, y
    // dentro de $transaction los tipos de groupBy pierden precision.
    const [porEntidad, porUsuario, fallidas, total] = await Promise.all([
      this.prisma.registroAuditoria.groupBy({
        by: ['entidad'],
        where: enRango,
        _count: { _all: true },
        orderBy: { _count: { entidad: 'desc' } },
      }),

      this.prisma.registroAuditoria.groupBy({
        by: ['usuarioId', 'correoUsuario'],
        where: enRango,
        _count: { _all: true },
        orderBy: { _count: { usuarioId: 'desc' } },
        take: 10,
      }),

      this.prisma.registroAuditoria.count({
        where: { ...enRango, codigoEstado: { gte: 400 } },
      }),

      this.prisma.registroAuditoria.count({ where: enRango }),
    ]);

    return {
      porEntidad: porEntidad.map((fila) => ({
        entidad: fila.entidad,
        operaciones: fila._count._all,
      })),
      porUsuario: porUsuario.map((fila) => ({
        usuarioId: fila.usuarioId,
        nombre: fila.correoUsuario ?? 'Sistema',
        operaciones: fila._count._all,
      })),
      fallidas,
      total,
    };
  }
}
