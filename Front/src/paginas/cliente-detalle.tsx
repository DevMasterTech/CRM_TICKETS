import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AvisoError,
  Cargando,
  EtiquetaEstado,
  EtiquetaPrioridad,
  Modal,
  SinResultados,
} from '@/componentes/comunes';
import { ConfirmarEliminar } from '@/componentes/confirmar-eliminar';
import { FormularioCliente } from '@/componentes/formulario-cliente';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type { Cliente, Contacto, Ticket } from '@/tipos/api';
import { formatearFecha, formatearFolio } from '@/utilidades/formato';

/** Ficha del cliente: datos, contactos y sus tickets. */
export function PaginaClienteDetalle() {
  const { id = '' } = useParams();
  const { tieneRol } = useAutenticacion();

  /**
   * Contacto en edicion. `null` cierra el formulario; 'nuevo' lo abre en
   * blanco; un contacto lo abre con sus datos cargados.
   */
  const [enFormulario, setEnFormulario] = useState<Contacto | 'nuevo' | null>(null);

  /** Formulario de edicion del propio cliente abierto. */
  const [editando, setEditando] = useState(false);

  /** Confirmacion de baja abierta. */
  const [eliminando, setEliminando] = useState(false);

  /** Contacto pendiente de eliminar, o null. */
  const [porEliminar, setPorEliminar] = useState<Contacto | null>(null);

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

      <div className="fila-espaciada" style={{ margin: '10px 0 18px' }}>
        <div>
          <h1>{datos.razonSocial}</h1>
          <p className="texto-tenue" style={{ margin: '2px 0 0' }}>
            {datos.ciudad?.nombre ?? 'Sin ciudad registrada'}
            {datos.sucursal ? ` · Sucursal ${datos.sucursal.nombre}` : ''}
            {' · '}
            Cliente desde {formatearFecha(datos.creadoEn)}
          </p>
        </div>

        <div className="fila">
          {/* Editar esta disponible para cualquier rol, igual que el alta: quien
              atiende la llamada es quien descubre que un dato esta mal. La baja
              queda reservada al administrador, porque afecta al historico. */}
          <button
            type="button"
            className="boton-secundario"
            onClick={() => setEditando(true)}
          >
            Editar cliente
          </button>

          {tieneRol('ADMINISTRADOR') && (
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setEliminando(true)}
              style={{ color: 'var(--color-peligro)' }}
            >
              Dar de baja
            </button>
          )}
        </div>
      </div>

      <div
        className="rejilla"
        style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)' }}
      >
        <div>
          {/* --- Contactos --- */}
          <div className="tarjeta" style={{ marginBottom: 16 }}>
            <div className="tarjeta-titulo fila-espaciada">
              <span>Contactos ({datos._count.contactos})</span>
              <button
                type="button"
                className="boton-secundario"
                onClick={() => setEnFormulario('nuevo')}
              >
                Agregar contacto
              </button>
            </div>

            <div className="tarjeta-cuerpo" style={{ paddingBottom: 0 }}>
              <p className="texto-tenue" style={{ margin: 0 }}>
                Personas dentro de {datos.razonSocial} que reportan las solicitudes.
                Al crear un ticket se elige quien llamó, para saber a quien responder.
              </p>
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
                      <th>Teléfono</th>
                      <th />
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
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="boton-texto"
                            onClick={() => setEnFormulario(contacto)}
                          >
                            Editar
                          </button>
                          {tieneRol('ADMINISTRADOR') && (
                            <button
                              type="button"
                              className="boton-texto"
                              onClick={() => setPorEliminar(contacto)}
                              style={{ color: 'var(--color-peligro)' }}
                            >
                              Eliminar
                            </button>
                          )}
                        </td>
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
            <Campo etiqueta="Identificación fiscal" valor={datos.identificacion} mono />
            <Campo etiqueta="Correo" valor={datos.correo} />
            <Campo etiqueta="Teléfono" valor={datos.telefono} />
            <Campo etiqueta="Dirección" valor={datos.direccion} />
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

      {enFormulario && (
        <FormularioContacto
          cliente={datos}
          contacto={enFormulario === 'nuevo' ? null : enFormulario}
          alCerrar={() => setEnFormulario(null)}
          alGuardar={() => {
            setEnFormulario(null);
            contactos.recargar();
            // El contador de contactos vive en la ficha del cliente.
            cliente.recargar();
          }}
        />
      )}

      {editando && (
        // Mismo formulario que el alta: las validaciones no se duplican.
        <FormularioCliente
          cliente={datos}
          alCerrar={() => setEditando(false)}
          alGuardar={() => {
            setEditando(false);
            cliente.recargar();
          }}
        />
      )}

      {eliminando && (
        <ConfirmarEliminar
          titulo="Dar de baja el cliente"
          nombre={datos.razonSocial}
          advertencia={
            datos._count.tickets > 0
              ? `Tiene ${datos._count.tickets} ticket(s). Si alguno está sin cerrar, la ` +
                'baja se rechazará: ciérralos o cancélalos primero.'
              : undefined
          }
          textoBoton="dar de baja"
          alConfirmar={() => api.eliminar(`/clientes/${datos.id}`)}
          alCerrar={() => setEliminando(false)}
        />
      )}

      {porEliminar && (
        <ConfirmarEliminar
          titulo="Eliminar el contacto"
          nombre={porEliminar.nombreCompleto}
          advertencia="Si tiene tickets sin cerrar, la baja se rechazará."
          alConfirmar={async () => {
            await api.eliminar(`/contactos/${porEliminar.id}`);
            contactos.recargar();
            // El contador de contactos vive en la ficha del cliente.
            cliente.recargar();
          }}
          alCerrar={() => setPorEliminar(null)}
        />
      )}
    </div>
  );
}

/**
 * Alta y edicion de contacto en el mismo formulario: los campos son los
 * mismos y separarlos duplicaria las validaciones.
 */
function FormularioContacto({
  cliente,
  contacto,
  alCerrar,
  alGuardar,
}: {
  cliente: Cliente;
  contacto: Contacto | null;
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const editando = contacto !== null;

  const [nombreCompleto, setNombreCompleto] = useState(contacto?.nombreCompleto ?? '');
  const [cargo, setCargo] = useState(contacto?.cargo ?? '');
  const [correo, setCorreo] = useState(contacto?.correo ?? '');
  // En un contacto nuevo se arranca con el telefono del cliente: casi siempre
  // es el mismo numero y solo cambia la extension.
  const [telefono, setTelefono] = useState(
    contacto?.telefono ?? cliente.telefono ?? '',
  );
  const [esPrincipal, setEsPrincipal] = useState(contacto?.esPrincipal ?? false);

  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    // Los opcionales se envian como null al editar para poder vaciarlos; al
    // crear se omiten, que es lo que espera el DTO.
    const cuerpo = {
      nombreCompleto,
      cargo: cargo || (editando ? null : undefined),
      correo: correo || (editando ? null : undefined),
      telefono: telefono || (editando ? null : undefined),
      esPrincipal,
    };

    try {
      if (editando) {
        await api.modificar<Contacto>(`/contactos/${contacto.id}`, cuerpo);
      } else {
        await api.crear<Contacto>('/contactos', { ...cuerpo, clienteId: cliente.id });
      }

      alGuardar();
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      titulo={editando ? 'Editar contacto' : 'Nuevo contacto'}
      alCerrar={alCerrar}
    >
      <form onSubmit={manejarEnvio}>
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="co-nombre">Nombre completo *</label>
          <input
            id="co-nombre"
            value={nombreCompleto}
            onChange={(evento) => setNombreCompleto(evento.target.value)}
            placeholder="Juan Perez"
            minLength={3}
            maxLength={150}
            required
            autoFocus
          />
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}
        >
          <div>
            <label htmlFor="co-cargo">Cargo</label>
            <input
              id="co-cargo"
              value={cargo}
              onChange={(evento) => setCargo(evento.target.value)}
              placeholder="Jefe de bodega"
              maxLength={120}
            />
          </div>

          <div>
            <label htmlFor="co-telefono">Teléfono</label>
            <input
              id="co-telefono"
              value={telefono}
              onChange={(evento) => setTelefono(evento.target.value.replace(/\D/g, ''))}
              placeholder="0991234567"
              inputMode="numeric"
              pattern="\d{7,15}"
              maxLength={15}
              title="Solo números, entre 7 y 15 dígitos."
            />
          </div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="co-correo">Correo</label>
          <input
            id="co-correo"
            type="email"
            value={correo}
            onChange={(evento) => setCorreo(evento.target.value)}
            placeholder="juan.perez@empresa.com"
          />
        </div>

        <label
          htmlFor="co-principal"
          className="fila"
          style={{ gap: 8, marginBottom: 14, cursor: 'pointer' }}
        >
          <input
            id="co-principal"
            type="checkbox"
            checked={esPrincipal}
            onChange={(evento) => setEsPrincipal(evento.target.checked)}
            style={{ width: 'auto', margin: 0 }}
          />
          <span>
            Contacto principal
            <span className="texto-tenue" style={{ marginLeft: 6 }}>
              (solo puede haber uno; se desmarca el anterior)
            </span>
          </span>
        </label>

        {error && (
          <div style={{ marginBottom: 14 }}>
            <AvisoError mensaje={error.mensaje} detalles={error.detalles} />
          </div>
        )}

        <div className="fila" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="boton-secundario" onClick={alCerrar}>
            Cancelar
          </button>
          <button type="submit" className="boton-primario" disabled={enviando}>
            {enviando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Crear contacto'}
          </button>
        </div>
      </form>
    </Modal>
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
