import { Injectable } from '@nestjs/common';
import { Contacto, EstadoTicket, Prisma } from '@prisma/client';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  ContactoRepositorio,
  DatosActualizarContacto,
  DatosContacto,
  FiltrosContacto,
} from '../dominio/contacto.repositorio';

@Injectable()
export class ContactoRepositorioPrisma implements ContactoRepositorio {
  private static readonly CAMPOS_ORDENABLES = [
    'nombreCompleto',
    'cargo',
    'creadoEn',
  ] as const;

  private static readonly ESTADOS_ABIERTOS: EstadoTicket[] = [
    EstadoTicket.ABIERTO,
    EstadoTicket.EN_PROGRESO,
    EstadoTicket.EN_ESPERA,
  ];

  constructor(private readonly prisma: PrismaServicio) {}

  async crear(datos: DatosContacto): Promise<Contacto> {
    // Si nace como principal, hay que desmarcar al anterior: ambas escrituras
    // van juntas o ninguna.
    if (datos.esPrincipal) {
      return this.prisma.enTransaccion(async (tx) => {
        await tx.contacto.updateMany({
          where: { clienteId: datos.clienteId, esPrincipal: true },
          data: { esPrincipal: false },
        });

        return tx.contacto.create({ data: datos });
      });
    }

    return this.prisma.contacto.create({ data: datos });
  }

  async buscarPorId(id: string): Promise<Contacto | null> {
    return this.prisma.contacto.findUnique({ where: { id } });
  }

  async listar(filtros: FiltrosContacto): Promise<ResultadoPaginado<Contacto>> {
    const condiciones: Prisma.ContactoWhereInput = {
      activo: filtros.activo ?? true,
      ...(filtros.clienteId && { clienteId: filtros.clienteId }),
      ...(filtros.busqueda && {
        OR: [
          { nombreCompleto: { contains: filtros.busqueda, mode: 'insensitive' } },
          { correo: { contains: filtros.busqueda, mode: 'insensitive' } },
          { cargo: { contains: filtros.busqueda, mode: 'insensitive' } },
        ],
      }),
    };

    const [registros, total] = await this.prisma.$transaction([
      this.prisma.contacto.findMany({
        where: condiciones,
        // El principal siempre primero: es el dato que se busca al abrir la ficha.
        orderBy: [{ esPrincipal: 'desc' }, this.construirOrden(filtros)],
        skip: filtros.saltar,
        take: filtros.limite,
      }),
      this.prisma.contacto.count({ where: condiciones }),
    ]);

    return new ResultadoPaginado(registros, total, filtros.pagina, filtros.limite);
  }

  async actualizar(id: string, datos: DatosActualizarContacto): Promise<Contacto> {
    return this.prisma.contacto.update({ where: { id }, data: datos });
  }

  async eliminar(id: string): Promise<Contacto> {
    return this.prisma.contacto.update({
      where: { id },
      data: { activo: false, eliminadoEn: new Date(), esPrincipal: false },
    });
  }

  async establecerPrincipal(id: string, clienteId: string): Promise<Contacto> {
    return this.prisma.enTransaccion(async (tx) => {
      await tx.contacto.updateMany({
        where: { clienteId, esPrincipal: true, id: { not: id } },
        data: { esPrincipal: false },
      });

      return tx.contacto.update({ where: { id }, data: { esPrincipal: true } });
    });
  }

  async contarTicketsAbiertos(id: string): Promise<number> {
    return this.prisma.ticket.count({
      where: {
        contactoId: id,
        estado: { in: ContactoRepositorioPrisma.ESTADOS_ABIERTOS },
      },
    });
  }

  private construirOrden(
    filtros: FiltrosContacto,
  ): Prisma.ContactoOrderByWithRelationInput {
    const campo = ContactoRepositorioPrisma.CAMPOS_ORDENABLES.includes(
      filtros.ordenarPor as (typeof ContactoRepositorioPrisma.CAMPOS_ORDENABLES)[number],
    )
      ? (filtros.ordenarPor as string)
      : 'nombreCompleto';

    return { [campo]: filtros.direccion };
  }
}
