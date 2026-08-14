import { Inject, Injectable } from '@nestjs/common';
import {
  AccionHistorial,
  CanalOrigen,
  ComentarioTicket,
  EstadoTicket,
  HistorialTicket,
  ItemFacturaTicket,
  PrioridadTicket,
  Rol,
  Ticket,
} from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import {
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
} from '../../comun/excepciones/errores-dominio';
import { UsuarioAutenticado } from '../autenticacion/dominio/carga-jwt';
import { CatalogosServicio } from '../catalogos/catalogos.servicio';
import { ClientesServicio } from '../clientes/clientes.servicio';
import { ContactosServicio } from '../contactos/contactos.servicio';
import { NotificacionesServicio } from '../notificaciones/notificaciones.servicio';
import {
  USUARIO_REPOSITORIO,
  UsuarioRepositorio,
} from '../usuarios/dominio/usuario.repositorio';
import { normalizarNumero } from '../facturacion/dominio/factura';
import { CalculadorSla, SlaDerivado } from './dominio/calculador-sla';
import { MaquinaEstadosTicket } from './dominio/maquina-estados-ticket';
import { PoliticaAccesoTicket } from './dominio/politica-acceso-ticket';
import {
  DatosActualizarTicket,
  DatosFacturaTicket,
  DatosHistorial,
  TICKET_REPOSITORIO,
  TicketConRelaciones,
  TicketRepositorio,
} from './dominio/ticket.repositorio';
import { ActualizarTicketDto } from './dto/actualizar-ticket.dto';
import { AsignarTicketDto } from './dto/asignar-ticket.dto';
import { CambiarEstadoDto } from './dto/cambiar-estado.dto';
import { CrearComentarioDto } from './dto/crear-comentario.dto';
import { CrearTicketDto } from './dto/crear-ticket.dto';
import { VincularItemsFacturaDto } from './dto/vincular-items-factura.dto';
import { FiltrarTicketsDto } from './dto/filtrar-tickets.dto';

/**
 * Ticket con los atributos derivados que el frontend necesita.
 *
 * `sla` se calcula al momento de responder; no sale de ninguna columna.
 */
export type TicketDetallado = TicketConRelaciones & {
  sla: SlaDerivado;
  transicionesDisponibles: EstadoTicket[];
};

/**
 * Casos de uso de tickets.
 *
 * Orquesta, no calcula: delega las transiciones en MaquinaEstadosTicket, los
 * plazos en CalculadorSla y los permisos por registro en PoliticaAccesoTicket.
 * Cada regla se prueba por separado y se cambia sin tocar el resto.
 */
@Injectable()
export class TicketsServicio {
  constructor(
    @Inject(TICKET_REPOSITORIO)
    private readonly repositorio: TicketRepositorio,
    @Inject(USUARIO_REPOSITORIO)
    private readonly usuarios: UsuarioRepositorio,
    private readonly catalogos: CatalogosServicio,
    private readonly clientes: ClientesServicio,
    private readonly contactos: ContactosServicio,
    private readonly notificaciones: NotificacionesServicio,
  ) {}

  // -------------------------------------------------------------------------
  // Alta
  // -------------------------------------------------------------------------

  async crear(datos: CrearTicketDto, autor: UsuarioAutenticado): Promise<Ticket> {
    // Lanza 404 si el cliente no existe.
    await this.clientes.obtenerPorId(datos.clienteId);

    if (datos.contactoId) {
      await this.validarContactoDelCliente(datos.contactoId, datos.clienteId);
    }

    // La categoria decide si este ticket puede existir sin una factura detras.
    // Se valida ANTES de tocar nada: es la regla que hace que un mantenimiento
    // no se registre sin saber sobre que equipo se trabaja.
    if (datos.categoriaId) {
      const categoria = await this.catalogos.obtenerCategoriaOFallar(datos.categoriaId);

      if (categoria.exigeFactura && !datos.factura) {
        throw new ErrorReglaNegocio(
          `Los tickets de la categoría "${categoria.nombre}" deben partir de una ` +
            'factura. Busca la factura del cliente y marca el artículo o los ' +
            'artículos sobre los que se va a trabajar.',
        );
      }
    }

    if (datos.factura) {
      this.validarItemsFactura(datos.factura);
    }

    if (datos.agenteAsignadoId) {
      await this.validarAgente(datos.agenteAsignadoId);
      PoliticaAccesoTicket.validarReasignacion(autor, datos.agenteAsignadoId);
    }

    const prioridad = datos.prioridad ?? PrioridadTicket.MEDIA;

    // Se referencia la version vigente de la politica en lugar de copiar sus
    // plazos: el ticket conserva las reglas con las que nacio incluso si la
    // politica cambia despues, y sin duplicar datos.
    const politica = await this.catalogos.obtenerPoliticaVigenteOFallar(prioridad);

    const plazos = this.validarPlazos(
      datos.vencimientoRespuesta,
      datos.vencimientoResolucion,
    );

    return this.repositorio.crear({
      asunto: datos.asunto,
      descripcion: datos.descripcion,
      clienteId: datos.clienteId,
      contactoId: datos.contactoId ?? null,
      categoriaId: datos.categoriaId ?? null,
      agenteAsignadoId: datos.agenteAsignadoId ?? null,
      prioridad,
      canal: datos.canal ?? CanalOrigen.PORTAL_WEB,
      politicaSlaId: politica.id,
      creadoPorId: autor.id,
      vencimientoRespuestaManual: plazos.respuesta,
      vencimientoResolucionManual: plazos.resolucion,
      factura: datos.factura ? this.aDatosFactura(datos.factura) : null,
    });
  }

  /** Traduce la factura del DTO a lo que persiste el repositorio. */
  private aDatosFactura(factura: VincularItemsFacturaDto): DatosFacturaTicket {
    return {
      numeroFactura: factura.numeroFactura,
      numeroFacturaNormalizado: normalizarNumero(factura.numeroFactura),
      // La fecha llega como 'AAAA-MM-DD' y la columna es DATE: se construye en
      // UTC para que no se corra un dia segun la zona horaria del servidor.
      fechaFactura: new Date(`${factura.fechaFactura}T00:00:00Z`),
      items: factura.items,
    };
  }

  /**
   * Valida los plazos escritos a mano y los convierte a Date.
   *
   * Dos reglas, ambas de sentido comun pero que conviene impedir en el servidor
   * y no solo en el formulario: resolver no puede vencer antes de responder, y
   * un plazo en el pasado nace incumplido, lo que casi siempre es un error de
   * tecleo (el ano equivocado) y no una decision.
   */
  private validarPlazos(
    respuestaIso?: string | null,
    resolucionIso?: string | null,
  ): { respuesta: Date | null; resolucion: Date | null } {
    const respuesta = respuestaIso ? new Date(respuestaIso) : null;
    const resolucion = resolucionIso ? new Date(resolucionIso) : null;

    if (respuesta && resolucion && resolucion < respuesta) {
      throw new ErrorReglaNegocio(
        'El plazo de resolucion no puede ser anterior al de primera respuesta.',
      );
    }

    const ahora = Date.now();
    // Un minuto de margen: al enviar el formulario, la hora elegida ya quedo
    // unos segundos atras y rechazarla seria desconcertante.
    const limite = ahora - 60_000;

    if (respuesta && respuesta.getTime() < limite) {
      throw new ErrorReglaNegocio(
        'El plazo de primera respuesta esta en el pasado. Revisa la fecha.',
      );
    }

    if (resolucion && resolucion.getTime() < limite) {
      throw new ErrorReglaNegocio(
        'El plazo de resolucion esta en el pasado. Revisa la fecha.',
      );
    }

    return { respuesta, resolucion };
  }

  // -------------------------------------------------------------------------
  // Consulta
  // -------------------------------------------------------------------------

  async listar(
    filtros: FiltrarTicketsDto,
    solicitante: UsuarioAutenticado,
  ): Promise<ResultadoPaginado<TicketDetallado>> {
    const restriccion = PoliticaAccesoTicket.restriccionListado(solicitante);

    // Se muta la instancia del DTO en lugar de esparcirla: `saltar` es un getter
    // del prototipo y un spread lo perderia.
    if (restriccion) {
      // Un agente nunca puede ampliar su alcance manipulando el query string:
      // la restriccion se impone por encima de los filtros recibidos.
      Object.assign(filtros, { agenteAsignadoId: restriccion, sinAsignar: false });
    }

    const resultado = await this.repositorio.listar(filtros);

    return new ResultadoPaginado(
      resultado.datos.map((ticket) => this.enriquecer(ticket)),
      resultado.meta.total,
      resultado.meta.pagina,
      resultado.meta.limite,
    );
  }

  async obtenerPorId(
    id: string,
    solicitante: UsuarioAutenticado,
  ): Promise<TicketDetallado> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarLectura(solicitante, ticket);

    return this.enriquecer(ticket);
  }

  async obtenerPorFolio(
    folio: number,
    solicitante: UsuarioAutenticado,
  ): Promise<TicketDetallado> {
    const ticket = await this.repositorio.buscarPorFolio(folio);
    if (!ticket) {
      throw new ErrorRecursoNoEncontrado('el ticket', `folio ${folio}`);
    }

    PoliticaAccesoTicket.validarLectura(solicitante, ticket);
    return this.enriquecer(ticket);
  }

  // -------------------------------------------------------------------------
  // Modificacion
  // -------------------------------------------------------------------------

  async actualizar(
    id: string,
    datos: ActualizarTicketDto,
    solicitante: UsuarioAutenticado,
  ): Promise<Ticket> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarEscritura(solicitante, ticket);

    // El superadministrador puede corregir datos de un ticket ya cerrado: es
    // parte de su funcion de enmendar el sistema, no de atender tickets.
    if (
      MaquinaEstadosTicket.esFinal(ticket.estado) &&
      !PoliticaAccesoTicket.puedeForzar(solicitante)
    ) {
      throw new ErrorReglaNegocio(
        `No se puede editar un ticket en estado ${ticket.estado}. Reabrelo primero.`,
      );
    }

    if (datos.contactoId) {
      await this.validarContactoDelCliente(datos.contactoId, ticket.clienteId);
    }

    const cambios: DatosActualizarTicket = {};
    const historial: DatosHistorial[] = [];

    if (datos.asunto !== undefined && datos.asunto !== ticket.asunto) {
      cambios.asunto = datos.asunto;
      historial.push(
        this.entradaCambio(id, solicitante.id, 'asunto', ticket.asunto, datos.asunto),
      );
    }

    if (datos.descripcion !== undefined && datos.descripcion !== ticket.descripcion) {
      cambios.descripcion = datos.descripcion;
      // No se guardan los textos completos: el historial se volveria ilegible.
      historial.push({
        ticketId: id,
        accion: AccionHistorial.ACTUALIZACION_DATOS,
        usuarioId: solicitante.id,
        campo: 'descripcion',
        descripcion: 'Se modifico la descripción del ticket.',
      });
    }

    if (datos.categoriaId !== undefined && datos.categoriaId !== ticket.categoriaId) {
      const nueva = datos.categoriaId
        ? await this.catalogos.obtenerCategoriaOFallar(datos.categoriaId)
        : null;

      // Reclasificar no puede ser la puerta trasera de la regla: mover un ticket
      // sin respaldo a una categoria que exige factura lo dejaria incumpliendola
      // sin haber pasado nunca por la validacion del alta.
      if (nueva?.exigeFactura && ticket._count.itemsFactura === 0) {
        throw new ErrorReglaNegocio(
          `La categoría "${nueva.nombre}" exige que el ticket parta de una factura, ` +
            'y este no tiene ningún artículo vinculado. Vincula la factura y sus ' +
            'artículos antes de reclasificarlo.',
        );
      }

      cambios.categoriaId = datos.categoriaId;
      historial.push(
        this.entradaCambio(
          id,
          solicitante.id,
          'categoria',
          ticket.categoria?.nombre ?? null,
          nueva?.nombre ?? null,
        ),
      );
    }

    if (datos.contactoId !== undefined && datos.contactoId !== ticket.contactoId) {
      cambios.contactoId = datos.contactoId;
      historial.push({
        ticketId: id,
        accion: AccionHistorial.ACTUALIZACION_DATOS,
        usuarioId: solicitante.id,
        campo: 'contactoId',
        descripcion: 'Se cambio la persona de contacto.',
      });
    }

    // Cambiar la prioridad reapunta el ticket a la politica de la nueva
    // prioridad; los plazos se recalculan solos al derivarse de ella.
    if (datos.prioridad !== undefined && datos.prioridad !== ticket.prioridad) {
      const politica = await this.catalogos.obtenerPoliticaVigenteOFallar(
        datos.prioridad,
      );

      cambios.prioridad = datos.prioridad;
      cambios.politicaSlaId = politica.id;

      historial.push({
        ticketId: id,
        accion: AccionHistorial.CAMBIO_PRIORIDAD,
        usuarioId: solicitante.id,
        campo: 'prioridad',
        valorAnterior: ticket.prioridad,
        valorNuevo: datos.prioridad,
        descripcion:
          `Los plazos pasan a ${politica.minutosRespuesta} min de respuesta ` +
          `y ${politica.minutosResolucion} min de resolución.`,
      });
    }

    if (Object.keys(cambios).length === 0) {
      // Nada que guardar: se evita una escritura y una entrada vacia de historial.
      return ticket;
    }

    return this.repositorio.actualizar(id, cambios, historial);
  }

  /**
   * Cambia el estado del ticket validando la transicion y sellando las marcas
   * de tiempo que alimentan los reportes.
   */
  async cambiarEstado(
    id: string,
    datos: CambiarEstadoDto,
    solicitante: UsuarioAutenticado,
  ): Promise<Ticket> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarEscritura(solicitante, ticket);

    const forzado = datos.forzar === true;

    if (forzado) {
      // Solo SUPERADMIN puede saltarse el ciclo de vida. Se valida el permiso
      // antes de omitir cualquier regla.
      PoliticaAccesoTicket.validarForzado(solicitante);

      if (ticket.estado === datos.estado) {
        throw new ErrorReglaNegocio(`El ticket ya esta en estado ${datos.estado}.`);
      }
    } else {
      MaquinaEstadosTicket.validarTransicion(ticket.estado, datos.estado);

      // Resolver exige responsable: si no, nadie responde por la solucion.
      // Forzando se admite, porque el superadministrador cierra tickets
      // huerfanos precisamente cuando ya no hay a quien asignarlos.
      if (datos.estado === EstadoTicket.RESUELTO && !ticket.agenteAsignadoId) {
        throw new ErrorReglaNegocio(
          'El ticket debe tener un agente asignado antes de marcarse como resuelto.',
        );
      }
    }

    const ahora = new Date();
    const cambios: DatosActualizarTicket = { estado: datos.estado };

    switch (datos.estado) {
      case EstadoTicket.RESUELTO:
        // Solo se sella el hecho observado. El incumplimiento de SLA se deduce
        // luego comparando esta marca con el plazo derivado de la politica.
        cambios.resueltoEn = ahora;
        break;

      case EstadoTicket.CERRADO:
        cambios.cerradoEn = ahora;
        break;

      case EstadoTicket.EN_PROGRESO:
        // Reapertura: se limpian los sellos de cierre para que el ticket no
        // aparezca como resuelto en las metricas.
        if (MaquinaEstadosTicket.esFinal(ticket.estado)) {
          cambios.resueltoEn = null;
          cambios.cerradoEn = null;
        }
        break;

      default:
        break;
    }

    const esReapertura =
      MaquinaEstadosTicket.esFinal(ticket.estado) &&
      MaquinaEstadosTicket.esActivo(datos.estado);

    const historial: DatosHistorial[] = [
      {
        ticketId: id,
        accion: esReapertura
          ? AccionHistorial.REAPERTURA
          : AccionHistorial.CAMBIO_ESTADO,
        usuarioId: solicitante.id,
        campo: 'estado',
        valorAnterior: ticket.estado,
        valorNuevo: datos.estado,
        // Que el cambio fue forzado se deja siempre por escrito: sin esa marca,
        // el historial mostraria una transicion imposible sin explicacion.
        descripcion: forzado
          ? `[FORZADO por superadministrador] ${datos.motivo ?? 'Sin motivo indicado.'}`
          : datos.motivo,
      },
    ];

    return this.repositorio.actualizar(id, cambios, historial);
  }

  /** Asigna o reasigna el ticket a un agente. */
  async asignar(
    id: string,
    datos: AsignarTicketDto,
    solicitante: UsuarioAutenticado,
  ): Promise<Ticket> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarEscritura(solicitante, ticket);
    PoliticaAccesoTicket.validarReasignacion(solicitante, datos.agenteAsignadoId);

    if (ticket.agenteAsignadoId === datos.agenteAsignadoId) {
      throw new ErrorReglaNegocio('El ticket ya esta asignado a esa persona.');
    }

    if (MaquinaEstadosTicket.esFinal(ticket.estado)) {
      throw new ErrorReglaNegocio(
        `No se puede reasignar un ticket en estado ${ticket.estado}.`,
      );
    }

    const agente = await this.validarAgente(datos.agenteAsignadoId);

    const cambios: DatosActualizarTicket = {
      agenteAsignadoId: datos.agenteAsignadoId,
    };

    // Tomar un ticket recien abierto lo pone en curso: refleja la realidad sin
    // exigir dos peticiones seguidas.
    if (ticket.estado === EstadoTicket.ABIERTO) {
      cambios.estado = EstadoTicket.EN_PROGRESO;
    }

    const historial: DatosHistorial[] = [
      {
        ticketId: id,
        accion: AccionHistorial.REASIGNACION,
        usuarioId: solicitante.id,
        campo: 'agenteAsignadoId',
        valorAnterior: ticket.agenteAsignado?.nombreCompleto ?? 'Sin asignar',
        valorNuevo: agente.nombreCompleto,
      },
    ];

    if (cambios.estado) {
      historial.push({
        ticketId: id,
        accion: AccionHistorial.CAMBIO_ESTADO,
        usuarioId: solicitante.id,
        campo: 'estado',
        valorAnterior: ticket.estado,
        valorNuevo: cambios.estado,
        descripcion: 'Cambio automatico al tomar el ticket.',
      });
    }

    const actualizado = await this.repositorio.actualizar(id, cambios, historial);

    // Aviso al agente, dentro de la aplicacion. No se espera el resultado ni se
    // deja que un fallo deshaga la asignacion, que ya esta confirmada.
    if (datos.agenteAsignadoId !== solicitante.id) {
      void this.notificaciones.notificarAsignacion(
        datos.agenteAsignadoId,
        id,
        ticket.folio,
        ticket.asunto,
      );
    }

    return actualizado;
  }

  // -------------------------------------------------------------------------
  // Comentarios e historial
  // -------------------------------------------------------------------------

  async comentar(
    id: string,
    datos: CrearComentarioDto,
    autor: UsuarioAutenticado,
  ): Promise<ComentarioTicket> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarLectura(autor, ticket);

    if (ticket.estado === EstadoTicket.CANCELADO) {
      throw new ErrorReglaNegocio(
        'No se pueden agregar comentarios a un ticket cancelado.',
      );
    }

    const esInterno = datos.esInterno ?? false;

    // Solo un comentario visible para el cliente cuenta como primera respuesta;
    // una nota interna no es atencion recibida.
    const marcarPrimeraRespuesta = !esInterno && ticket.primeraRespuestaEn === null;

    return this.repositorio.agregarComentario({
      ticketId: id,
      autorId: autor.id,
      cuerpo: datos.cuerpo,
      esInterno,
      marcarPrimeraRespuesta,
    });
  }

  async listarComentarios(
    id: string,
    solicitante: UsuarioAutenticado,
  ): Promise<ComentarioTicket[]> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarLectura(solicitante, ticket);

    return this.repositorio.listarComentarios(
      id,
      PoliticaAccesoTicket.puedeVerNotasInternas(solicitante),
    );
  }

  async listarHistorial(
    id: string,
    solicitante: UsuarioAutenticado,
  ): Promise<HistorialTicket[]> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarLectura(solicitante, ticket);

    return this.repositorio.listarHistorial(id);
  }

  // -------------------------------------------------------------------------
  // Items de factura reportados
  // -------------------------------------------------------------------------

  /**
   * Vincula al ticket los items facturados que presentan el problema.
   *
   * Los datos del producto llegan del cliente y se guardan tal como vienen, en
   * lugar de volver a consultarlos al ERP. Es deliberado: son el precio y la
   * descripcion QUE SE FACTURARON, y el catalogo del ERP cambia. Consultarlos de
   * nuevo mostraria el precio de hoy en un ticket de hace seis meses.
   *
   * La contrapartida es que un cliente malicioso podria enviar una descripcion
   * inventada. Se acepta porque quien llama ya esta autenticado y todo queda en
   * la auditoria; el numero de factura y el codigo de producto, que son lo que
   * identifica el reclamo, siempre se pueden contrastar contra el ERP.
   */
  async vincularItemsFactura(
    id: string,
    datos: VincularItemsFacturaDto,
    solicitante: UsuarioAutenticado,
  ): Promise<ItemFacturaTicket[]> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarEscritura(solicitante, ticket);

    if (
      MaquinaEstadosTicket.esFinal(ticket.estado) &&
      !PoliticaAccesoTicket.puedeForzar(solicitante)
    ) {
      throw new ErrorReglaNegocio(
        `No se pueden cambiar los items de un ticket en estado ${ticket.estado}. Reabrelo primero.`,
      );
    }

    this.validarItemsFactura(datos);

    return this.repositorio.reemplazarItemsFactura({
      ticketId: id,
      usuarioId: solicitante.id,
      ...this.aDatosFactura(datos),
    });
  }

  /**
   * Reglas sobre los articulos seleccionados de una factura.
   *
   * Vive aparte porque se aplica en dos entradas: al crear el ticket (la factura
   * viaja en el alta) y al cambiar la seleccion despues. Duplicarla dejaria una
   * de las dos vias sin proteger.
   */
  private validarItemsFactura(datos: VincularItemsFacturaDto): void {
    // No se puede intervenir mas unidades de las que se facturaron. Sin esto, un
    // error de tecleo produciria una garantia por 100 equipos cuando se
    // vendieron 2.
    for (const item of datos.items) {
      if (item.cantidadAfectada > item.cantidad) {
        throw new ErrorReglaNegocio(
          `El item ${item.codigoProducto} tiene ${item.cantidadAfectada} unidad(es) ` +
            `con problema, pero solo se facturaron ${item.cantidad}.`,
        );
      }
    }

    // Un mismo producto no puede venir dos veces: la restriccion unica de la
    // base lo impediria con un error opaco, asi que se explica antes.
    const codigos = datos.items.map((item) => item.codigoProducto);
    const repetido = codigos.find(
      (codigo, indice) => codigos.indexOf(codigo) !== indice,
    );

    if (repetido) {
      throw new ErrorReglaNegocio(
        `El item ${repetido} aparece dos veces. Indica la cantidad afectada en una sola linea.`,
      );
    }
  }

  async listarItemsFactura(
    id: string,
    solicitante: UsuarioAutenticado,
  ): Promise<ItemFacturaTicket[]> {
    const ticket = await this.obtenerOFallar(id);
    PoliticaAccesoTicket.validarLectura(solicitante, ticket);

    return this.repositorio.listarItemsFactura(id);
  }

  // -------------------------------------------------------------------------
  // Apoyo
  // -------------------------------------------------------------------------

  private async obtenerOFallar(id: string): Promise<TicketConRelaciones> {
    const ticket = await this.repositorio.buscarPorId(id);
    if (!ticket) {
      throw new ErrorRecursoNoEncontrado('el ticket', id);
    }
    return ticket;
  }

  /**
   * Construye una entrada de historial para un cambio de campo simple.
   * Evita repetir la misma estructura en cada comparacion de `actualizar`.
   */
  private entradaCambio(
    ticketId: string,
    usuarioId: string,
    campo: string,
    valorAnterior: string | null,
    valorNuevo: string | null,
  ): DatosHistorial {
    return {
      ticketId,
      accion: AccionHistorial.ACTUALIZACION_DATOS,
      usuarioId,
      campo,
      // Las columnas del historial son VarChar(255): se recorta para que un
      // asunto largo no aborte la transaccion completa.
      valorAnterior: valorAnterior?.slice(0, 255) ?? '(vacio)',
      valorNuevo: valorNuevo?.slice(0, 255) ?? '(vacio)',
    };
  }

  /** Verifica que el contacto exista y pertenezca al cliente del ticket. */
  private async validarContactoDelCliente(
    contactoId: string,
    clienteId: string,
  ): Promise<void> {
    const contacto = await this.contactos.obtenerPorId(contactoId);

    if (contacto.clienteId !== clienteId) {
      throw new ErrorReglaNegocio(
        'El contacto indicado no pertenece al cliente del ticket.',
      );
    }

    if (!contacto.activo) {
      throw new ErrorReglaNegocio('El contacto indicado esta dado de baja.');
    }
  }

  /** Verifica que el destinatario exista, este activo y pueda operar tickets. */
  private async validarAgente(agenteId: string) {
    const agente = await this.usuarios.buscarPorId(agenteId);

    if (!agente) {
      throw new ErrorRecursoNoEncontrado('el agente', agenteId);
    }

    if (!agente.activo) {
      throw new ErrorReglaNegocio(
        'No se pueden asignar tickets a un usuario desactivado.',
      );
    }

    // AGENTE y ADMINISTRADOR atienden tickets; se valida de forma explicita
    // para que agregar un rol futuro sin permiso operativo falle aqui y no en
    // silencio.
    const rolesOperativos: Rol[] = [Rol.AGENTE, Rol.ADMINISTRADOR];
    if (!rolesOperativos.includes(agente.rol)) {
      throw new ErrorReglaNegocio('El usuario indicado no puede atender tickets.');
    }

    return agente;
  }

  /**
   * Agrega los atributos derivados. El SLA se calcula aqui, a partir del ticket
   * y de su politica: no se lee de ninguna columna.
   */
  private enriquecer(ticket: TicketConRelaciones): TicketDetallado {
    return {
      ...ticket,
      sla: CalculadorSla.calcular(ticket, ticket.politicaSla),
      transicionesDisponibles: MaquinaEstadosTicket.transicionesDisponibles(
        ticket.estado,
      ),
    };
  }
}
