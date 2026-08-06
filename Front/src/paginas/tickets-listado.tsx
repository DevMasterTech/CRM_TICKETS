import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AvisoError,
  Cargando,
  EtiquetaEstado,
  EtiquetaPrioridad,
  IndicadorSla,
  Paginacion,
  SinResultados,
} from '@/componentes/comunes';
import { FormularioNuevoTicket } from '@/paginas/ticket-nuevo';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { api } from '@/servicios/cliente-api';
import type { Categoria, Ticket } from '@/tipos/api';
import {
  ESTADOS_DISPONIBLES,
  PRIORIDADES_DISPONIBLES,
  codigoLegible,
  etiquetaEstado,
  etiquetaPrioridad,
  formatearDuracion,
  formatearFolio,
} from '@/utilidades/formato';

/** Filtros del listado. Se mantienen en el estado de la pagina. */
interface Filtros {
  busqueda: string;
  estado: string;
  prioridad: string;
  categoriaId: string;
  slaIncumplido: string;
  sinAsignar: string;
  pagina: number;
}

const FILTROS_INICIALES: Filtros = {
  busqueda: '',
  estado: '',
  prioridad: '',
  categoriaId: '',
  slaIncumplido: '',
  sinAsignar: '',
  pagina: 1,
};

export function PaginaTicketsListado() {
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES);
  const [mostrarNuevo, setMostrarNuevo] = useState(false);

  const consulta = usarConsulta(
    () =>
      api.listar<Ticket>('/tickets', {
        busqueda: filtros.busqueda || undefined,
        estado: filtros.estado || undefined,
        prioridad: filtros.prioridad || undefined,
        categoriaId: filtros.categoriaId || undefined,
        slaIncumplido: filtros.slaIncumplido || undefined,
        sinAsignar: filtros.sinAsignar || undefined,
        pagina: filtros.pagina,
        limite: 20,
        ordenarPor: 'creadoEn',
        direccion: 'desc',
      }),
    [
      filtros.busqueda,
      filtros.estado,
      filtros.prioridad,
      filtros.categoriaId,
      filtros.slaIncumplido,
      filtros.sinAsignar,
      filtros.pagina,
    ],
  );

  // Las categorias alimentan el selector; vienen del catalogo normalizado.
  const categorias = usarConsulta(
    () => api.obtener<Categoria[]>('/catalogos/categorias'),
    [],
  );

  /** Cambiar un filtro devuelve a la primera pagina. */
  function actualizar(campo: keyof Filtros, valor: string) {
    setFiltros((previo) => ({ ...previo, [campo]: valor, pagina: 1 }));
  }

  const hayFiltros =
    filtros.busqueda !== '' ||
    filtros.estado !== '' ||
    filtros.prioridad !== '' ||
    filtros.categoriaId !== '' ||
    filtros.slaIncumplido !== '' ||
    filtros.sinAsignar !== '';

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 16 }}>
        <h1>Tickets</h1>
        <button
          type="button"
          className="boton-primario"
          onClick={() => setMostrarNuevo(true)}
        >
          Nuevo ticket
        </button>
      </div>

      {/* --- Filtros, todos en una fila sobre la tabla --- */}
      <div className="tarjeta tarjeta-cuerpo" style={{ marginBottom: 14 }}>
        <div
          className="rejilla"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}
        >
          <div>
            <label htmlFor="f-busqueda">Buscar</label>
            <input
              id="f-busqueda"
              type="search"
              value={filtros.busqueda}
              onChange={(evento) => actualizar('busqueda', evento.target.value)}
              placeholder="Folio, asunto o cliente"
            />
          </div>

          <div>
            <label htmlFor="f-estado">Estado</label>
            <select
              id="f-estado"
              value={filtros.estado}
              onChange={(evento) => actualizar('estado', evento.target.value)}
            >
              <option value="">Todos</option>
              {ESTADOS_DISPONIBLES.map((estado) => (
                <option key={estado} value={estado}>
                  {etiquetaEstado(estado).texto}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="f-prioridad">Prioridad</label>
            <select
              id="f-prioridad"
              value={filtros.prioridad}
              onChange={(evento) => actualizar('prioridad', evento.target.value)}
            >
              <option value="">Todas</option>
              {PRIORIDADES_DISPONIBLES.map((prioridad) => (
                <option key={prioridad} value={prioridad}>
                  {etiquetaPrioridad(prioridad).texto}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="f-categoria">Categoría</label>
            <select
              id="f-categoria"
              value={filtros.categoriaId}
              onChange={(evento) => actualizar('categoriaId', evento.target.value)}
            >
              <option value="">Todas</option>
              {(categorias.datos ?? []).map((categoria) => (
                <option key={categoria.id} value={categoria.id}>
                  {categoria.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="f-sla">SLA</label>
            <select
              id="f-sla"
              value={filtros.slaIncumplido}
              onChange={(evento) => actualizar('slaIncumplido', evento.target.value)}
            >
              <option value="">Todos</option>
              <option value="true">Vencidos</option>
              <option value="false">En plazo</option>
            </select>
          </div>

          <div>
            <label htmlFor="f-asignacion">Asignación</label>
            <select
              id="f-asignacion"
              value={filtros.sinAsignar}
              onChange={(evento) => actualizar('sinAsignar', evento.target.value)}
            >
              <option value="">Todos</option>
              <option value="true">Sin asignar</option>
            </select>
          </div>
        </div>

        {hayFiltros && (
          <button
            type="button"
            className="boton-texto"
            style={{ marginTop: 10, paddingLeft: 0 }}
            onClick={() => setFiltros(FILTROS_INICIALES)}
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {/* --- Tabla --- */}
      <div className="tarjeta">
        {consulta.cargando && !consulta.datos ? (
          <Cargando />
        ) : consulta.error ? (
          <AvisoError mensaje={consulta.error.mensaje} alReintentar={consulta.recargar} />
        ) : !consulta.datos || consulta.datos.datos.length === 0 ? (
          <SinResultados
            mensaje={
              hayFiltros
                ? 'Ningún ticket coincide con los filtros aplicados.'
                : 'Todavía no hay tickets registrados.'
            }
          />
        ) : (
          <>
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Folio</th>
                    {/* El código para el cliente se muestra aquí y no solo en
                        la ficha: es lo que se dicta por teléfono, y tenerlo que
                        ir a buscar ticket por ticket llevaba a dar el folio por
                        error, que no sirve para consultar. */}
                    <th>Código del cliente</th>
                    <th>Asunto</th>
                    <th>Cliente</th>
                    <th>Estado</th>
                    <th>Prioridad</th>
                    <th>Agente</th>
                    <th>SLA</th>
                    <th>Plazo</th>
                  </tr>
                </thead>
                <tbody>
                  {consulta.datos.datos.map((ticket) => (
                    <tr key={ticket.id}>
                      <td>
                        <Link to={`/tickets/${ticket.id}`} className="texto-mono">
                          {formatearFolio(ticket.folio)}
                        </Link>
                      </td>
                      <td
                        className="texto-mono"
                        style={{ letterSpacing: '0.04em', whiteSpace: 'nowrap' }}
                        title="Este es el código que se le entrega al cliente para consultar su ticket."
                      >
                        {codigoLegible(ticket.codigoSeguimiento)}
                      </td>
                      <td style={{ maxWidth: 300 }}>
                        <Link to={`/tickets/${ticket.id}`} style={{ color: 'inherit' }}>
                          {ticket.asunto}
                        </Link>
                        {ticket.categoria && (
                          <div className="texto-tenue">{ticket.categoria.nombre}</div>
                        )}
                      </td>
                      <td className="texto-suave">{ticket.cliente.razonSocial}</td>
                      <td>
                        <EtiquetaEstado estado={ticket.estado} />
                      </td>
                      <td>
                        <EtiquetaPrioridad prioridad={ticket.prioridad} />
                      </td>
                      <td className="texto-suave">
                        {ticket.agenteAsignado?.nombreCompleto ?? (
                          <span className="texto-tenue">Sin asignar</span>
                        )}
                      </td>
                      <td>
                        <IndicadorSla
                          incumplido={ticket.sla.resolucionIncumplida}
                          enRiesgo={ticket.sla.enRiesgo}
                        />
                      </td>
                      <td className="texto-suave">
                        {formatearDuracion(ticket.sla.minutosRestantes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Paginacion
              meta={consulta.datos.meta}
              alCambiar={(pagina) => setFiltros((previo) => ({ ...previo, pagina }))}
            />
          </>
        )}
      </div>

      {mostrarNuevo && (
        <FormularioNuevoTicket
          alCerrar={() => setMostrarNuevo(false)}
          alGuardar={() => {
            setMostrarNuevo(false);
            consulta.recargar();
          }}
        />
      )}
    </div>
  );
}
