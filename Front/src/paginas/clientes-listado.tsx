import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AvisoError,
  Cargando,
  Modal,
  Paginacion,
  SinResultados,
} from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, api } from '@/servicios/cliente-api';
import type { Ciudad, Cliente, Sucursal } from '@/tipos/api';

export function PaginaClientesListado() {
  const [busqueda, setBusqueda] = useState('');
  const [sucursalId, setSucursalId] = useState('');
  const [pagina, setPagina] = useState(1);
  const [mostrarNuevo, setMostrarNuevo] = useState(false);

  const consulta = usarConsulta(
    () =>
      api.listar<Cliente>('/clientes', {
        busqueda: busqueda || undefined,
        // La sucursal se filtra por su clave foranea, no por texto: es la
        // ventaja de tenerla en un catalogo.
        sucursalId: sucursalId || undefined,
        pagina,
        limite: 20,
      }),
    [busqueda, sucursalId, pagina],
  );

  const sucursales = usarConsulta(
    () => api.obtener<Sucursal[]>('/catalogos/sucursales'),
    [],
  );

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 16 }}>
        <h1>Clientes</h1>
        {/* Disponible para cualquier rol: quien atiende un ticket suele ser el
            primero en descubrir que la empresa que llama no esta registrada. */}
        <button
          type="button"
          className="boton-primario"
          onClick={() => setMostrarNuevo(true)}
        >
          Nuevo cliente
        </button>
      </div>

      <div className="tarjeta tarjeta-cuerpo" style={{ marginBottom: 14 }}>
        <div
          className="rejilla"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}
        >
          <div>
            <label htmlFor="c-busqueda">Buscar</label>
            <input
              id="c-busqueda"
              type="search"
              value={busqueda}
              onChange={(evento) => {
                setBusqueda(evento.target.value);
                setPagina(1);
              }}
              placeholder="Razon social, identificacion, ciudad o sucursal"
            />
          </div>

          <div>
            <label htmlFor="c-sucursal">Sucursal</label>
            <select
              id="c-sucursal"
              value={sucursalId}
              onChange={(evento) => {
                setSucursalId(evento.target.value);
                setPagina(1);
              }}
            >
              <option value="">Todas</option>
              {(sucursales.datos ?? []).map((sucursal) => (
                <option key={sucursal.id} value={sucursal.id}>
                  {sucursal.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="tarjeta">
        {consulta.cargando && !consulta.datos ? (
          <Cargando />
        ) : consulta.error ? (
          <AvisoError mensaje={consulta.error.mensaje} alReintentar={consulta.recargar} />
        ) : !consulta.datos || consulta.datos.datos.length === 0 ? (
          <SinResultados mensaje="No hay clientes que coincidan con la busqueda." />
        ) : (
          <>
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Razon social</th>
                    <th>Identificacion</th>
                    <th>Ciudad</th>
                    <th>Sucursal</th>
                    <th>Ejecutivo</th>
                    <th style={{ textAlign: 'right' }}>Contactos</th>
                    <th style={{ textAlign: 'right' }}>Tickets</th>
                  </tr>
                </thead>
                <tbody>
                  {consulta.datos.datos.map((cliente) => (
                    <tr key={cliente.id}>
                      <td>
                        <Link to={`/clientes/${cliente.id}`}>{cliente.razonSocial}</Link>
                        {cliente.correo && (
                          <div className="texto-tenue">{cliente.correo}</div>
                        )}
                      </td>
                      <td className="texto-mono texto-suave">
                        {cliente.identificacion ?? '—'}
                      </td>
                      {/* Ciudad y sucursal llegan resueltas desde el catalogo. */}
                      <td className="texto-suave">{cliente.ciudad?.nombre ?? '—'}</td>
                      <td className="texto-suave">
                        {cliente.sucursal?.nombre ?? '—'}
                      </td>
                      <td className="texto-suave">
                        {cliente.ejecutivoCuenta?.nombreCompleto ?? '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>{cliente._count.contactos}</td>
                      <td style={{ textAlign: 'right' }}>{cliente._count.tickets}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Paginacion meta={consulta.datos.meta} alCambiar={setPagina} />
          </>
        )}
      </div>

      {mostrarNuevo && (
        <FormularioNuevoCliente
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

/** Alta de cliente. La ciudad se elige del catalogo, no se escribe. */
function FormularioNuevoCliente({
  alCerrar,
  alGuardar,
}: {
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const [razonSocial, setRazonSocial] = useState('');
  const [identificacion, setIdentificacion] = useState('');
  const [correo, setCorreo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [direccion, setDireccion] = useState('');
  const [ciudadId, setCiudadId] = useState('');
  const [sucursalId, setSucursalId] = useState('');

  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  const ciudades = usarConsulta(() => api.obtener<Ciudad[]>('/catalogos/ciudades'), []);

  /**
   * Sucursales de la ciudad elegida, y todas si no se eligio ninguna.
   *
   * No se obliga a que la sucursal este en la ciudad del cliente: uno de Milagro
   * puede atenderse desde Guayaquil. Filtrar por ciudad es solo una ayuda para
   * encontrarla antes, no una restriccion.
   */
  const sucursales = usarConsulta(
    () =>
      api.obtener<Sucursal[]>('/catalogos/sucursales', {
        ciudadId: ciudadId || undefined,
      }),
    [ciudadId],
  );

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      await api.crear<Cliente>('/clientes', {
        razonSocial,
        ...(identificacion && { identificacion }),
        ...(correo && { correo }),
        ...(telefono && { telefono }),
        ...(direccion && { direccion }),
        ...(ciudadId && { ciudadId }),
        ...(sucursalId && { sucursalId }),
      });

      alGuardar();
    } catch (fallo) {
      setError(
        fallo instanceof ErrorApi
          ? fallo
          : new ErrorApi('ERROR_RED', 'No se pudo crear el cliente.', 0),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nuevo cliente" alCerrar={alCerrar}>
      <form onSubmit={manejarEnvio}>
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="cl-razon">Razon social *</label>
          <input
            id="cl-razon"
            value={razonSocial}
            onChange={(evento) => setRazonSocial(evento.target.value)}
            minLength={2}
            maxLength={200}
            required
            autoFocus
          />
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}
        >
          <div>
            <label htmlFor="cl-ident">Identificacion fiscal</label>
            <input
              id="cl-ident"
              value={identificacion}
              onChange={(evento) => setIdentificacion(evento.target.value)}
              placeholder="RFC, NIT, CUIT..."
              maxLength={30}
            />
          </div>

          <div>
            <label htmlFor="cl-correo">Correo</label>
            <input
              id="cl-correo"
              type="email"
              value={correo}
              onChange={(evento) => setCorreo(evento.target.value)}
            />
          </div>
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}
        >
          <div>
            <label htmlFor="cl-ciudad">Ciudad</label>
            <select
              id="cl-ciudad"
              value={ciudadId}
              onChange={(evento) => {
                setCiudadId(evento.target.value);
                // Cambiar de ciudad reinicia la sucursal: la elegida podria no
                // estar en la lista filtrada de la ciudad nueva.
                setSucursalId('');
              }}
            >
              <option value="">Selecciona una ciudad</option>
              {(ciudades.datos ?? []).map((ciudad) => (
                <option key={ciudad.id} value={ciudad.id}>
                  {ciudad.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cl-sucursal">Sucursal que lo atiende</label>
            <select
              id="cl-sucursal"
              value={sucursalId}
              onChange={(evento) => setSucursalId(evento.target.value)}
            >
              <option value="">Selecciona una sucursal</option>
              {(sucursales.datos ?? []).map((sucursal) => (
                <option key={sucursal.id} value={sucursal.id}>
                  {sucursal.nombre}
                  {/* Se indica la ciudad cuando no coincide con la del cliente,
                      para que se vea que se atiende desde otra plaza. */}
                  {ciudadId && sucursal.ciudadId !== ciudadId
                    ? ` (${sucursal.ciudad.nombre})`
                    : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}
        >
          <div>
            <label htmlFor="cl-telefono">Telefono</label>
            <input
              id="cl-telefono"
              value={telefono}
              onChange={(evento) => setTelefono(evento.target.value)}
              placeholder="+52 81 1234 5678"
            />
          </div>

          <div>
            <label htmlFor="cl-direccion">Direccion</label>
            <input
              id="cl-direccion"
              value={direccion}
              onChange={(evento) => setDireccion(evento.target.value)}
            />
          </div>
        </div>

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
            {enviando ? 'Guardando...' : 'Crear cliente'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
