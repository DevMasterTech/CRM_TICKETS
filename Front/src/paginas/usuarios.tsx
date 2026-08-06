import { useState } from 'react';
import {
  AvisoError,
  Cargando,
  Modal,
  Paginacion,
  SinResultados,
} from '@/componentes/comunes';
import { ConfirmarEliminar } from '@/componentes/confirmar-eliminar';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type { Rol, RendimientoAgente, Usuario } from '@/tipos/api';
import { etiquetaRol, formatearFechaHora, formatearHoras } from '@/utilidades/formato';

/**
 * Administracion de usuarios y rendimiento del equipo.
 *
 * Toda la pagina es visible desde ADMINISTRADOR hacia arriba (el
 * superadministrador tambien pasa esa comprobacion por la jerarquia de
 * roles); el alta y la baja de cuentas usan el mismo minimo, tal como lo
 * impone el backend.
 */
export function PaginaUsuarios() {
  const { usuario: yo, tieneRol } = useAutenticacion();
  const [pagina, setPagina] = useState(1);
  const [mostrarNuevo, setMostrarNuevo] = useState(false);

  /** Cuenta pendiente de desactivar, o null. */
  const [porDesactivar, setPorDesactivar] = useState<Usuario | null>(null);

  const usuarios = usarConsulta(
    () => api.listar<Usuario>('/usuarios', { pagina, limite: 20 }),
    [pagina],
  );

  const rendimiento = usarConsulta(
    () => api.obtener<RendimientoAgente[]>('/reportes/agentes'),
    [],
  );

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 16 }}>
        <h1>Equipo</h1>
        {tieneRol('ADMINISTRADOR') && (
          <button
            type="button"
            className="boton-primario"
            onClick={() => setMostrarNuevo(true)}
          >
            Nuevo usuario
          </button>
        )}
      </div>

      {/* --- Rendimiento --- */}
      <div className="tarjeta" style={{ marginBottom: 16 }}>
        <div className="tarjeta-titulo">Rendimiento de los ultimos 30 días</div>

        {rendimiento.cargando && !rendimiento.datos ? (
          <Cargando />
        ) : rendimiento.error ? (
          <AvisoError
            mensaje={rendimiento.error.mensaje}
            alReintentar={rendimiento.recargar}
          />
        ) : !rendimiento.datos || rendimiento.datos.length === 0 ? (
          <SinResultados mensaje="Sin datos de rendimiento." />
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Agente</th>
                  <th style={{ textAlign: 'right' }}>Asignados</th>
                  <th style={{ textAlign: 'right' }}>Resueltos</th>
                  <th style={{ textAlign: 'right' }}>SLA vencidos</th>
                  <th style={{ textAlign: 'right' }}>Resolucion promedio</th>
                </tr>
              </thead>
              <tbody>
                {rendimiento.datos.map((agente) => (
                  <tr key={agente.agenteId}>
                    <td>{agente.nombreCompleto}</td>
                    <td style={{ textAlign: 'right' }}>{agente.asignados}</td>
                    <td style={{ textAlign: 'right' }}>{agente.resueltos}</td>
                    <td style={{ textAlign: 'right' }}>
                      {agente.slaIncumplidos > 0 ? (
                        <span style={{ color: 'var(--color-peligro)', fontWeight: 600 }}>
                          {agente.slaIncumplidos}
                        </span>
                      ) : (
                        agente.slaIncumplidos
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {formatearHoras(agente.horasPromedioResolucion)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* --- Usuarios --- */}
      <div className="tarjeta">
        <div className="tarjeta-titulo">Usuarios del sistema</div>

        {usuarios.cargando && !usuarios.datos ? (
          <Cargando />
        ) : usuarios.error ? (
          <AvisoError mensaje={usuarios.error.mensaje} alReintentar={usuarios.recargar} />
        ) : !usuarios.datos || usuarios.datos.datos.length === 0 ? (
          <SinResultados mensaje="No hay usuarios registrados." />
        ) : (
          <>
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Usuario</th>
                    <th>Correo</th>
                    <th>Rol</th>
                    <th>Estado</th>
                    <th>Último acceso</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {usuarios.datos.datos.map((usuario) => (
                    <tr key={usuario.id}>
                      <td>{usuario.nombreCompleto}</td>
                      <td className="texto-mono">{usuario.nombreUsuario}</td>
                      <td className="texto-suave">{usuario.correo}</td>
                      <td>
                        <span className="etiqueta etiqueta-neutro">
                          {etiquetaRol(usuario.rol)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={
                            usuario.activo
                              ? 'etiqueta etiqueta-exito'
                              : 'etiqueta etiqueta-peligro'
                          }
                        >
                          {usuario.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="texto-suave">
                        {formatearFechaHora(usuario.ultimoAcceso)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {/* Solo se ofrece desactivar a quien esta activo, y nunca
                            la propia cuenta: el backend lo rechaza y ocultarlo
                            evita el intento. */}
                        {tieneRol('ADMINISTRADOR') &&
                          usuario.activo &&
                          usuario.id !== yo?.id && (
                            <button
                              type="button"
                              className="boton-texto"
                              onClick={() => setPorDesactivar(usuario)}
                              style={{ color: 'var(--color-peligro)' }}
                            >
                              Desactivar
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Paginacion meta={usuarios.datos.meta} alCambiar={setPagina} />
          </>
        )}
      </div>

      {!tieneRol('ADMINISTRADOR') && (
        <p className="texto-tenue" style={{ marginTop: 12 }}>
          El alta y la baja de usuarios estan reservadas al rol de administrador.
        </p>
      )}

      {mostrarNuevo && (
        <FormularioNuevoUsuario
          alCerrar={() => setMostrarNuevo(false)}
          alGuardar={() => {
            setMostrarNuevo(false);
            usuarios.recargar();
          }}
        />
      )}

      {porDesactivar && (
        <ConfirmarEliminar
          titulo="Desactivar la cuenta"
          nombre={`${porDesactivar.nombreCompleto} (${porDesactivar.nombreUsuario})`}
          advertencia={
            'La cuenta no se borra: se desactiva y conserva su historial de tickets ' +
            'y comentarios. No podrá volver a entrar.'
          }
          textoBoton="desactivar"
          alConfirmar={async () => {
            await api.eliminar(`/usuarios/${porDesactivar.id}`);
            usuarios.recargar();
          }}
          alCerrar={() => setPorDesactivar(null)}
        />
      )}
    </div>
  );
}

/**
 * Alta de cuenta. El rol SUPERADMIN no se ofrece aqui a proposito: es la
 * cuenta de gobierno del sistema y no se crea desde un formulario operativo.
 */
function FormularioNuevoUsuario({
  alCerrar,
  alGuardar,
}: {
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [rol, setRol] = useState<Rol>('AGENTE');

  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      await api.crear<Usuario>('/usuarios', {
        nombreCompleto,
        nombreUsuario,
        correo,
        clave,
        rol,
      });

      alGuardar();
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nuevo usuario" alCerrar={alCerrar}>
      <form onSubmit={manejarEnvio}>
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="us-nombre">Nombre completo *</label>
          <input
            id="us-nombre"
            value={nombreCompleto}
            onChange={(evento) => setNombreCompleto(evento.target.value)}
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
            <label htmlFor="us-usuario">Usuario de acceso *</label>
            <input
              id="us-usuario"
              value={nombreUsuario}
              onChange={(evento) =>
                setNombreUsuario(evento.target.value.toUpperCase())
              }
              placeholder="MLOPEZ01"
              minLength={3}
              maxLength={60}
              className="texto-mono"
              required
            />
          </div>

          <div>
            <label htmlFor="us-rol">Rol *</label>
            <select
              id="us-rol"
              value={rol}
              onChange={(evento) => setRol(evento.target.value as Rol)}
              required
            >
              <option value="AGENTE">Soporte</option>
              <option value="ADMINISTRADOR">Administrador</option>
            </select>
          </div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="us-correo">Correo *</label>
          <input
            id="us-correo"
            type="email"
            value={correo}
            onChange={(evento) => setCorreo(evento.target.value)}
            placeholder="nombre@empresa.com"
            required
          />
        </div>

        <div style={{ marginBottom: 14 }}>
          <label htmlFor="us-clave">Contraseña temporal *</label>
          <input
            id="us-clave"
            type="password"
            value={clave}
            onChange={(evento) => setClave(evento.target.value)}
            minLength={10}
            maxLength={72}
            autoComplete="new-password"
            required
          />
          <p className="texto-tenue" style={{ margin: '6px 0 0' }}>
            Mínimo 10 caracteres, con una mayuscula, una minuscula y un digito.
          </p>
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
            {enviando ? 'Guardando...' : 'Crear usuario'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
