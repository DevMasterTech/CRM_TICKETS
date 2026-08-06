import { Inject, Injectable } from '@nestjs/common';
import { Cliente } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import {
  ErrorRecursoDuplicado,
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
} from '../../comun/excepciones/errores-dominio';
import { CatalogosServicio } from '../catalogos/catalogos.servicio';
import {
  CLIENTE_REPOSITORIO,
  ClienteConResumen,
  ClienteRepositorio,
} from './dominio/cliente.repositorio';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { FiltrarClientesDto } from './dto/filtrar-clientes.dto';

/** Reglas de negocio de clientes (empresas atendidas). */
@Injectable()
export class ClientesServicio {
  constructor(
    @Inject(CLIENTE_REPOSITORIO)
    private readonly repositorio: ClienteRepositorio,
    // Valida que la ciudad exista en el catalogo antes de referenciarla.
    private readonly catalogos: CatalogosServicio,
  ) {}

  async crear(datos: CrearClienteDto): Promise<Cliente> {
    if (datos.ciudadId) {
      await this.catalogos.obtenerCiudadOFallar(datos.ciudadId);
    }

    if (datos.sucursalId) {
      await this.catalogos.obtenerSucursalOFallar(datos.sucursalId);
    }

    if (
      datos.identificacion &&
      (await this.repositorio.existeIdentificacion(datos.identificacion))
    ) {
      throw new ErrorRecursoDuplicado(
        'un cliente',
        'identificación fiscal',
        datos.identificacion,
      );
    }

    return this.repositorio.crear(datos);
  }

  listar(filtros: FiltrarClientesDto): Promise<ResultadoPaginado<ClienteConResumen>> {
    return this.repositorio.listar(filtros);
  }

  obtenerPorId(id: string): Promise<ClienteConResumen> {
    return this.obtenerOFallar(id);
  }

  async actualizar(id: string, datos: ActualizarClienteDto): Promise<Cliente> {
    await this.obtenerOFallar(id);

    if (datos.ciudadId) {
      await this.catalogos.obtenerCiudadOFallar(datos.ciudadId);
    }

    if (datos.sucursalId) {
      await this.catalogos.obtenerSucursalOFallar(datos.sucursalId);
    }

    if (
      datos.identificacion &&
      (await this.repositorio.existeIdentificacion(datos.identificacion, id))
    ) {
      throw new ErrorRecursoDuplicado(
        'un cliente',
        'identificación fiscal',
        datos.identificacion,
      );
    }

    // Reactivar limpia la marca de baja para no dejar el registro incoherente.
    const cambios =
      datos.activo === true ? { ...datos, eliminadoEn: null } : datos;

    return this.repositorio.actualizar(id, cambios);
  }

  /**
   * Da de baja un cliente.
   *
   * Regla de negocio: no se permite si tiene tickets sin cerrar, para que no
   * queden solicitudes vivas de una cuenta que ya nadie atiende.
   */
  async eliminar(id: string): Promise<Cliente> {
    await this.obtenerOFallar(id);

    const abiertos = await this.repositorio.contarTicketsAbiertos(id);
    if (abiertos > 0) {
      throw new ErrorReglaNegocio(
        `No se puede dar de baja el cliente: tiene ${abiertos} ticket(s) sin cerrar. ` +
          'Cierra o cancela esos tickets primero.',
      );
    }

    return this.repositorio.eliminar(id);
  }

  private async obtenerOFallar(id: string): Promise<ClienteConResumen> {
    const cliente = await this.repositorio.buscarPorId(id);
    if (!cliente) {
      throw new ErrorRecursoNoEncontrado('el cliente', id);
    }
    return cliente;
  }
}
