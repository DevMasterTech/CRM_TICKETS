import { Rol, Ticket } from '@prisma/client';
import { ErrorAccesoDenegado } from '../../../comun/excepciones/errores-dominio';
import { UsuarioAutenticado } from '../../autenticacion/dominio/carga-jwt';

/**
 * Reglas de visibilidad y edicion de tickets.
 *
 * SRP: los guardias resuelven "que rol entra a que endpoint"; esta clase
 * resuelve "sobre que registros concretos puede actuar". Son dos preguntas
 * distintas y mezclarlas produce controladores llenos de condicionales.
 *
 * Politica vigente:
 *  - SUPERADMIN, ADMINISTRADOR y SUPERVISOR ven y editan todo.
 *  - AGENTE solo opera los tickets que tiene asignados, y puede tomar los que
 *    esten sin asignar.
 *  - Solo SUPERADMIN puede forzar operaciones que las reglas normales prohiben
 *    (reabrir un cancelado, editar un cerrado), porque su funcion es corregir
 *    el sistema y no participar en la atencion.
 */
export class PoliticaAccesoTicket {
  /** Roles con visibilidad total. */
  private static readonly ROLES_AMPLIOS: readonly Rol[] = [
    Rol.SUPERADMIN,
    Rol.ADMINISTRADOR,
    Rol.SUPERVISOR,
  ];

  static tieneVisibilidadTotal(usuario: UsuarioAutenticado): boolean {
    return PoliticaAccesoTicket.ROLES_AMPLIOS.includes(usuario.rol);
  }

  /**
   * Indica si el usuario puede saltarse las reglas del ciclo de vida.
   *
   * Se comprueba el rol de forma explicita y no con la jerarquia de niveles:
   * forzar una transicion es una capacidad excepcional y debe leerse como tal
   * en el codigo, no deducirse de que SUPERADMIN "es mas que" ADMINISTRADOR.
   */
  static puedeForzar(usuario: UsuarioAutenticado): boolean {
    return usuario.rol === Rol.SUPERADMIN;
  }

  /** Valida que el usuario pueda ejecutar una operacion forzada. */
  static validarForzado(usuario: UsuarioAutenticado): void {
    if (!PoliticaAccesoTicket.puedeForzar(usuario)) {
      throw new ErrorAccesoDenegado(
        'Solo el superadministrador puede forzar esta operacion.',
      );
    }
  }

  /**
   * Restriccion a aplicar en los listados. Devuelve el identificador del
   * agente cuando el usuario solo puede ver lo propio, o undefined si ve todo.
   */
  static restriccionListado(usuario: UsuarioAutenticado): string | undefined {
    return PoliticaAccesoTicket.tieneVisibilidadTotal(usuario)
      ? undefined
      : usuario.id;
  }

  /** Verifica que el usuario pueda consultar el ticket. */
  static validarLectura(
    usuario: UsuarioAutenticado,
    ticket: Pick<Ticket, 'agenteAsignadoId' | 'creadoPorId'>,
  ): void {
    if (PoliticaAccesoTicket.tieneVisibilidadTotal(usuario)) return;

    const esResponsable = ticket.agenteAsignadoId === usuario.id;
    const esAutor = ticket.creadoPorId === usuario.id;
    // Un ticket libre es visible para cualquier agente: asi puede tomarlo.
    const estaSinAsignar = ticket.agenteAsignadoId === null;

    if (!esResponsable && !esAutor && !estaSinAsignar) {
      throw new ErrorAccesoDenegado(
        'Solo puedes consultar los tickets que tienes asignados.',
      );
    }
  }

  /** Verifica que el usuario pueda modificar el ticket. */
  static validarEscritura(
    usuario: UsuarioAutenticado,
    ticket: Pick<Ticket, 'agenteAsignadoId'>,
  ): void {
    if (PoliticaAccesoTicket.tieneVisibilidadTotal(usuario)) return;

    // A diferencia de la lectura, ser el autor no alcanza: para modificar hay
    // que ser el responsable, o tomar antes un ticket libre.
    const esResponsable = ticket.agenteAsignadoId === usuario.id;
    const estaSinAsignar = ticket.agenteAsignadoId === null;

    if (!esResponsable && !estaSinAsignar) {
      throw new ErrorAccesoDenegado(
        'Solo puedes modificar los tickets que tienes asignados. ' +
          'Pide a un supervisor que te lo reasigne.',
      );
    }
  }

  /** Solo los roles amplios pueden reasignar a otra persona. */
  static validarReasignacion(usuario: UsuarioAutenticado, idDestino: string): void {
    if (PoliticaAccesoTicket.tieneVisibilidadTotal(usuario)) return;

    if (idDestino !== usuario.id) {
      throw new ErrorAccesoDenegado(
        'No puedes asignar tickets a otras personas. Solo puedes tomarlos para ti.',
      );
    }
  }

  /** Las notas internas no se muestran a quien no forma parte del equipo. */
  static puedeVerNotasInternas(_usuario: UsuarioAutenticado): boolean {
    // Todos los roles actuales son internos. Se mantiene como metodo porque el
    // dia que exista un portal para clientes, este es el unico punto a cambiar.
    return true;
  }
}
