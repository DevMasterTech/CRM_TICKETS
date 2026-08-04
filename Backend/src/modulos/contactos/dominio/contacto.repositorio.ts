import { Contacto } from '@prisma/client';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';

export interface DatosContacto {
  nombreCompleto: string;
  clienteId: string;
  cargo?: string | null;
  correo?: string | null;
  telefono?: string | null;
  esPrincipal?: boolean;
}

export type DatosActualizarContacto = Partial<Omit<DatosContacto, 'clienteId'>> & {
  activo?: boolean;
};

export interface FiltrosContacto extends PaginacionDto {
  busqueda?: string;
  clienteId?: string;
  activo?: boolean;
}

/** Contrato de persistencia de contactos (puerto). */
export interface ContactoRepositorio {
  crear(datos: DatosContacto): Promise<Contacto>;
  buscarPorId(id: string): Promise<Contacto | null>;
  listar(filtros: FiltrosContacto): Promise<ResultadoPaginado<Contacto>>;
  actualizar(id: string, datos: DatosActualizarContacto): Promise<Contacto>;
  eliminar(id: string): Promise<Contacto>;
  /**
   * Marca un contacto como principal y desmarca los demas del mismo cliente,
   * en una sola transaccion. Debe ser atomico: dos principales simultaneos
   * dejarian la ficha del cliente ambigua.
   */
  establecerPrincipal(id: string, clienteId: string): Promise<Contacto>;
  contarTicketsAbiertos(id: string): Promise<number>;
}

export const CONTACTO_REPOSITORIO = Symbol('ContactoRepositorio');
