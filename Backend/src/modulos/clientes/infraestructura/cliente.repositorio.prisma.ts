import { Injectable } from '@nestjs/common';
import { Cliente, EstadoTicket, Prisma } from '@prisma/client';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  ClienteConResumen,
  ClienteRepositorio,
  DatosActualizarCliente,
  DatosCliente,
  FiltrosCliente,
} from '../dominio/cliente.repositorio';

/**
 * Relaciones incluidas al leer un cliente.
 *
 * La sucursal trae su propia ciudad: puede no coincidir con la del cliente (uno
 * de Milagro atendido desde Guayaquil), asi que ambas se muestran.
 */
const RELACIONES = {
  ciudad: true,
  sucursal: { include: { ciudad: true } },
  ejecutivoCuenta: { select: { id: true, nombreCompleto: true } },
  _count: { select: { contactos: true, tickets: true } },
} as const;

@Injectable()
export class ClienteRepositorioPrisma implements ClienteRepositorio {
  private static readonly CAMPOS_ORDENABLES = [
    'razonSocial',
    'creadoEn',
    'actualizadoEn',
  ] as const;

  /** Estados que cuentan como "ticket vivo" al validar la baja del cliente. */
  private static readonly ESTADOS_ABIERTOS: EstadoTicket[] = [
    EstadoTicket.ABIERTO,
    EstadoTicket.EN_PROGRESO,
    EstadoTicket.EN_ESPERA,
  ];

  constructor(private readonly prisma: PrismaServicio) {}

  async crear(datos: DatosCliente): Promise<Cliente> {
    return this.prisma.cliente.create({ data: datos });
  }

  async buscarPorId(id: string): Promise<ClienteConResumen | null> {
    return this.prisma.cliente.findUnique({ where: { id }, include: RELACIONES });
  }

  async listar(filtros: FiltrosCliente): Promise<ResultadoPaginado<ClienteConResumen>> {
    const condiciones: Prisma.ClienteWhereInput = {
      // Por defecto solo se listan los activos: los dados de baja son ruido.
      activo: filtros.activo ?? true,
      ...(filtros.ciudadId && { ciudadId: filtros.ciudadId }),
      ...(filtros.sucursalId && { sucursalId: filtros.sucursalId }),
      ...(filtros.ejecutivoCuentaId && {
        ejecutivoCuentaId: filtros.ejecutivoCuentaId,
      }),
      ...(filtros.busqueda && {
        OR: [
          { razonSocial: { contains: filtros.busqueda, mode: 'insensitive' } },
          { identificacion: { contains: filtros.busqueda, mode: 'insensitive' } },
          { correo: { contains: filtros.busqueda, mode: 'insensitive' } },
          { ciudad: { nombre: { contains: filtros.busqueda, mode: 'insensitive' } } },
          { sucursal: { nombre: { contains: filtros.busqueda, mode: 'insensitive' } } },
        ],
      }),
    };

    // Conteo y pagina en una sola transaccion: el total siempre corresponde al
    // mismo instante que las filas devueltas.
    const [registros, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({
        where: condiciones,
        include: RELACIONES,
        orderBy: this.construirOrden(filtros),
        skip: filtros.saltar,
        take: filtros.limite,
      }),
      this.prisma.cliente.count({ where: condiciones }),
    ]);

    return new ResultadoPaginado(registros, total, filtros.pagina, filtros.limite);
  }

  async actualizar(id: string, datos: DatosActualizarCliente): Promise<Cliente> {
    return this.prisma.cliente.update({ where: { id }, data: datos });
  }

  async eliminar(id: string): Promise<Cliente> {
    return this.prisma.cliente.update({
      where: { id },
      data: { activo: false, eliminadoEn: new Date() },
    });
  }

  async existeIdentificacion(
    identificacion: string,
    excluirId?: string,
  ): Promise<boolean> {
    const encontrado = await this.prisma.cliente.findFirst({
      where: {
        identificacion,
        ...(excluirId && { id: { not: excluirId } }),
      },
      select: { id: true },
    });

    return encontrado !== null;
  }

  async contarTicketsAbiertos(id: string): Promise<number> {
    return this.prisma.ticket.count({
      where: {
        clienteId: id,
        estado: { in: ClienteRepositorioPrisma.ESTADOS_ABIERTOS },
      },
    });
  }

  private construirOrden(
    filtros: FiltrosCliente,
  ): Prisma.ClienteOrderByWithRelationInput {
    const campo = ClienteRepositorioPrisma.CAMPOS_ORDENABLES.includes(
      filtros.ordenarPor as (typeof ClienteRepositorioPrisma.CAMPOS_ORDENABLES)[number],
    )
      ? (filtros.ordenarPor as string)
      : 'razonSocial';

    return { [campo]: filtros.direccion };
  }
}
