import { Rol, Usuario } from '@prisma/client';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';

/**
 * Datos necesarios para crear un usuario. La clave llega ya cifrada: el
 * repositorio no conoce el algoritmo de hash.
 */
export interface DatosCrearUsuario {
  nombreCompleto: string;
  nombreUsuario: string;
  correo: string;
  claveHash: string;
  rol: Rol;
}

export interface DatosActualizarUsuario {
  nombreCompleto?: string;
  nombreUsuario?: string;
  correo?: string;
  claveHash?: string;
  rol?: Rol;
  activo?: boolean;
}

export interface FiltrosUsuario extends PaginacionDto {
  busqueda?: string;
  rol?: Rol;
  activo?: boolean;
}

/**
 * Contrato de persistencia de usuarios (puerto).
 *
 * DIP: UsuariosServicio depende de esta interfaz, no de Prisma. ISP: se
 * declaran solo las operaciones que el dominio realmente usa, en lugar de un
 * repositorio genarico con veinte metodos que nadie llama.
 */
export interface UsuarioRepositorio {
  crear(datos: DatosCrearUsuario): Promise<Usuario>;
  buscarPorId(id: string): Promise<Usuario | null>;

  /**
   * Busca por nombre de usuario O por correo, sin distinguir mayusculas.
   *
   * Un solo metodo y no dos porque el formulario de acceso tiene un unico campo:
   * el usuario escribe "ADM102" o "software@empresa.com" y no debe tener que
   * declarar cual de los dos es. Incluye el hash de la clave, que necesita el
   * flujo de autenticacion.
   */
  buscarPorIdentificador(identificador: string): Promise<Usuario | null>;

  listar(filtros: FiltrosUsuario): Promise<ResultadoPaginado<Usuario>>;
  actualizar(id: string, datos: DatosActualizarUsuario): Promise<Usuario>;
  /** Desactivacion logica: preserva la autoria de tickets y comentarios. */
  desactivar(id: string): Promise<Usuario>;
  registrarAcceso(id: string): Promise<void>;
  existeCorreo(correo: string, excluirId?: string): Promise<boolean>;
  /** Comprueba el nombre de usuario sin distinguir mayusculas. */
  existeNombreUsuario(nombreUsuario: string, excluirId?: string): Promise<boolean>;
}

/**
 * Token de inyeccion. TypeScript borra las interfaces al compilar, asi que
 * Nest necesita un simbolo concreto para resolver la dependencia.
 */
export const USUARIO_REPOSITORIO = Symbol('UsuarioRepositorio');
