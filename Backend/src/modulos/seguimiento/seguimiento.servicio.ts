import { Inject, Injectable, Logger } from '@nestjs/common';
import { AccionHistorial, EstadoTicket } from '@prisma/client';
import { ErrorRecursoNoEncontrado } from '../../comun/excepciones/errores-dominio';
import { CodigoSeguimiento } from '../tickets/dominio/codigo-seguimiento';
import {
  SEGUIMIENTO_REPOSITORIO,
  SeguimientoRepositorio,
} from './dominio/seguimiento.repositorio';
import {
  ComentarioPublico,
  PasoSeguimiento,
  TicketPublico,
} from './dominio/vista-publica';

/**
 * Consulta publica de un ticket por su codigo de seguimiento.
 *
 * Es el unico punto del sistema al que se llega sin autenticarse, asi que la
 * regla aqui es dar lo minimo: el cliente pregunta "en que va mi ticket" y eso
 * es lo que recibe.
 */
@Injectable()
export class SeguimientoServicio {
  private readonly registro = new Logger(SeguimientoServicio.name);

  constructor(
    @Inject(SEGUIMIENTO_REPOSITORIO)
    private readonly repositorio: SeguimientoRepositorio,
  ) {}

  async consultar(codigoEntrada: string): Promise<TicketPublico> {
    const codigo = CodigoSeguimiento.normalizar(codigoEntrada);

    // Se descarta antes de consultar la base si la forma no es valida: ahorra
    // una consulta por cada intento a ciegas.
    if (!CodigoSeguimiento.esValido(codigo)) {
      throw new ErrorRecursoNoEncontrado('el ticket');
    }

    const ticket = await this.repositorio.buscarPorCodigo(codigo);

    if (!ticket) {
      // Mensaje identico para un codigo con forma correcta que no existe y para
      // uno mal formado: no se confirma si un codigo esta "cerca" de ser valido.
      throw new ErrorRecursoNoEncontrado('el ticket');
    }

    const [avance, comentarios] = await Promise.all([
      this.repositorio.listarAvance(codigo),
      this.repositorio.listarComentariosVisibles(codigo),
    ]);

    return {
      folio: ticket.folio,
      codigo: CodigoSeguimiento.formatear(ticket.codigoSeguimiento),
      asunto: ticket.asunto,
      descripcion: ticket.descripcion,
      estado: ticket.estado,
      canal: ticket.canal,
      categoria: ticket.categoria,
      cliente: ticket.razonSocialCliente,
      atiendeAhora: ticket.nombreAgente,
      creadoEn: ticket.creadoEn.toISOString(),
      primeraRespuestaEn: ticket.primeraRespuestaEn?.toISOString() ?? null,
      resueltoEn: ticket.resueltoEn?.toISOString() ?? null,
      cerradoEn: ticket.cerradoEn?.toISOString() ?? null,
      solucionEstimada: ticket.vencimientoResolucion.toISOString(),
      avance: this.componerAvance(avance, ticket.estado),
      comentarios: comentarios.map(
        (comentario): ComentarioPublico => ({
          autor: comentario.nombreAutor,
          cuerpo: comentario.cuerpo,
          fecha: comentario.creadoEn.toISOString(),
        }),
      ),
    };
  }

  /**
   * Traduce el historial a una linea de tiempo legible.
   *
   * La entrada de CREACION no lleva estado en `valorNuevo`, asi que se le asigna
   * ABIERTO, que es con el que nace todo ticket. Sin esto, el primer paso de la
   * linea de tiempo apareceria sin etiqueta.
   */
  private componerAvance(
    registros: { accion: AccionHistorial; estadoNuevo: string | null; descripcion: string | null; creadoEn: Date }[],
    estadoActual: EstadoTicket,
  ): PasoSeguimiento[] {
    const pasos = registros.map((registro): PasoSeguimiento => {
      const esCreacion = registro.accion === AccionHistorial.CREACION;

      const estado = esCreacion
        ? EstadoTicket.ABIERTO
        : (registro.estadoNuevo as EstadoTicket | null);

      return {
        estado: estado ?? estadoActual,
        fecha: registro.creadoEn.toISOString(),
        detalle: esCreacion
          ? // El detalle que guarda el historial en la creacion es metadato
            // interno ("Ticket creado con prioridad MEDIA por canal
            // PORTAL_WEB"): nombra la prioridad, que no se expone, y en jerga
            // del sistema. Se sustituye por una frase dirigida al cliente; el
            // canal y la fecha ya se muestran aparte en la ficha.
            'Recibimos tu solicitud y quedo registrada.'
          : // En los cambios de estado el detalle es el motivo que escribio el
            // equipo, que si le interesa al cliente. Solo se le quita la marca
            // de los cambios forzados: no le aporta nada saber que un
            // superadministrador salto una validacion.
            this.limpiarDetalle(registro.descripcion),
      };
    });

    // Si el historial estuviera vacio (dato antiguo o importado), al menos se
    // informa del estado actual en lugar de devolver una linea de tiempo vacia.
    if (pasos.length === 0) {
      this.registro.warn(
        'Un ticket consultado no tiene historial; se devuelve solo su estado actual.',
      );
      return [{ estado: estadoActual, fecha: new Date().toISOString(), detalle: null }];
    }

    return pasos;
  }

  /** Quita del detalle las anotaciones de uso interno. */
  private limpiarDetalle(descripcion: string | null): string | null {
    if (!descripcion) return null;

    const limpio = descripcion.replace(/^\[FORZADO por superadministrador\]\s*/, '');

    return limpio.trim() === '' ? null : limpio.trim();
  }
}
