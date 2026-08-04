import { Inject, Injectable } from '@nestjs/common';
import { Contacto } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import {
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
} from '../../comun/excepciones/errores-dominio';
import { ClientesServicio } from '../clientes/clientes.servicio';
import {
  CONTACTO_REPOSITORIO,
  ContactoRepositorio,
} from './dominio/contacto.repositorio';
import { ActualizarContactoDto } from './dto/actualizar-contacto.dto';
import { CrearContactoDto } from './dto/crear-contacto.dto';
import { FiltrarContactosDto } from './dto/filtrar-contactos.dto';

/** Reglas de negocio de contactos (personas dentro de cada cliente). */
@Injectable()
export class ContactosServicio {
  constructor(
    @Inject(CONTACTO_REPOSITORIO)
    private readonly repositorio: ContactoRepositorio,
    // Se reutiliza el servicio de clientes en lugar de consultar su tabla:
    // asi la validacion de existencia vive en un solo lugar.
    private readonly clientes: ClientesServicio,
  ) {}

  async crear(datos: CrearContactoDto): Promise<Contacto> {
    // Lanza 404 si el cliente no existe.
    await this.clientes.obtenerPorId(datos.clienteId);

    return this.repositorio.crear(datos);
  }

  listar(filtros: FiltrarContactosDto): Promise<ResultadoPaginado<Contacto>> {
    return this.repositorio.listar(filtros);
  }

  obtenerPorId(id: string): Promise<Contacto> {
    return this.obtenerOFallar(id);
  }

  async actualizar(id: string, datos: ActualizarContactoDto): Promise<Contacto> {
    const contacto = await this.obtenerOFallar(id);

    // Marcar como principal exige desmarcar al anterior de forma atomica, y
    // eso solo lo garantiza el metodo dedicado del repositorio.
    if (datos.esPrincipal === true && !contacto.esPrincipal) {
      const { esPrincipal: _omitido, ...resto } = datos;

      if (Object.keys(resto).length > 0) {
        await this.repositorio.actualizar(id, resto);
      }

      return this.repositorio.establecerPrincipal(id, contacto.clienteId);
    }

    const cambios = datos.activo === true ? { ...datos, eliminadoEn: null } : datos;
    return this.repositorio.actualizar(id, cambios);
  }

  async establecerPrincipal(id: string): Promise<Contacto> {
    const contacto = await this.obtenerOFallar(id);

    if (!contacto.activo) {
      throw new ErrorReglaNegocio(
        'Un contacto dado de baja no puede ser el contacto principal.',
      );
    }

    return this.repositorio.establecerPrincipal(id, contacto.clienteId);
  }

  async eliminar(id: string): Promise<Contacto> {
    await this.obtenerOFallar(id);

    const abiertos = await this.repositorio.contarTicketsAbiertos(id);
    if (abiertos > 0) {
      throw new ErrorReglaNegocio(
        `No se puede dar de baja el contacto: tiene ${abiertos} ticket(s) sin cerrar.`,
      );
    }

    return this.repositorio.eliminar(id);
  }

  private async obtenerOFallar(id: string): Promise<Contacto> {
    const contacto = await this.repositorio.buscarPorId(id);
    if (!contacto) {
      throw new ErrorRecursoNoEncontrado('el contacto', id);
    }
    return contacto;
  }
}
