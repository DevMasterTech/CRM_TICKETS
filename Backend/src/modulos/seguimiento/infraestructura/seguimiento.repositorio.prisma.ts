import { Injectable } from '@nestjs/common';
import { AccionHistorial } from '@prisma/client';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  ComentarioVisible,
  PasoHistorial,
  SeguimientoRepositorio,
  TicketSeguimiento,
} from '../dominio/seguimiento.repositorio';

@Injectable()
export class SeguimientoRepositorioPrisma implements SeguimientoRepositorio {
  /** Acciones del historial que el cliente puede ver. */
  private static readonly ACCIONES_VISIBLES: AccionHistorial[] = [
    AccionHistorial.CREACION,
    AccionHistorial.CAMBIO_ESTADO,
    AccionHistorial.REAPERTURA,
    AccionHistorial.CIERRE,
  ];

  constructor(private readonly prisma: PrismaServicio) {}

  async buscarPorCodigo(codigo: string): Promise<TicketSeguimiento | null> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { codigoSeguimiento: codigo },
      // Se enumeran los campos uno por uno en lugar de traer el registro entero.
      // Asi, si en el futuro se agrega una columna sensible al ticket, no se
      // filtra sola a la respuesta publica.
      select: {
        folio: true,
        codigoSeguimiento: true,
        asunto: true,
        descripcion: true,
        estado: true,
        // La prioridad no se selecciona: no se expone al cliente y traerla
        // "por si acaso" es justo como termina filtrandose sin querer.
        canal: true,
        creadoEn: true,
        primeraRespuestaEn: true,
        resueltoEn: true,
        cerradoEn: true,
        categoria: { select: { nombre: true } },
        cliente: { select: { razonSocial: true } },
        agenteAsignado: { select: { nombreCompleto: true } },
        // Hace falta para derivar la fecha comprometida de solucion.
        politicaSla: { select: { minutosResolucion: true } },
      },
    });

    if (!ticket) return null;

    return {
      folio: ticket.folio,
      codigoSeguimiento: ticket.codigoSeguimiento,
      asunto: ticket.asunto,
      descripcion: ticket.descripcion,
      estado: ticket.estado,
      canal: ticket.canal,
      categoria: ticket.categoria?.nombre ?? null,
      razonSocialCliente: ticket.cliente.razonSocial,
      nombreAgente: ticket.agenteAsignado?.nombreCompleto ?? null,
      creadoEn: ticket.creadoEn,
      primeraRespuestaEn: ticket.primeraRespuestaEn,
      resueltoEn: ticket.resueltoEn,
      cerradoEn: ticket.cerradoEn,
      vencimientoResolucion: new Date(
        ticket.creadoEn.getTime() + ticket.politicaSla.minutosResolucion * 60_000,
      ),
    };
  }

  async listarAvance(codigo: string): Promise<PasoHistorial[]> {
    const registros = await this.prisma.historialTicket.findMany({
      where: {
        ticket: { codigoSeguimiento: codigo },
        // Solo cambios de estado. Las ediciones de datos y las reasignaciones
        // son movimientos internos y no cuentan el avance del ticket.
        accion: { in: SeguimientoRepositorioPrisma.ACCIONES_VISIBLES },
      },
      // Del mas antiguo al mas reciente: se lee como una linea de tiempo.
      orderBy: { creadoEn: 'asc' },
      select: {
        accion: true,
        valorNuevo: true,
        descripcion: true,
        creadoEn: true,
      },
    });

    return registros.map((registro) => ({
      accion: registro.accion,
      estadoNuevo: registro.valorNuevo,
      descripcion: registro.descripcion,
      creadoEn: registro.creadoEn,
    }));
  }

  async listarComentariosVisibles(codigo: string): Promise<ComentarioVisible[]> {
    const comentarios = await this.prisma.comentarioTicket.findMany({
      where: {
        ticket: { codigoSeguimiento: codigo },
        // El filtro va en la consulta, no en memoria: las notas internas no
        // llegan a salir de la base de datos.
        esInterno: false,
      },
      orderBy: { creadoEn: 'asc' },
      select: {
        cuerpo: true,
        creadoEn: true,
        autor: { select: { nombreCompleto: true } },
      },
    });

    return comentarios.map((comentario) => ({
      cuerpo: comentario.cuerpo,
      nombreAutor: comentario.autor.nombreCompleto,
      creadoEn: comentario.creadoEn,
    }));
  }
}
