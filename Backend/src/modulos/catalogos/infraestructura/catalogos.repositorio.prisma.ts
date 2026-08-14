import { Injectable } from '@nestjs/common';
import { CategoriaTicket, Ciudad, PoliticaSla, PrioridadTicket } from '@prisma/client';
import { PrismaServicio } from '../../../comun/prisma/prisma.servicio';
import {
  CatalogosRepositorio,
  CiudadConSucursales,
  DatosCategoria,
  DatosCiudad,
  DatosSucursal,
  SucursalConCiudad,
} from '../dominio/catalogos.repositorio';

@Injectable()
export class CatalogosRepositorioPrisma implements CatalogosRepositorio {
  constructor(private readonly prisma: PrismaServicio) {}

  // -------------------------------------------------------------------------
  // Ciudades
  // -------------------------------------------------------------------------

  async listarCiudades(): Promise<CiudadConSucursales[]> {
    return this.prisma.ciudad.findMany({
      include: { _count: { select: { sucursales: true } } },
      orderBy: { nombre: 'asc' },
    });
  }

  async buscarCiudadPorId(id: string): Promise<Ciudad | null> {
    return this.prisma.ciudad.findUnique({ where: { id } });
  }

  async crearCiudad(datos: DatosCiudad): Promise<Ciudad> {
    return this.prisma.ciudad.create({ data: datos });
  }

  async existeCiudad(nombre: string): Promise<boolean> {
    // Sin distinguir mayusculas: "Guayaquil" y "guayaquil" son la misma ciudad y
    // admitir las dos fragmentaria los reportes.
    const encontrada = await this.prisma.ciudad.findFirst({
      where: { nombre: { equals: nombre.trim(), mode: 'insensitive' } },
      select: { id: true },
    });

    return encontrada !== null;
  }

  // -------------------------------------------------------------------------
  // Sucursales
  // -------------------------------------------------------------------------

  async listarSucursales(ciudadId?: string): Promise<SucursalConCiudad[]> {
    return this.prisma.sucursal.findMany({
      where: { activa: true, ...(ciudadId && { ciudadId }) },
      include: { ciudad: true },
      // Se ordena por ciudad y luego por sucursal: agrupa el selector del
      // frontend, que es donde mas se consulta.
      orderBy: [{ ciudad: { nombre: 'asc' } }, { nombre: 'asc' }],
    });
  }

  async buscarSucursalPorId(id: string): Promise<SucursalConCiudad | null> {
    return this.prisma.sucursal.findUnique({
      where: { id },
      include: { ciudad: true },
    });
  }

  async crearSucursal(datos: DatosSucursal): Promise<SucursalConCiudad> {
    return this.prisma.sucursal.create({ data: datos, include: { ciudad: true } });
  }

  async existeSucursal(nombre: string): Promise<boolean> {
    const encontrada = await this.prisma.sucursal.findFirst({
      where: { nombre: { equals: nombre.trim(), mode: 'insensitive' } },
      select: { id: true },
    });

    return encontrada !== null;
  }

  async actualizarSucursal(
    id: string,
    datos: Partial<DatosSucursal> & { activa?: boolean },
  ): Promise<SucursalConCiudad> {
    return this.prisma.sucursal.update({
      where: { id },
      data: datos,
      include: { ciudad: true },
    });
  }

  async contarClientesDeSucursal(id: string): Promise<number> {
    return this.prisma.cliente.count({ where: { sucursalId: id } });
  }

  // -------------------------------------------------------------------------
  // Categorias
  // -------------------------------------------------------------------------

  async listarCategorias(soloActivas: boolean): Promise<CategoriaTicket[]> {
    return this.prisma.categoriaTicket.findMany({
      where: soloActivas ? { activa: true } : undefined,
      orderBy: { nombre: 'asc' },
    });
  }

  async buscarCategoriaPorId(id: string): Promise<CategoriaTicket | null> {
    return this.prisma.categoriaTicket.findUnique({ where: { id } });
  }

  async crearCategoria(datos: DatosCategoria): Promise<CategoriaTicket> {
    return this.prisma.categoriaTicket.create({ data: datos });
  }

  async existeCategoria(nombre: string): Promise<boolean> {
    const encontrada = await this.prisma.categoriaTicket.findFirst({
      where: { nombre: { equals: nombre.trim(), mode: 'insensitive' } },
      select: { id: true },
    });

    return encontrada !== null;
  }

  async actualizarCategoria(
    id: string,
    datos: Partial<DatosCategoria> & { activa?: boolean },
  ): Promise<CategoriaTicket> {
    return this.prisma.categoriaTicket.update({ where: { id }, data: datos });
  }

  /**
   * Tickets de la categoria que no tienen ni un item de factura vinculado.
   *
   * Se consulta antes de activar `exigeFactura`: si ya hay tickets abiertos sin
   * respaldo, encenderla los deja incumpliendo una regla que nunca se les
   * exigio. Es mejor avisar que dejar el historico en un estado imposible de
   * alcanzar por la via normal.
   */
  async contarTicketsSinFactura(categoriaId: string): Promise<number> {
    return this.prisma.ticket.count({
      where: { categoriaId, itemsFactura: { none: {} } },
    });
  }

  // -------------------------------------------------------------------------
  // Politicas de SLA
  // -------------------------------------------------------------------------

  async buscarPoliticaVigente(prioridad: PrioridadTicket): Promise<PoliticaSla | null> {
    // `vigenteHasta: null` identifica la version actual. Un indice unico parcial
    // garantiza que solo haya una por prioridad.
    return this.prisma.politicaSla.findFirst({
      where: { prioridad, vigenteHasta: null },
    });
  }

  async listarPoliticasVigentes(): Promise<PoliticaSla[]> {
    return this.prisma.politicaSla.findMany({
      where: { vigenteHasta: null },
      orderBy: { minutosResolucion: 'asc' },
    });
  }
}
