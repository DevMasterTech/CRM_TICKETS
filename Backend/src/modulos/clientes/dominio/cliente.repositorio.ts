import { Ciudad, Cliente, Sucursal } from '@prisma/client';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';

export interface DatosCliente {
  razonSocial: string;
  identificacion?: string | null;
  correo?: string | null;
  telefono?: string | null;
  direccion?: string | null;
  /// Ciudad del cliente, tomada del catalogo.
  ciudadId?: string | null;
  /// Sucursal desde la que se le atiende.
  sucursalId?: string | null;
  notas?: string | null;
  ejecutivoCuentaId?: string | null;
}

export type DatosActualizarCliente = Partial<DatosCliente> & {
  activo?: boolean;
  eliminadoEn?: Date | null;
};

export interface FiltrosCliente extends PaginacionDto {
  busqueda?: string;
  ciudadId?: string;
  /** Filtra por la sucursal que atiende al cliente. */
  sucursalId?: string;
  ejecutivoCuentaId?: string;
  activo?: boolean;
}

/**
 * Cliente con su ubicacion resuelta y el conteo de relaciones.
 *
 * Ciudad y sucursal se resuelven en la consulta en lugar de guardarse como texto
 * en la tabla, que es justamente lo que exige la 3FN.
 */
export type ClienteConResumen = Cliente & {
  ciudad: Ciudad | null;
  sucursal: (Sucursal & { ciudad: Ciudad }) | null;
  ejecutivoCuenta: { id: string; nombreCompleto: string } | null;
  _count: { contactos: number; tickets: number };
};

/** Contrato de persistencia de clientes (puerto). */
export interface ClienteRepositorio {
  crear(datos: DatosCliente): Promise<Cliente>;
  buscarPorId(id: string): Promise<ClienteConResumen | null>;
  listar(filtros: FiltrosCliente): Promise<ResultadoPaginado<ClienteConResumen>>;
  actualizar(id: string, datos: DatosActualizarCliente): Promise<Cliente>;
  /** Baja logica: los tickets historicos siguen apuntando a este cliente. */
  eliminar(id: string): Promise<Cliente>;
  existeIdentificacion(identificacion: string, excluirId?: string): Promise<boolean>;
  /** Cuenta tickets sin cerrar; bloquea la baja del cliente. */
  contarTicketsAbiertos(id: string): Promise<number>;
}

export const CLIENTE_REPOSITORIO = Symbol('ClienteRepositorio');
