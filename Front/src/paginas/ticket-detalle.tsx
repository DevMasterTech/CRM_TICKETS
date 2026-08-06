import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AvisoError,
  Cargando,
  EtiquetaEstado,
  EtiquetaPrioridad,
  IndicadorSla,
} from '@/componentes/comunes';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type {
  Comentario,
  ItemFacturaTicket,
  EntradaHistorial,
  EstadoTicket,
  Ticket,
  Usuario,
} from '@/tipos/api';
import {
  ESTADOS_DISPONIBLES,
  etiquetaEstado,
  formatearDuracion,
  codigoLegible,
  formatearFecha,
  formatearFechaHora,
  formatearFolio,
  humanizar,
} from '@/utilidades/formato';

type Pestana = 'comentarios' | 'historial';

export function PaginaTicketDetalle() {
  const { id = '' } = useParams();
  const { usuario, tieneRol } = useAutenticacion();

  const [pestana, setPestana] = useState<Pestana>('comentarios');
  const [accionError, setAccionError] = useState<ErrorApi | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  /** Copia el enlace de consulta completo, no solo el codigo. */
  async function copiarCodigo(codigo: string) {
    const enlace = `${window.location.origin}/seguimiento/${codigo}`;

    try {
      await navigator.clipboard.writeText(enlace);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // El portapapeles exige permiso y contexto seguro; si falla, el codigo
      // sigue a la vista para copiarlo a mano.
    }
  }

  const ticket = usarConsulta(() => api.obtener<Ticket>(`/tickets/${id}`), [id]);
  const comentarios = usarConsulta(
    () => api.obtener<Comentario[]>(`/tickets/${id}/comentarios`),
    [id],
  );
  const historial = usarConsulta(
    () => api.obtener<EntradaHistorial[]>(`/tickets/${id}/historial`),
    [id],
  );

  // Solo quien puede reasignar necesita la lista de agentes.
  const agentes = usarConsulta(
    () =>
      tieneRol('ADMINISTRADOR')
        ? api.listar<Usuario>('/usuarios', { activo: 'true', limite: 100 })
        : Promise.resolve({
            datos: [],
            meta: {
              total: 0,
              pagina: 1,
              limite: 0,
              totalPaginas: 0,
              tieneSiguiente: false,
              tieneAnterior: false,
            },
          }),
    [tieneRol('ADMINISTRADOR')],
  );

  /** Ejecuta una accion y refresca ticket e historial si sale bien. */
  async function ejecutar(accion: () => Promise<unknown>) {
    setAccionError(null);
    setProcesando(true);

    try {
      await accion();
      ticket.recargar();
      historial.recargar();
      comentarios.recargar();
    } catch (fallo) {
      setAccionError(aErrorApi(fallo));
    } finally {
      setProcesando(false);
    }
  }

  if (ticket.cargando && !ticket.datos) return <Cargando />;

  if (ticket.error) {
    return (
      <div>
        <Link to="/tickets" className="boton-texto" style={{ paddingLeft: 0 }}>
          ← Volver a tickets
        </Link>
        <div style={{ marginTop: 12 }}>
          <AvisoError mensaje={ticket.error.mensaje} alReintentar={ticket.recargar} />
        </div>
      </div>
    );
  }

  const datos = ticket.datos;
  if (!datos) return null;

  return (
    <div>
      <Link to="/tickets" className="boton-texto" style={{ paddingLeft: 0 }}>
        ← Volver a tickets
      </Link>

      <div className="fila-espaciada" style={{ margin: '10px 0 18px' }}>
        <div>
          <div className="fila">
            <span className="texto-mono texto-tenue">{formatearFolio(datos.folio)}</span>
            <EtiquetaEstado estado={datos.estado} />
            <EtiquetaPrioridad prioridad={datos.prioridad} />
            <IndicadorSla
              incumplido={datos.sla.resolucionIncumplida}
              enRiesgo={datos.sla.enRiesgo}
            />
          </div>
          <h1 style={{ marginTop: 6 }}>{datos.asunto}</h1>
        </div>
      </div>

      {accionError && (
        <div style={{ marginBottom: 14 }}>
          <AvisoError mensaje={accionError.mensaje} detalles={accionError.detalles} />
        </div>
      )}

      <div
        className="rejilla"
        style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)' }}
      >
        {/* ------------------- Columna principal ------------------- */}
        <div>
          <div className="tarjeta" style={{ marginBottom: 16 }}>
            <div className="tarjeta-titulo">Descripción</div>
            <div className="tarjeta-cuerpo" style={{ whiteSpace: 'pre-wrap' }}>
              {datos.descripcion}
            </div>
          </div>

          {/* Items facturados sobre los que se reclama. Solo aparece si hay
              alguno: la mayoria de tickets no vienen de una factura. */}
          <SeccionItemsFactura ticketId={id} />

          <div className="tarjeta">
            <div
              className="fila"
              style={{ borderBottom: '1px solid var(--color-borde)', padding: '0 8px' }}
            >
              {(['comentarios', 'historial'] as Pestana[]).map((valor) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setPestana(valor)}
                  style={{
                    background: 'none',
                    border: 'none',
                    borderBottom:
                      pestana === valor
                        ? '2px solid var(--color-primario)'
                        : '2px solid transparent',
                    borderRadius: 0,
                    padding: '12px 10px',
                    color:
                      pestana === valor
                        ? 'var(--color-primario)'
                        : 'var(--color-texto-suave)',
                    fontWeight: pestana === valor ? 600 : 500,
                  }}
                >
                  {valor === 'comentarios'
                    ? `Comentarios (${datos._count.comentarios})`
                    : 'Historial'}
                </button>
              ))}
            </div>

            <div className="tarjeta-cuerpo">
              {pestana === 'comentarios' ? (
                <SeccionComentarios
                  ticketId={id}
                  comentarios={comentarios.datos ?? []}
                  cargando={comentarios.cargando}
                  deshabilitado={datos.estado === 'CANCELADO'}
                  alPublicar={(cuerpo, esInterno) =>
                    ejecutar(() =>
                      api.crear(`/tickets/${id}/comentarios`, { cuerpo, esInterno }),
                    )
                  }
                />
              ) : (
                <SeccionHistorial
                  entradas={historial.datos ?? []}
                  cargando={historial.cargando}
                />
              )}
            </div>
          </div>
        </div>

        {/* ------------------- Columna lateral ------------------- */}
        <div>
          {/* --- Acciones --- */}
          <div className="tarjeta" style={{ marginBottom: 16 }}>
            <div className="tarjeta-titulo">Acciones</div>
            <div className="tarjeta-cuerpo">
              <label htmlFor="a-estado">Cambiar estado</label>
              {datos.transicionesDisponibles.length === 0 ? (
                <p className="texto-tenue" style={{ margin: '0 0 12px' }}>
                  Este ticket esta en un estado terminal y no admite cambios.
                </p>
              ) : (
                <select
                  id="a-estado"
                  value=""
                  disabled={procesando}
                  onChange={(evento) => {
                    const destino = evento.target.value as EstadoTicket;
                    if (!destino) return;

                    void ejecutar(() =>
                      api.modificar(`/tickets/${id}/estado`, { estado: destino }),
                    );
                  }}
                  style={{ marginBottom: 14 }}
                >
                  <option value="">Selecciona un estado</option>
                  {/* Solo las transiciones que el backend permite desde el
                      estado actual; las calcula la maquina de estados. */}
                  {datos.transicionesDisponibles.map((estado) => (
                    <option key={estado} value={estado}>
                      {etiquetaEstado(estado).texto}
                    </option>
                  ))}
                </select>
              )}

              <label htmlFor="a-agente">Agente asignado</label>
              {tieneRol('ADMINISTRADOR') ? (
                <select
                  id="a-agente"
                  value={datos.agenteAsignadoId ?? ''}
                  disabled={procesando}
                  onChange={(evento) => {
                    const destino = evento.target.value;
                    if (!destino) return;

                    void ejecutar(() =>
                      api.modificar(`/tickets/${id}/asignar`, {
                        agenteAsignadoId: destino,
                      }),
                    );
                  }}
                >
                  <option value="">Sin asignar</option>
                  {(agentes.datos?.datos ?? []).map((agente) => (
                    <option key={agente.id} value={agente.id}>
                      {agente.nombreCompleto}
                    </option>
                  ))}
                </select>
              ) : (
                <div>
                  <p className="texto-suave" style={{ margin: '0 0 8px' }}>
                    {datos.agenteAsignado?.nombreCompleto ?? 'Sin asignar'}
                  </p>
                  {/* Un agente no puede asignar a otros, pero si tomar un
                      ticket libre. */}
                  {!datos.agenteAsignadoId && usuario && (
                    <button
                      type="button"
                      className="boton-secundario"
                      disabled={procesando}
                      onClick={() =>
                        void ejecutar(() =>
                          api.modificar(`/tickets/${id}/asignar`, {
                            agenteAsignadoId: usuario.id,
                          }),
                        )
                      }
                    >
                      Tomar este ticket
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* --- Acciones de gobierno: solo el superadministrador --- */}
          {usuario?.rol === 'SUPERADMIN' && (
            <div
              className="tarjeta"
              style={{ marginBottom: 16, borderColor: 'var(--color-alerta)' }}
            >
              <div
                className="tarjeta-titulo"
                style={{ color: 'var(--color-alerta)' }}
              >
                Forzar estado
              </div>
              <div className="tarjeta-cuerpo">
                <p className="texto-tenue" style={{ margin: '0 0 10px' }}>
                  Salta las reglas del ciclo de vida: permite reabrir un ticket
                  cancelado o cerrar uno sin agente. Queda marcado como forzado en
                  el historial.
                </p>

                <label htmlFor="a-forzar">Estado destino</label>
                <select
                  id="a-forzar"
                  value=""
                  disabled={procesando}
                  onChange={(evento) => {
                    const destino = evento.target.value as EstadoTicket;
                    if (!destino) return;

                    const motivo = window.prompt(
                      'Motivo del cambio forzado (queda en el historial):',
                    );

                    // Cancelar el dialogo aborta la operacion; una cadena vacia
                    // se acepta y el backend registra "sin motivo indicado".
                    if (motivo === null) return;

                    void ejecutar(() =>
                      api.modificar(`/tickets/${id}/estado`, {
                        estado: destino,
                        forzar: true,
                        ...(motivo && { motivo }),
                      }),
                    );
                  }}
                >
                  <option value="">Selecciona un estado</option>
                  {/* Todos los estados, no solo las transiciones validas: es
                      justamente el sentido de forzar. */}
                  {ESTADOS_DISPONIBLES.filter((estado) => estado !== datos.estado).map(
                    (estado) => (
                      <option key={estado} value={estado}>
                        {etiquetaEstado(estado).texto}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>
          )}

          {/* --- Codigo para el cliente --- */}
          <div className="tarjeta" style={{ marginBottom: 16 }}>
            <div className="tarjeta-titulo">Código para el cliente</div>
            <div className="tarjeta-cuerpo">
              <p className="texto-tenue" style={{ margin: '0 0 10px' }}>
                Con este código el cliente consulta el avance de su solicitud sin
                necesidad de una cuenta.
              </p>

              <div className="fila" style={{ gap: 8 }}>
                <code
                  className="texto-mono"
                  style={{
                    flex: 1,
                    padding: '9px 12px',
                    borderRadius: 'var(--radio-chico)',
                    background: 'var(--color-superficie-alt)',
                    border: '1px solid var(--color-borde-fuerte)',
                    fontSize: '1rem',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textAlign: 'center',
                  }}
                >
                  {codigoLegible(datos.codigoSeguimiento)}
                </code>
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => void copiarCodigo(datos.codigoSeguimiento)}
                  title="Copiar el enlace de consulta"
                >
                  {copiado ? 'Copiado' : 'Copiar'}
                </button>
              </div>

              <p className="texto-tenue" style={{ margin: '10px 0 0' }}>
                Se copia el enlace completo, listo para pegarlo en un correo o un
                mensaje.
              </p>
            </div>
          </div>

          {/* --- SLA derivado --- */}
          <div className="tarjeta" style={{ marginBottom: 16 }}>
            <div className="tarjeta-titulo">Acuerdo de nivel de servicio</div>
            <div className="tarjeta-cuerpo">
              <Dato
                etiqueta="Plazo de respuesta"
                valor={formatearFechaHora(datos.sla.vencimientoRespuesta)}
              />
              <Dato
                etiqueta="Primera respuesta"
                valor={
                  datos.primeraRespuestaEn
                    ? formatearFechaHora(datos.primeraRespuestaEn)
                    : 'Pendiente'
                }
                tono={datos.sla.respuestaIncumplida ? 'peligro' : undefined}
              />
              <Dato
                etiqueta="Plazo de resolución"
                valor={formatearFechaHora(datos.sla.vencimientoResolucion)}
              />
              <Dato
                etiqueta={
                  datos.sla.minutosRestantes !== null &&
                  datos.sla.minutosRestantes < 0
                    ? 'Vencido'
                    : 'Tiempo restante'
                }
                valor={formatearDuracion(datos.sla.minutosRestantes)}
                tono={datos.sla.resolucionIncumplida ? 'peligro' : undefined}
              />
              {datos.resueltoEn && (
                <Dato
                  etiqueta="Resuelto"
                  valor={formatearFechaHora(datos.resueltoEn)}
                />
              )}

              <p className="texto-tenue" style={{ margin: '10px 0 0' }}>
                Plazos de la politica vigente al crearse el ticket:{' '}
                {datos.politicaSla.minutosRespuesta} min de respuesta y{' '}
                {datos.politicaSla.minutosResolucion} min de resolucion.
              </p>
            </div>
          </div>

          {/* --- Datos del ticket --- */}
          <div className="tarjeta">
            <div className="tarjeta-titulo">Detalles</div>
            <div className="tarjeta-cuerpo">
              <Dato
                etiqueta="Cliente"
                valor={
                  <Link to={`/clientes/${datos.clienteId}`}>
                    {datos.cliente.razonSocial}
                  </Link>
                }
              />
              <Dato
                etiqueta="Contacto"
                valor={datos.contacto?.nombreCompleto ?? 'Sin contacto'}
              />
              <Dato etiqueta="Categoría" valor={datos.categoria?.nombre ?? 'Sin categoría'} />
              <Dato etiqueta="Canal" valor={humanizar(datos.canal)} />
              <Dato etiqueta="Registrado por" valor={datos.creadoPor.nombreCompleto} />
              <Dato etiqueta="Creado" valor={formatearFechaHora(datos.creadoEn)} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Par etiqueta/valor de las tarjetas laterales. */
function Dato({
  etiqueta,
  valor,
  tono,
}: {
  etiqueta: string;
  valor: React.ReactNode;
  tono?: 'peligro';
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="texto-tenue">{etiqueta}</div>
      <div
        style={{
          fontWeight: 500,
          color: tono === 'peligro' ? 'var(--color-peligro)' : undefined,
        }}
      >
        {valor}
      </div>
    </div>
  );
}

/** Lista de comentarios y formulario para publicar uno nuevo. */
function SeccionComentarios({
  comentarios,
  cargando,
  deshabilitado,
  alPublicar,
}: {
  ticketId: string;
  comentarios: Comentario[];
  cargando: boolean;
  deshabilitado: boolean;
  alPublicar: (cuerpo: string, esInterno: boolean) => Promise<void>;
}) {
  const [cuerpo, setCuerpo] = useState('');
  const [esInterno, setEsInterno] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function publicar(evento: React.FormEvent) {
    evento.preventDefault();
    if (!cuerpo.trim()) return;

    setEnviando(true);
    await alPublicar(cuerpo, esInterno);
    setEnviando(false);
    setCuerpo('');
  }

  return (
    <div>
      {!deshabilitado && (
        <form onSubmit={publicar} style={{ marginBottom: 18 }}>
          <textarea
            value={cuerpo}
            onChange={(evento) => setCuerpo(evento.target.value)}
            placeholder="Escribe un comentario..."
            style={{ minHeight: 76 }}
          />

          <div className="fila-espaciada" style={{ marginTop: 8 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                margin: 0,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={esInterno}
                onChange={(evento) => setEsInterno(evento.target.checked)}
                style={{ width: 'auto', margin: 0 }}
              />
              <span>Nota interna (no visible para el cliente)</span>
            </label>

            <button
              type="submit"
              className="boton-primario"
              disabled={enviando || !cuerpo.trim()}
            >
              {enviando ? 'Publicando...' : 'Publicar'}
            </button>
          </div>

          {!esInterno && (
            <p className="texto-tenue" style={{ margin: '8px 0 0' }}>
              El primer comentario visible para el cliente registra la primera
              respuesta del SLA. Una nota interna no cuenta.
            </p>
          )}
        </form>
      )}

      {cargando && comentarios.length === 0 ? (
        <p className="texto-tenue">Cargando comentarios...</p>
      ) : comentarios.length === 0 ? (
        <p className="texto-tenue">Todavia no hay comentarios.</p>
      ) : (
        <div>
          {comentarios.map((comentario) => (
            <div
              key={comentario.id}
              style={{
                padding: 12,
                marginBottom: 10,
                borderRadius: 'var(--radio-chico)',
                border: '1px solid var(--color-borde)',
                background: comentario.esInterno
                  ? 'var(--color-alerta-fondo)'
                  : 'var(--color-superficie-alt)',
              }}
            >
              <div className="fila-espaciada" style={{ marginBottom: 5 }}>
                <strong style={{ fontSize: '0.8125rem' }}>
                  {comentario.autor.nombreCompleto}
                </strong>
                <span className="fila">
                  {comentario.esInterno && (
                    <span className="etiqueta etiqueta-alerta">Nota interna</span>
                  )}
                  <span className="texto-tenue">
                    {formatearFechaHora(comentario.creadoEn)}
                  </span>
                </span>
              </div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{comentario.cuerpo}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Bitacora de auditoria del ticket. */
function SeccionHistorial({
  entradas,
  cargando,
}: {
  entradas: EntradaHistorial[];
  cargando: boolean;
}) {
  if (cargando && entradas.length === 0) {
    return <p className="texto-tenue">Cargando historial...</p>;
  }

  if (entradas.length === 0) {
    return <p className="texto-tenue">Sin movimientos registrados.</p>;
  }

  return (
    <div>
      {entradas.map((entrada) => (
        <div
          key={entrada.id}
          style={{
            display: 'flex',
            gap: 12,
            paddingBottom: 14,
            marginBottom: 14,
            borderBottom: '1px solid var(--color-borde)',
          }}
        >
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: 'var(--color-primario)',
              marginTop: 6,
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="fila-espaciada">
              <strong style={{ fontSize: '0.8125rem' }}>
                {humanizar(entrada.accion)}
              </strong>
              <span className="texto-tenue">
                {formatearFechaHora(entrada.creadoEn)}
              </span>
            </div>

            {entrada.valorAnterior && entrada.valorNuevo && (
              <div className="texto-suave" style={{ fontSize: '0.8125rem' }}>
                {entrada.campo}: <s>{entrada.valorAnterior}</s> →{' '}
                <strong>{entrada.valorNuevo}</strong>
              </div>
            )}

            {entrada.descripcion && (
              <div className="texto-suave" style={{ fontSize: '0.8125rem' }}>
                {entrada.descripcion}
              </div>
            )}

            <div className="texto-tenue">
              {entrada.usuario?.nombreCompleto ?? 'Sistema'}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Items facturados sobre los que se reclama en este ticket.
 *
 * Los datos que se muestran (descripción, cantidad, precio) son los del MOMENTO
 * de la venta y estan guardados en el CRM, no se piden al ERP: el catálogo
 * cambia y un ticket de hace seis meses debe seguir mostrando lo que se facturó
 * entonces. Además, así el ticket se lee completo aunque el ERP esté caído.
 */
function SeccionItemsFactura({ ticketId }: { ticketId: string }) {
  const consulta = usarConsulta(
    () => api.obtener<ItemFacturaTicket[]>(`/tickets/${ticketId}/items-factura`),
    [ticketId],
  );

  const items = consulta.datos ?? [];

  // Ni un cargador ni un aviso de error: es informacion complementaria y no
  // debe estorbar la lectura del ticket cuando no hay ninguna.
  if (items.length === 0) return null;

  // Un ticket puede reclamar items de mas de una factura.
  const porFactura = new Map<string, ItemFacturaTicket[]>();
  for (const item of items) {
    const grupo = porFactura.get(item.numeroFactura);
    if (grupo) grupo.push(item);
    else porFactura.set(item.numeroFactura, [item]);
  }

  return (
    <div className="tarjeta" style={{ marginBottom: 16 }}>
      <div className="tarjeta-titulo">
        Ítems facturados con problema ({items.length})
      </div>

      {[...porFactura.entries()].map(([numeroFactura, grupo]) => (
        <div key={numeroFactura}>
          <div
            className="tarjeta-cuerpo"
            style={{ paddingBottom: 0, paddingTop: 12 }}
          >
            <span className="texto-tenue">Factura </span>
            <Link
              to={`/facturas/${encodeURIComponent(numeroFactura)}?desde=${grupo[0].fechaFactura.slice(0, 10)}&hasta=${grupo[0].fechaFactura.slice(0, 10)}`}
              className="texto-mono"
            >
              {numeroFactura}
            </Link>
            <span className="texto-tenue">
              {' '}
              · {formatearFecha(grupo[0].fechaFactura)}
            </span>
          </div>

          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Descripción</th>
                  <th style={{ textAlign: 'right' }}>Afectadas</th>
                  <th style={{ textAlign: 'right' }}>Facturadas</th>
                  <th style={{ textAlign: 'right' }}>P. unitario</th>
                  <th>Problema</th>
                </tr>
              </thead>
              <tbody>
                {grupo.map((item) => (
                  <tr key={item.id}>
                    <td className="texto-mono">{item.codigoProducto}</td>
                    <td style={{ maxWidth: 280 }}>{item.descripcionProducto}</td>
                    <td style={{ textAlign: 'right', fontWeight: 600 }}>
                      {Number(item.cantidadAfectada)}
                    </td>
                    <td style={{ textAlign: 'right' }} className="texto-suave">
                      {Number(item.cantidad)}
                    </td>
                    <td style={{ textAlign: 'right' }} className="texto-suave">
                      {Number(item.precioUnitario).toFixed(2)}
                    </td>
                    <td className="texto-suave">
                      {item.detalleProblema ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
