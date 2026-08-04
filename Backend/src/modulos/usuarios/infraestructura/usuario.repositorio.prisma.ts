import { Injectable } from '@nestjs/common';
import { Prisma, Usuario } from '@prisma/client';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  DatosActualizarUsuario,
  DatosCrearUsuario,
  FiltrosUsuario,
  UsuarioRepositorio,
} from '../dominio/usuario.repositorio';

/**
 * Implementacion del repositorio de usuarios sobre PostgreSQL (adaptador).
 *
 * SRP: aqui vive solo el acceso a datos. No valida reglas de negocio ni
 * cifra contrasenas; eso corresponde al servicio.
 */
@Injectable()
export class UsuarioRepositorioPrisma implements UsuarioRepositorio {
  /** Campos habilitados para ordenar. Blinda contra inyeccion en `orderBy`. */
  private static readonly CAMPOS_ORDENABLES = [
    'nombreCompleto',
    'correo',
    'rol',
    'creadoEn',
    'ultimoAcceso',
  ] as const;

  constructor(private readonly prisma: PrismaServicio) {}

  async crear(datos: DatosCrearUsuario): Promise<Usuario> {
    return this.prisma.usuario.create({
      data: {
        nombreCompleto: datos.nombreCompleto,
        // El nombre de usuario se guarda tal cual lo escribieron, para que se
        // muestre como "SGN102" y no "sgn102". La comparacion al entrar es
        // insensible a mayusculas.
        nombreUsuario: datos.nombreUsuario.trim(),
        correo: datos.correo.toLowerCase(),
        claveHash: datos.claveHash,
        rol: datos.rol,
      },
    });
  }

  async buscarPorId(id: string): Promise<Usuario | null> {
    return this.prisma.usuario.findUnique({ where: { id } });
  }

  async buscarPorIdentificador(identificador: string): Promise<Usuario | null> {
    const valor = identificador.trim();

    return this.prisma.usuario.findFirst({
      where: {
        OR: [
          { correo: { equals: valor, mode: 'insensitive' } },
          { nombreUsuario: { equals: valor, mode: 'insensitive' } },
        ],
      },
    });
  }

  async listar(filtros: FiltrosUsuario): Promise<ResultadoPaginado<Usuario>> {
    const condiciones: Prisma.UsuarioWhereInput = {
      ...(filtros.activo !== undefined && { activo: filtros.activo }),
      ...(filtros.rol && { rol: filtros.rol }),
      ...(filtros.busqueda && {
        OR: [
          { nombreCompleto: { contains: filtros.busqueda, mode: 'insensitive' } },
          { correo: { contains: filtros.busqueda, mode: 'insensitive' } },
        ],
      }),
    };

    // Conteo y pagina en una sola transaccion: el total siempre corresponde
    // al mismo instante que las filas devueltas.
    const [registros, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        where: condiciones,
        orderBy: this.construirOrden(filtros),
        skip: filtros.saltar,
        take: filtros.limite,
      }),
      this.prisma.usuario.count({ where: condiciones }),
    ]);

    return new ResultadoPaginado(registros, total, filtros.pagina, filtros.limite);
  }

  async actualizar(id: string, datos: DatosActualizarUsuario): Promise<Usuario> {
    return this.prisma.usuario.update({
      where: { id },
      data: {
        ...datos,
        ...(datos.correo && { correo: datos.correo.toLowerCase() }),
      },
    });
  }

  async desactivar(id: string): Promise<Usuario> {
    return this.prisma.usuario.update({
      where: { id },
      data: { activo: false },
    });
  }

  async registrarAcceso(id: string): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: { ultimoAcceso: new Date() },
    });
  }

  async existeCorreo(correo: string, excluirId?: string): Promise<boolean> {
    const encontrado = await this.prisma.usuario.findFirst({
      where: {
        correo: correo.toLowerCase(),
        ...(excluirId && { id: { not: excluirId } }),
      },
      select: { id: true },
    });

    return encontrado !== null;
  }

  async existeNombreUsuario(
    nombreUsuario: string,
    excluirId?: string,
  ): Promise<boolean> {
    // Insensible a mayusculas: si ya existe "SGN102", no se admite "sgn102",
    // porque ambos servirian para entrar y crearian ambiguedad.
    const encontrado = await this.prisma.usuario.findFirst({
      where: {
        nombreUsuario: { equals: nombreUsuario.trim(), mode: 'insensitive' },
        ...(excluirId && { id: { not: excluirId } }),
      },
      select: { id: true },
    });

    return encontrado !== null;
  }

  /** Traduce los parametros de orden a un `orderBy` seguro de Prisma. */
  private construirOrden(filtros: FiltrosUsuario): Prisma.UsuarioOrderByWithRelationInput {
    const campo = UsuarioRepositorioPrisma.CAMPOS_ORDENABLES.includes(
      filtros.ordenarPor as (typeof UsuarioRepositorioPrisma.CAMPOS_ORDENABLES)[number],
    )
      ? (filtros.ordenarPor as string)
      : 'creadoEn';

    return { [campo]: filtros.direccion };
  }
}
