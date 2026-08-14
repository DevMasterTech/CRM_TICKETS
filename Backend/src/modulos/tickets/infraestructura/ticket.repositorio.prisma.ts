import { Injectable, Logger } from '@nestjs/common';
import {
  AccionHistorial,
  ComentarioTicket,
  HistorialTicket,
  ItemFacturaTicket,
  Prisma,
  Ticket,
} from '@prisma/client';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import { CodigoSeguimiento } from '../dominio/codigo-seguimiento';
import {
  DatosActualizarTicket,
  DatosCrearTicket,
  DatosHistorial,
  DatosItemFactura,
  FiltrosTicket,
  INTENTOS_CODIGO,
  TicketConRelaciones,
  TicketRepositorio,
} from '../dominio/ticket.repositorio';

/** Relaciones que acompanan a un ticket en las consultas de lectura. */
const RELACIONES = {
  cliente: { select: { id: true, razonSocial: true } },
  contacto: { select: { id: true, nombreCompleto: true, correo: true } },
  categoria: { select: { id: true, nombre: true } },
  // Imprescindible: los plazos de SLA se derivan de ella.
  politicaSla: true,
  agenteAsignado: { select: { id: true, nombreCompleto: true } },
  creadoPor: { select: { id: true, nombreCompleto: true } },
  _count: { select: { comentarios: true, itemsFactura: true } },
} as const;

@Injectable()
export class TicketRepositorioPrisma implements TicketRepositorio {
  private static readonly CAMPOS_ORDENABLES = [
    'folio',
    'asunto',
    'estado',
    'prioridad',
    'creadoEn',
    'actualizadoEn',
  ] as const;

  private readonly registro = new Logger(TicketRepositorioPrisma.name);

  constructor(private readonly prisma: PrismaServicio) {}

  async crear(datos: DatosCrearTicket): Promise<Ticket> {
    // El codigo de seguimiento se genera aqui y no en la base para que el
    // alfabeto y la longitud vivan en un solo sitio: CodigoSeguimiento.
    for (let intento = 1; intento <= INTENTOS_CODIGO; intento++) {
      try {
        return await this.crearConCodigo(datos, CodigoSeguimiento.generar());
      } catch (fallo) {
        const esCodigoRepetido =
          fallo instanceof Prisma.PrismaClientKnownRequestError &&
          fallo.code === 'P2002' &&
          String(fallo.meta?.target ?? '').includes('codigo_seguimiento');

        // Solo se reintenta si choco el codigo. Cualquier otro fallo (cliente
        // inexistente, por ejemplo) se propaga tal cual: reintentarlo daria el
        // mismo error cinco veces y ocultaria la causa real.
        if (!esCodigoRepetido || intento === INTENTOS_CODIGO) throw fallo;

        this.registro.warn(
          `El código de seguimiento generado ya existia; reintento ${intento} de ${INTENTOS_CODIGO}.`,
        );
      }
    }

    // Inalcanzable: el bucle devuelve o lanza. Esta aqui para el compilador.
    throw new Error('No se pudo asignar un código de seguimiento al ticket.');
  }

  /**
   * Crea el ticket, sus items de factura y su entrada CREACION en el historial,
   * atomicamente.
   */
  private async crearConCodigo(
    datos: DatosCrearTicket,
    codigoSeguimiento: string,
  ): Promise<Ticket> {
    // `factura` no es una columna del ticket: se extrae para no pasarsela a
    // Prisma en el create, que rechazaria el campo desconocido.
    const { factura, ...columnas } = datos;

    // El ticket, sus items y su primera entrada de historial forman una sola
    // unidad. Los items van aqui y no en una llamada posterior porque hay
    // categorias que los EXIGEN: un ticket sin ellos no debe existir ni un
    // instante, ni quedarse asi si la segunda llamada falla.
    return this.prisma.enTransaccion(async (tx) => {
      const ticket = await tx.ticket.create({ data: { ...columnas, codigoSeguimiento } });

      if (factura) {
        await tx.itemFacturaTicket.createMany({
          data: factura.items.map((item) => ({
            ticketId: ticket.id,
            numeroFactura: factura.numeroFactura,
            numeroFacturaNormalizado: factura.numeroFacturaNormalizado,
            fechaFactura: factura.fechaFactura,
            codigoProducto: item.codigoProducto,
            descripcionProducto: item.descripcionProducto,
            cantidad: item.cantidad,
            precioUnitario: item.precioUnitario,
            cantidadAfectada: item.cantidadAfectada,
            detalleProblema: item.detalleProblema ?? null,
          })),
        });
      }

      await tx.historialTicket.create({
        data: {
          ticketId: ticket.id,
          accion: AccionHistorial.CREACION,
          usuarioId: datos.creadoPorId,
          descripcion:
            `Ticket creado con prioridad ${datos.prioridad} por canal ${datos.canal}.` +
            // La factura se deja por escrito en el alta: es el respaldo del
            // trabajo y quien audita no deberia tener que cruzar dos tablas.
            (factura
              ? ` Sobre la factura ${factura.numeroFactura}, ${factura.items.length} ` +
                `artículo(s) a intervenir.`
              : ''),
        },
      });

      return ticket;
    });
  }

  async buscarPorId(id: string): Promise<TicketConRelaciones | null> {
    return this.prisma.ticket.findUnique({ where: { id }, include: RELACIONES });
  }

  async buscarPorFolio(folio: number): Promise<TicketConRelaciones | null> {
    return this.prisma.ticket.findUnique({ where: { folio }, include: RELACIONES });
  }

  async listar(filtros: FiltrosTicket): Promise<ResultadoPaginado<TicketConRelaciones>> {
    const condiciones = await this.construirCondiciones(filtros);

    const [registros, total] = await this.prisma.$transaction([
      this.prisma.ticket.findMany({
        where: condiciones,
        include: RELACIONES,
        orderBy: this.construirOrden(filtros),
        skip: filtros.saltar,
        take: filtros.limite,
      }),
      this.prisma.ticket.count({ where: condiciones }),
    ]);

    return new ResultadoPaginado(registros, total, filtros.pagina, filtros.limite);
  }

  async actualizar(
    id: string,
    datos: DatosActualizarTicket,
    historial: DatosHistorial[],
  ): Promise<Ticket> {
    // Misma garantia que en crear: cambio y auditoria viajan juntos. Sin esto,
    // el historial podria quedar cojo y la trazabilidad dejaria de servir.
    return this.prisma.enTransaccion(async (tx) => {
      const ticket = await tx.ticket.update({ where: { id }, data: datos });

      if (historial.length > 0) {
        await tx.historialTicket.createMany({ data: historial });
      }

      return ticket;
    });
  }

  async agregarComentario(datos: {
    ticketId: string;
    autorId: string;
    cuerpo: string;
    esInterno: boolean;
    marcarPrimeraRespuesta: boolean;
  }): Promise<ComentarioTicket> {
    return this.prisma.enTransaccion(async (tx) => {
      const comentario = await tx.comentarioTicket.create({
        data: {
          ticketId: datos.ticketId,
          autorId: datos.autorId,
          cuerpo: datos.cuerpo,
          esInterno: datos.esInterno,
        },
      });

      // Sellar la primera respuesta en la misma transaccion evita que dos
      // comentarios simultaneos dejen la metrica con la marca del segundo. La
      // condicion `primeraRespuestaEn: null` hace la operacion idempotente.
      if (datos.marcarPrimeraRespuesta) {
        await tx.ticket.updateMany({
          where: { id: datos.ticketId, primeraRespuestaEn: null },
          data: { primeraRespuestaEn: comentario.creadoEn },
        });
      }

      await tx.historialTicket.create({
        data: {
          ticketId: datos.ticketId,
          accion: AccionHistorial.COMENTARIO,
          usuarioId: datos.autorId,
          descripcion: datos.esInterno
            ? 'Se agrego una nota interna.'
            : 'Se agrego un comentario visible para el cliente.',
        },
      });

      return comentario;
    });
  }

  async listarComentarios(
    ticketId: string,
    incluirInternos: boolean,
  ): Promise<ComentarioTicket[]> {
    return this.prisma.comentarioTicket.findMany({
      where: {
        ticketId,
        // El filtro se aplica en SQL, no en memoria: las notas internas nunca
        // salen de la base si el solicitante no puede verlas.
        ...(incluirInternos ? {} : { esInterno: false }),
      },
      orderBy: { creadoEn: 'asc' },
      include: { autor: { select: { id: true, nombreCompleto: true, rol: true } } },
    });
  }

  async listarHistorial(ticketId: string): Promise<HistorialTicket[]> {
    return this.prisma.historialTicket.findMany({
      where: { ticketId },
      orderBy: { creadoEn: 'desc' },
      include: { usuario: { select: { id: true, nombreCompleto: true } } },
    });
  }

  // -------------------------------------------------------------------------
  // Items de factura reportados
  // -------------------------------------------------------------------------

  async reemplazarItemsFactura(datos: {
    ticketId: string;
    usuarioId: string;
    numeroFactura: string;
    numeroFacturaNormalizado: string;
    fechaFactura: Date;
    items: DatosItemFactura[];
  }): Promise<ItemFacturaTicket[]> {
    // Todo en una transaccion: borrar los items anteriores y no llegar a
    // insertar los nuevos dejaria el ticket sin la informacion que ya tenia.
    return this.prisma.$transaction(async (tx) => {
      // Se reemplaza SOLO lo de esta factura. Un ticket puede reclamar items de
      // dos facturas distintas y guardar una no debe borrar la otra.
      await tx.itemFacturaTicket.deleteMany({
        where: {
          ticketId: datos.ticketId,
          numeroFacturaNormalizado: datos.numeroFacturaNormalizado,
        },
      });

      const creados = await tx.itemFacturaTicket.createManyAndReturn({
        data: datos.items.map((item) => ({
          ticketId: datos.ticketId,
          numeroFactura: datos.numeroFactura,
          numeroFacturaNormalizado: datos.numeroFacturaNormalizado,
          fechaFactura: datos.fechaFactura,
          codigoProducto: item.codigoProducto,
          descripcionProducto: item.descripcionProducto,
          cantidad: item.cantidad,
          precioUnitario: item.precioUnitario,
          cantidadAfectada: item.cantidadAfectada,
          detalleProblema: item.detalleProblema ?? null,
        })),
      });

      // Queda en el historial: es un cambio en el contenido del ticket y debe
      // poder auditarse igual que un cambio de estado.
      await tx.historialTicket.create({
        data: {
          ticketId: datos.ticketId,
          accion: AccionHistorial.ACTUALIZACION_DATOS,
          usuarioId: datos.usuarioId,
          campo: 'itemsFactura',
          valorNuevo: `${creados.length} item(s)`,
          descripcion:
            `Se vincularon ${creados.length} item(s) de la factura ` +
            `${datos.numeroFactura}.`,
        },
      });

      return creados;
    });
  }

  async listarItemsFactura(ticketId: string): Promise<ItemFacturaTicket[]> {
    return this.prisma.itemFacturaTicket.findMany({
      where: { ticketId },
      orderBy: [{ numeroFactura: 'asc' }, { codigoProducto: 'asc' }],
    });
  }

  // -------------------------------------------------------------------------
  // Construccion de la consulta
  // -------------------------------------------------------------------------

  private async construirCondiciones(
    filtros: FiltrosTicket,
  ): Promise<Prisma.TicketWhereInput> {
    return {
      ...(filtros.estado?.length && { estado: { in: filtros.estado } }),
      ...(filtros.prioridad?.length && { prioridad: { in: filtros.prioridad } }),
      ...(filtros.clienteId && { clienteId: filtros.clienteId }),
      ...(filtros.categoriaId && { categoriaId: filtros.categoriaId }),

      // `sinAsignar` tiene precedencia: pedir ambos filtros a la vez es
      // contradictorio y se resuelve a favor del mas restrictivo.
      ...(filtros.sinAsignar
        ? { agenteAsignadoId: null }
        : filtros.agenteAsignadoId
          ? { agenteAsignadoId: filtros.agenteAsignadoId }
          : {}),

      ...((filtros.desde || filtros.hasta) && {
        creadoEn: {
          ...(filtros.desde && { gte: filtros.desde }),
          ...(filtros.hasta && { lte: filtros.hasta }),
        },
      }),

      ...(filtros.busqueda && {
        OR: [
          { asunto: { contains: filtros.busqueda, mode: 'insensitive' } },
          { descripcion: { contains: filtros.busqueda, mode: 'insensitive' } },
          {
            cliente: {
              razonSocial: { contains: filtros.busqueda, mode: 'insensitive' },
            },
          },
          // Permite pegar el folio tal cual en el buscador.
          ...(Number.isInteger(Number(filtros.busqueda))
            ? [{ folio: Number(filtros.busqueda) }]
            : []),
        ],
      }),

      // El incumplimiento de SLA es un atributo derivado, no una columna: se
      // resuelve consultando la vista y restringiendo por los identificadores
      // que devuelve. Cuesta una consulta extra, pero es el precio de no
      // duplicar en la tabla un dato que se puede calcular.
      ...(filtros.slaIncumplido !== undefined && {
        id: { in: await this.identificadoresPorSla(filtros.slaIncumplido) },
      }),
    };
  }

  /**
   * Identificadores de tickets segun su incumplimiento de SLA, leidos de
   * `vista_sla_ticket`. La vista es la unica definicion de esa aritmetica en SQL.
   */
  private async identificadoresPorSla(incumplido: boolean): Promise<string[]> {
    const filas = await this.prisma.$queryRaw<{ ticket_id: string }[]>`
      SELECT "ticket_id"
      FROM "vista_sla_ticket"
      WHERE "sla_incumplido" = ${incumplido}
    `;

    return filas.map((fila) => fila.ticket_id);
  }

  private construirOrden(
    filtros: FiltrosTicket,
  ): Prisma.TicketOrderByWithRelationInput {
    const campo = TicketRepositorioPrisma.CAMPOS_ORDENABLES.includes(
      filtros.ordenarPor as (typeof TicketRepositorioPrisma.CAMPOS_ORDENABLES)[number],
    )
      ? (filtros.ordenarPor as string)
      : 'creadoEn';

    return { [campo]: filtros.direccion };
  }
}
