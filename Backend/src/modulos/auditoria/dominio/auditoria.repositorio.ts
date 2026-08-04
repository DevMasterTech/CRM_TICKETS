import { RegistroAuditoria, Rol } from '@prisma/client';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';

export interface DatosAuditoria {
  metodo: string;
  ruta: string;
  entidad: string;
  entidadId?: string | null;
  codigoEstado: number;
  usuarioId?: string | null;
  correoUsuario?: string | null;
  rolUsuario?: Rol | null;
  direccionIp?: string | null;
  cargaUtil?: unknown;
}

export interface FiltrosAuditoria extends PaginacionDto {
  usuarioId?: string;
  entidad?: string;
  entidadId?: string;
  metodo?: string;
  desde?: Date;
  hasta?: Date;
  /** true devuelve solo las operaciones que fallaron (codigo >= 400). */
  soloFallidas?: boolean;
}

export type RegistroConUsuario = RegistroAuditoria & {
  usuario: { id: string; nombreCompleto: string; correo: string } | null;
};

/** Contrato de la bitacora de auditoria (puerto). Solo insercion y lectura. */
export interface AuditoriaRepositorio {
  registrar(datos: DatosAuditoria): Promise<void>;
  listar(filtros: FiltrosAuditoria): Promise<ResultadoPaginado<RegistroConUsuario>>;
  /** Resumen por entidad y por usuario, para el panel de gobierno. */
  resumen(desde: Date, hasta: Date): Promise<{
    porEntidad: { entidad: string; operaciones: number }[];
    porUsuario: { usuarioId: string | null; nombre: string; operaciones: number }[];
    fallidas: number;
    total: number;
  }>;
}

export const AUDITORIA_REPOSITORIO = Symbol('AuditoriaRepositorio');
