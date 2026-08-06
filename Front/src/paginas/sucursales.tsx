import { useState } from 'react';
import {
  AvisoError,
  Cargando,
  Modal,
  SinResultados,
} from '@/componentes/comunes';
import { ConfirmarEliminar } from '@/componentes/confirmar-eliminar';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type { Ciudad, Sucursal } from '@/tipos/api';

/**
 * Alta de ciudades y sucursales.
 *
 * El backend ya acepta esto desde ADMINISTRADOR hacia arriba (la jerarquia de
 * roles hace que el superadministrador tambien pase esa comprobacion), asi que
 * aqui solo falta la pantalla: sin ella, cada sucursal nueva habria que
 * cargarla a mano en la base de datos, lo que no escala segun la empresa vaya
 * abriendo puntos de atencion.
 */
export function PaginaSucursales() {
  const [mostrarCiudad, setMostrarCiudad] = useState(false);
  const [mostrarSucursal, setMostrarSucursal] = useState(false);

  /** Sucursal pendiente de cerrar, o null. */
  const [porCerrar, setPorCerrar] = useState<Sucursal | null>(null);

  const ciudades = usarConsulta(() => api.obtener<Ciudad[]>('/catalogos/ciudades'), []);

  // `todas: true` para ver tambien las cerradas: esta es la pantalla donde se
  // administran, y sin ellas no habria forma de reabrir una.
  const sucursales = usarConsulta(
    () => api.obtener<Sucursal[]>('/catalogos/sucursales'),
    [],
  );

  function recargarTodo() {
    ciudades.recargar();
    sucursales.recargar();
  }

  async function reabrir(id: string) {
    await api.modificar(`/catalogos/sucursales/${id}`, { activa: true });
    sucursales.recargar();
  }

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 16 }}>
        <h1>Ciudades y sucursales</h1>
        <div className="fila">
          <button
            type="button"
            className="boton-secundario"
            onClick={() => setMostrarCiudad(true)}
          >
            Nueva ciudad
          </button>
          <button
            type="button"
            className="boton-primario"
            onClick={() => setMostrarSucursal(true)}
          >
            Nueva sucursal
          </button>
        </div>
      </div>

      <div className="tarjeta">
        {sucursales.cargando && !sucursales.datos ? (
          <Cargando />
        ) : sucursales.error ? (
          <AvisoError
            mensaje={sucursales.error.mensaje}
            alReintentar={sucursales.recargar}
          />
        ) : !sucursales.datos || sucursales.datos.length === 0 ? (
          <SinResultados mensaje="Todavía no hay sucursales registradas." />
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Sucursal</th>
                  <th>Ciudad</th>
                  <th>Dirección</th>
                  <th>Teléfono</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sucursales.datos.map((sucursal) => (
                  <tr key={sucursal.id}>
                    <td>{sucursal.nombre}</td>
                    <td className="texto-suave">{sucursal.ciudad.nombre}</td>
                    <td className="texto-suave">{sucursal.direccion ?? '—'}</td>
                    <td className="texto-mono texto-suave">
                      {sucursal.telefono ?? '—'}
                    </td>
                    <td>
                      <span
                        className={`etiqueta etiqueta-${
                          sucursal.activa ? 'exito' : 'neutro'
                        }`}
                      >
                        {sucursal.activa ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {sucursal.activa ? (
                        <button
                          type="button"
                          className="boton-texto"
                          onClick={() => setPorCerrar(sucursal)}
                          style={{ color: 'var(--color-peligro)' }}
                        >
                          Cerrar
                        </button>
                      ) : (
                        // Reabrir no destruye nada, asi que no pide confirmacion.
                        <button
                          type="button"
                          className="boton-texto"
                          onClick={() =>
                            void reabrir(sucursal.id)
                          }
                        >
                          Reabrir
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

      {mostrarCiudad && (
        <FormularioNuevaCiudad
          alCerrar={() => setMostrarCiudad(false)}
          alGuardar={() => {
            setMostrarCiudad(false);
            recargarTodo();
          }}
        />
      )}

      {mostrarSucursal && (
        <FormularioNuevaSucursal
          ciudades={ciudades.datos ?? []}
          alCerrar={() => setMostrarSucursal(false)}
          alGuardar={() => {
            setMostrarSucursal(false);
            recargarTodo();
          }}
          alPedirNuevaCiudad={() => {
            setMostrarSucursal(false);
            setMostrarCiudad(true);
          }}
        />
      )}

      {porCerrar && (
        <ConfirmarEliminar
          titulo="Cerrar la sucursal"
          nombre={porCerrar.nombre}
          advertencia={
            'La sucursal no se borra: se marca como cerrada y deja de aparecer al ' +
            'registrar clientes. Si tiene clientes asignados, el cierre se rechazará.'
          }
          textoBoton="cerrar"
          alConfirmar={async () => {
            await api.eliminar(`/catalogos/sucursales/${porCerrar.id}`);
            sucursales.recargar();
          }}
          alCerrar={() => setPorCerrar(null)}
        />
      )}
    </div>
  );
}

/** Alta de ciudad. Solo el nombre: el resto (sucursales) se agrega despues. */
function FormularioNuevaCiudad({
  alCerrar,
  alGuardar,
}: {
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      await api.crear<Ciudad>('/catalogos/ciudades', { nombre });
      alGuardar();
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nueva ciudad" alCerrar={alCerrar} ancho={420}>
      <form onSubmit={manejarEnvio}>
        <div style={{ marginBottom: 14 }}>
          <label htmlFor="ciu-nombre">Nombre *</label>
          <input
            id="ciu-nombre"
            value={nombre}
            onChange={(evento) => setNombre(evento.target.value)}
            placeholder="Machala"
            minLength={2}
            maxLength={100}
            required
            autoFocus
          />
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
            {enviando ? 'Guardando...' : 'Crear ciudad'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Alta de sucursal. La direccion y el telefono son opcionales a proposito:
 * en la pagina de la empresa se cargan al pulsar el mapa y no siempre estan
 * disponibles al momento de dar de alta la sucursal. */
function FormularioNuevaSucursal({
  ciudades,
  alCerrar,
  alGuardar,
  alPedirNuevaCiudad,
}: {
  ciudades: Ciudad[];
  alCerrar: () => void;
  alGuardar: () => void;
  alPedirNuevaCiudad: () => void;
}) {
  const [nombre, setNombre] = useState('');
  const [ciudadId, setCiudadId] = useState('');
  const [direccion, setDireccion] = useState('');
  const [telefono, setTelefono] = useState('');

  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      await api.crear<Sucursal>('/catalogos/sucursales', {
        nombre,
        ciudadId,
        ...(direccion && { direccion }),
        ...(telefono && { telefono }),
      });

      alGuardar();
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nueva sucursal" alCerrar={alCerrar}>
      <form onSubmit={manejarEnvio}>
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="suc-nombre">Nombre *</label>
          <input
            id="suc-nombre"
            value={nombre}
            onChange={(evento) => setNombre(evento.target.value)}
            placeholder="MACHALA MATRIZ"
            minLength={2}
            maxLength={120}
            required
            autoFocus
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="suc-ciudad">Ciudad *</label>
          {ciudades.length === 0 ? (
            <div className="aviso" style={{ marginBottom: 8 }}>
              Todavia no hay ciudades registradas.{' '}
              <button
                type="button"
                className="boton-texto"
                onClick={alPedirNuevaCiudad}
              >
                Crear una ciudad primero
              </button>
            </div>
          ) : (
            <select
              id="suc-ciudad"
              value={ciudadId}
              onChange={(evento) => setCiudadId(evento.target.value)}
              required
            >
              <option value="">Selecciona una ciudad</option>
              {ciudades.map((ciudad) => (
                <option key={ciudad.id} value={ciudad.id}>
                  {ciudad.nombre}
                </option>
              ))}
            </select>
          )}
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}
        >
          <div>
            <label htmlFor="suc-telefono">Teléfono</label>
            <input
              id="suc-telefono"
              value={telefono}
              onChange={(evento) => setTelefono(evento.target.value)}
              placeholder="04 123 4567"
            />
          </div>

          <div>
            <label htmlFor="suc-direccion">Dirección</label>
            <input
              id="suc-direccion"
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
          <button
            type="submit"
            className="boton-primario"
            disabled={enviando || ciudades.length === 0}
          >
            {enviando ? 'Guardando...' : 'Crear sucursal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
