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
import { ActualizarCategoriaDto } from './dto/actualizar-categoria.dto';
import { ActualizarSucursalDto } from './dto/actualizar-sucursal.dto';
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

  /**
   * @param exigirActiva Si tambien debe rechazar una sucursal cerrada. Es cierto
   *        al asignarla a un cliente, pero falso al administrarla: para
   *        reactivar una sucursal cerrada hay que poder leerla primero.
   */
  async obtenerSucursalOFallar(
    id: string,
    exigirActiva = true,
  ): Promise<SucursalConCiudad> {
    const sucursal = await this.repositorio.buscarSucursalPorId(id);

    if (!sucursal) {
      throw new ErrorRecursoNoEncontrado('la sucursal', id);
    }

    if (exigirActiva && !sucursal.activa) {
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

  /** Actualiza una sucursal. Valida la ciudad y el nombre unico si cambian. */
  async actualizarSucursal(
    id: string,
    datos: ActualizarSucursalDto,
  ): Promise<SucursalConCiudad> {
    const sucursal = await this.obtenerSucursalOFallar(id, false);

    if (datos.ciudadId) {
      await this.obtenerCiudadOFallar(datos.ciudadId);
    }

    // Solo se comprueba el duplicado si el nombre cambia de verdad: renombrar a
    // lo mismo no debe fallar contra si misma.
    if (
      datos.nombre &&
      datos.nombre.toLowerCase() !== sucursal.nombre.toLowerCase() &&
      (await this.repositorio.existeSucursal(datos.nombre))
    ) {
      throw new ErrorRecursoDuplicado('una sucursal', 'nombre', datos.nombre);
    }

    return this.repositorio.actualizarSucursal(id, datos);
  }

  /**
   * Desactiva una sucursal.
   *
   * No se borra: los clientes la referencian y el historico de a que sucursal
   * pertenecia cada uno debe sobrevivir. Desactivarla la saca de los selectores
   * sin romper nada.
   *
   * Se rechaza si tiene clientes asignados: primero hay que reasignarlos, o
   * quedarian apuntando a una sucursal que ya nadie atiende.
   */
  async desactivarSucursal(id: string): Promise<SucursalConCiudad> {
    await this.obtenerSucursalOFallar(id, false);

    const clientes = await this.repositorio.contarClientesDeSucursal(id);

    if (clientes > 0) {
      throw new ErrorReglaNegocio(
        `No se puede desactivar la sucursal: tiene ${clientes} cliente(s) asignado(s). ` +
          'Reasignalos a otra sucursal primero.',
      );
    }

    return this.repositorio.actualizarSucursal(id, { activa: false });
  }

  /** Vuelve a activar una sucursal dada de baja. */
  async reactivarSucursal(id: string): Promise<SucursalConCiudad> {
    await this.obtenerSucursalOFallar(id, false);
    return this.repositorio.actualizarSucursal(id, { activa: true });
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
      throw new ErrorRecursoNoEncontrado('la categoría', id);
    }

    if (!categoria.activa) {
      throw new ErrorReglaNegocio(
        `La categoría "${categoria.nombre}" esta desactivada y no admite tickets nuevos.`,
      );
    }

    return categoria;
  }

  async crearCategoria(datos: CrearCategoriaDto): Promise<CategoriaTicket> {
    // Igual que en ciudades: la unicidad la garantiza el indice, pero se valida
    // antes para responder un mensaje entendible.
    if (await this.repositorio.existeCategoria(datos.nombre)) {
      throw new ErrorRecursoDuplicado('una categoría', 'nombre', datos.nombre);
    }

    return this.repositorio.crearCategoria(datos);
  }

  /**
   * Actualiza una categoria.
   *
   * Encender `exigeFactura` se avisa si la categoria ya tiene tickets sin
   * respaldo: no se bloquea, porque es una decision legitima de operacion, pero
   * el historico queda con tickets que no cumplirian la regla nueva y quien la
   * activa debe saberlo antes y no descubrirlo en un reporte.
   */
  async actualizarCategoria(
    id: string,
    datos: ActualizarCategoriaDto,
  ): Promise<CategoriaTicket> {
    // Sin exigir activa: para reactivar una categoria hay que poder leerla.
    const categoria = await this.buscarCategoriaOFallar(id);

    if (
      datos.nombre &&
      datos.nombre.toLowerCase() !== categoria.nombre.toLowerCase() &&
      (await this.repositorio.existeCategoria(datos.nombre))
    ) {
      throw new ErrorRecursoDuplicado('una categoría', 'nombre', datos.nombre);
    }

    return this.repositorio.actualizarCategoria(id, datos);
  }

  /**
   * Cuantos tickets de la categoria quedarian incumpliendo `exigeFactura`.
   *
   * Lo consulta la administracion antes de encender la exigencia. Devuelve cero
   * si la categoria no la tiene activada, para no alarmar sin motivo.
   */
  contarTicketsSinFactura(categoriaId: string): Promise<number> {
    return this.repositorio.contarTicketsSinFactura(categoriaId);
  }

  /** Lee la categoria sin exigir que este activa. */
  private async buscarCategoriaOFallar(id: string): Promise<CategoriaTicket> {
    const categoria = await this.repositorio.buscarCategoriaPorId(id);
    if (!categoria) {
      throw new ErrorRecursoNoEncontrado('la categoría', id);
    }
    return categoria;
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
        `No hay una política de SLA vigente para la prioridad ${prioridad}. ` +
          'Configurala antes de registrar tickets con esa prioridad.',
      );
    }

    return politica;
  }
}
