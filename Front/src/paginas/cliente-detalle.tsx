import { Link, useParams } from 'react-router-dom';
import {
  AvisoError,
  Cargando,
  EtiquetaEstado,
  EtiquetaPrioridad,
  SinResultados,
} from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { api } from '@/servicios/cliente-api';
import type { Cliente, Contacto, Ticket } from '@/tipos/api';
import { formatearFecha, formatearFolio } from '@/utilidades/formato';

/** Ficha del cliente: datos, contactos y sus tickets. */
export function PaginaClienteDetalle() {
  const { id = '' } = useParams();

  const cliente = usarConsulta(() => api.obtener<Cliente>(`/clientes/${id}`), [id]);

  const contactos = usarConsulta(
    () => api.listar<Contacto>('/contactos', { clienteId: id, limite: 50 }),
    [id],
  );

  const tickets = usarConsulta(
    () =>
      api.listar<Ticket>('/tickets', {
        clienteId: id,
        limite: 10,
        ordenarPor: 'creadoEn',
        direccion: 'desc',
      }),
    [id],
  );

  if (cliente.cargando && !cliente.datos) return <Cargando />;

  if (cliente.error) {
    return (
      <div>
        <Link to="/clientes" className="boton-texto" style={{ paddingLeft: 0 }}>
          ← Volver a clientes
        </Link>
        <div style={{ marginTop: 12 }}>
          <AvisoError mensaje={cliente.error.mensaje} alReintentar={cliente.recargar} />
        </div>
      </div>
    );
  }

  const datos = cliente.datos;
  if (!datos) return null;

  return (
    <div>
      <Link to="/clientes" className="boton-texto" style={{ paddingLeft: 0 }}>
        ← Volver a clientes
      </Link>

      <div style={{ margin: '10px 0 18px' }}>
        <h1>{datos.razonSocial}</h1>
        <p className="texto-tenue" style={{ margin: '2px 0 0' }}>
          {datos.ciudad?.nombre ?? 'Sin ciudad registrada'}
          {datos.sucursal ? ` · Sucursal ${datos.sucursal.nombre}` : ''}
          {' · '}
          Cliente desde {formatearFecha(datos.creadoEn)}
        </p>
      </div>

      <div
        className="rejilla"
        style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)' }}
      >
        <div>
          {/* --- Contactos --- */}
          <div className="tarjeta" style={{ marginBottom: 16 }}>
            <div className="tarjeta-titulo">
              Contactos ({datos._count.contactos})
            </div>

            {contactos.cargando && !contactos.datos ? (
              <Cargando />
            ) : !contactos.datos || contactos.datos.datos.length === 0 ? (
              <SinResultados mensaje="Este cliente no tiene contactos registrados." />
            ) : (
              <div className="tabla-contenedor">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Nombre</th>
                      <th>Cargo</th>
                      <th>Correo</th>
                      <th>Telefono</th>
                    </tr>
                  </thead>
                  <tbody>
                    {contactos.datos.datos.map((contacto) => (
                      <tr key={contacto.id}>
                        <td>
                          {contacto.nombreCompleto}
                          {contacto.esPrincipal && (
                            <span
                              className="etiqueta etiqueta-info"
                              style={{ marginLeft: 7 }}
                            >
                              Principal
                            </span>
                          )}
                        </td>
                        <td className="texto-suave">{contacto.cargo ?? '—'}</td>
                        <td className="texto-suave">{contacto.correo ?? '—'}</td>
                        <td className="texto-suave">{contacto.telefono ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* --- Tickets recientes --- */}
          <div className="tarjeta">
            <div className="tarjeta-titulo fila-espaciada">
              <span>Tickets recientes ({datos._count.tickets} en total)</span>
              <Link to={`/tickets?clienteId=${datos.id}`} className="texto-tenue">
                Ver todos
              </Link>
            </div>

            {tickets.cargando && !tickets.datos ? (
              <Cargando />
            ) : !tickets.datos || tickets.datos.datos.length === 0 ? (
              <SinResultados mensaje="Este cliente no tiene tickets." />
            ) : (
              <div className="tabla-contenedor">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Folio</th>
                      <th>Asunto</th>
                      <th>Estado</th>
                      <th>Prioridad</th>
                      <th>Creado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.datos.datos.map((ticket) => (
                      <tr key={ticket.id}>
                        <td>
                          <Link to={`/tickets/${ticket.id}`} className="texto-mono">
                            {formatearFolio(ticket.folio)}
                          </Link>
                        </td>
                        <td>{ticket.asunto}</td>
                        <td>
                          <EtiquetaEstado estado={ticket.estado} />
                        </td>
                        <td>
                          <EtiquetaPrioridad prioridad={ticket.prioridad} />
                        </td>
                        <td className="texto-suave">{formatearFecha(ticket.creadoEn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* --- Datos de la cuenta --- */}
        <div className="tarjeta">
          <div className="tarjeta-titulo">Datos de la cuenta</div>
          <div className="tarjeta-cuerpo">
            <Campo etiqueta="Identificacion fiscal" valor={datos.identificacion} mono />
            <Campo etiqueta="Correo" valor={datos.correo} />
            <Campo etiqueta="Telefono" valor={datos.telefono} />
            <Campo etiqueta="Direccion" valor={datos.direccion} />
            <Campo etiqueta="Ciudad" valor={datos.ciudad?.nombre ?? null} />
            <Campo
              etiqueta="Sucursal que lo atiende"
              valor={
                datos.sucursal
                  ? // Se indica la ciudad de la sucursal cuando no coincide con la
                    // del cliente: es informacion util, no ruido.
                    datos.sucursal.ciudadId === datos.ciudadId
                    ? datos.sucursal.nombre
                    : `${datos.sucursal.nombre} (${datos.sucursal.ciudad.nombre})`
                  : null
              }
            />
            <Campo
              etiqueta="Ejecutivo de cuenta"
              valor={datos.ejecutivoCuenta?.nombreCompleto ?? null}
            />

            {datos.notas && (
              <div style={{ marginTop: 14 }}>
                <div className="texto-tenue">Notas internas</div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{datos.notas}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Campo({
  etiqueta,
  valor,
  mono,
}: {
  etiqueta: string;
  valor: string | null;
  mono?: boolean;
}) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div className="texto-tenue">{etiqueta}</div>
      <div className={mono ? 'texto-mono' : undefined} style={{ fontWeight: 500 }}>
        {valor ?? '—'}
      </div>
    </div>
  );
}
