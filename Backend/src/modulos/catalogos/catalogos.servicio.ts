import { Inject, Injectable } from '@nestjs/common';
import {
  CategoriaTicket,
  Ciudad,
  PoliticaSla,
  PrioridadTicket,
} from '@prisma/client';
import {
  ErrorRecursoDuplicado,
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
} from '../../comun/excepciones/errores-dominio';
import {
  CATALOGOS_REPOSITORIO,
  CatalogosRepositorio,
  CiudadConSucursales,
  SucursalConCiudad,
} from './dominio/catalogos.repositorio';
import { CrearCategoriaDto } from './dto/crear-categoria.dto';
import { CrearCiudadDto } from './dto/crear-ciudad.dto';
import { CrearSucursalDto } from './dto/crear-sucursal.dto';

/**
 * Casos de uso de los catalogos: ciudades, sucursales, categorias y politicas
 * de SLA.
 *
 * Existe como modulo propio porque tickets y clientes dependen de estos datos y
 * no tendria sentido duplicar su validacion en cada uno.
 */
@Injectable()
export class CatalogosServicio {
  constructor(
    @Inject(CATALOGOS_REPOSITORIO)
    private readonly repositorio: CatalogosRepositorio,
  ) {}

  // -------------------------------------------------------------------------
  // Ciudades
  // -------------------------------------------------------------------------

  listarCiudades(): Promise<CiudadConSucursales[]> {
    return this.repositorio.listarCiudades();
  }

  /** Valida que la ciudad exista. La usan clientes al asignar ubicacion. */
  async obtenerCiudadOFallar(id: string): Promise<Ciudad> {
    const ciudad = await this.repositorio.buscarCiudadPorId(id);
    if (!ciudad) {
      throw new ErrorRecursoNoEncontrado('la ciudad', id);
    }
    return ciudad;
  }

  async crearCiudad(datos: CrearCiudadDto): Promise<Ciudad> {
    // La unicidad la garantiza el indice de la base, pero se valida antes para
    // devolver un mensaje entendible en lugar de un error de base de datos.
    if (await this.repositorio.existeCiudad(datos.nombre)) {
      throw new ErrorRecursoDuplicado('una ciudad', 'nombre', datos.nombre);
    }

    return this.repositorio.crearCiudad(datos);
  }

  // -------------------------------------------------------------------------
  // Sucursales
  // -------------------------------------------------------------------------

  listarSucursales(ciudadId?: string): Promise<SucursalConCiudad[]> {
    return this.repositorio.listarSucursales(ciudadId);
  }

  async obtenerSucursalOFallar(id: string): Promise<SucursalConCiudad> {
    const sucursal = await this.repositorio.buscarSucursalPorId(id);

    if (!sucursal) {
      throw new ErrorRecursoNoEncontrado('la sucursal', id);
    }

    if (!sucursal.activa) {
      throw new ErrorReglaNegocio(
        `La sucursal "${sucursal.nombre}" esta cerrada y no admite clientes nuevos.`,
      );
    }

    return sucursal;
  }

  async crearSucursal(datos: CrearSucursalDto): Promise<SucursalConCiudad> {
    // La ciudad debe existir antes de colgarle una sucursal.
    await this.obtenerCiudadOFallar(datos.ciudadId);

    if (await this.repositorio.existeSucursal(datos.nombre)) {
      throw new ErrorRecursoDuplicado('una sucursal', 'nombre', datos.nombre);
    }

    return this.repositorio.crearSucursal(datos);
  }

  // -------------------------------------------------------------------------
  // Categorias
  // -------------------------------------------------------------------------

  listarCategorias(soloActivas = true): Promise<CategoriaTicket[]> {
    return this.repositorio.listarCategorias(soloActivas);
  }

  async obtenerCategoriaOFallar(id: string): Promise<CategoriaTicket> {
    const categoria = await this.repositorio.buscarCategoriaPorId(id);
    if (!categoria) {
      throw new ErrorRecursoNoEncontrado('la categoria', id);
    }

    if (!categoria.activa) {
      throw new ErrorReglaNegocio(
        `La categoria "${categoria.nombre}" esta desactivada y no admite tickets nuevos.`,
      );
    }

    return categoria;
  }

  crearCategoria(datos: CrearCategoriaDto): Promise<CategoriaTicket> {
    return this.repositorio.crearCategoria(datos);
  }

  // -------------------------------------------------------------------------
  // Politicas de SLA
  // -------------------------------------------------------------------------

  listarPoliticasVigentes(): Promise<PoliticaSla[]> {
    return this.repositorio.listarPoliticasVigentes();
  }

  /**
   * Politica de SLA a asociar a un ticket nuevo.
   *
   * Si no hay politica vigente para la prioridad se falla de forma explicita:
   * crear un ticket sin plazos lo dejaria fuera de toda metrica y nadie lo
   * notaria hasta que el reporte saliera incompleto.
   */
  async obtenerPoliticaVigenteOFallar(prioridad: PrioridadTicket): Promise<PoliticaSla> {
    const politica = await this.repositorio.buscarPoliticaVigente(prioridad);

    if (!politica) {
      throw new ErrorReglaNegocio(
        `No hay una politica de SLA vigente para la prioridad ${prioridad}. ` +
          'Configurala antes de registrar tickets con esa prioridad.',
      );
    }

    return politica;
  }
}
