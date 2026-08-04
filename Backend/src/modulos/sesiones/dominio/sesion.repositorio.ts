import { Rol, SesionUsuario } from '@prisma/client';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';
import { ResultadoPaginado } from '../../../comun/dto/resultado-paginado';

export interface DatosCrearSesion {
  usuarioId: string;
  expiraEn: Date;
  direccionIp?: string | null;
  agenteUsuario?: string | null;
}

export interface FiltrosSesion extends PaginacionDto {
  usuarioId?: string;
  /** true devuelve solo las vigentes (no revocadas y no vencidas). */
  soloActivas?: boolean;
}

/** Sesion con los datos del usuario, para el panel del superadministrador. */
export type SesionConUsuario = SesionUsuario & {
  usuario: { id: string; nombreCompleto: string; correo: string; rol: Rol };
};

/** Contrato de persistencia de sesiones (puerto). */
export interface SesionRepositorio {
  crear(datos: DatosCrearSesion): Promise<SesionUsuario>;

  /**
   * Sesion vigente por identificador. Devuelve null si no existe, si fue
   * revocada o si ya vencio: las tres situaciones significan lo mismo para
   * quien valida un token.
   */
  buscarVigente(id: string): Promise<SesionUsuario | null>;

  listar(filtros: FiltrosSesion): Promise<ResultadoPaginado<SesionConUsuario>>;

  /** Revoca una sesion concreta. `revocadaPorId` queda para la auditoria. */
  revocar(id: string, revocadaPorId: string | null): Promise<SesionUsuario | null>;

  /** Revoca todas las sesiones vigentes de un usuario. Devuelve cuantas cerro. */
  revocarTodasDeUsuario(
    usuarioId: string,
    revocadaPorId: string | null,
  ): Promise<number>;

  /** Refresca la marca de ultima actividad. */
  registrarActividad(id: string): Promise<void>;

  /** Elimina las sesiones vencidas hace tiempo, para que la tabla no crezca sin fin. */
  purgarVencidas(diasAntiguedad: number): Promise<number>;
}

export const SESION_REPOSITORIO = Symbol('SesionRepositorio');
