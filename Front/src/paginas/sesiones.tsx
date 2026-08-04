import { useState } from 'react';
import {
  AvisoError,
  Cargando,
  Paginacion,
  SinResultados,
} from '@/componentes/comunes';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, api } from '@/servicios/cliente-api';
import type { Sesion } from '@/tipos/api';
import { formatearFechaHora, humanizar } from '@/utilidades/formato';

/** Resume el agente de usuario en algo legible. */
function navegadorLegible(agente: string | null): string {
  if (!agente) return 'Desconocido';

  // Se busca de lo mas especifico a lo mas general: Edge y Chrome tambien
  // dicen "Chrome" y "Safari" en su cadena, asi que el orden importa.
  const patrones: [RegExp, string][] = [
    [/Edg\//, 'Edge'],
    [/OPR\/|Opera/, 'Opera'],
    [/Chrome\//, 'Chrome'],
    [/Firefox\//, 'Firefox'],
    [/Safari\//, 'Safari'],
    [/curl/i, 'curl'],
    [/HeadlessChrome/, 'Chrome sin interfaz'],
  ];

  const coincidencia = patrones.find(([patron]) => patron.test(agente));
  const navegador = coincidencia ? coincidencia[1] : 'Otro';

  const sistema = /Windows/.test(agente)
    ? 'Windows'
    : /Mac OS/.test(agente)
      ? 'macOS'
      : /Android/.test(agente)
        ? 'Android'
        : /iPhone|iPad/.test(agente)
          ? 'iOS'
          : /Linux/.test(agente)
            ? 'Linux'
            : '';

  return sistema ? `${navegador} · ${sistema}` : navegador;
}

/** Estado en que se encuentra una sesion. */
function estadoSesion(sesion: Sesion): { texto: string; tono: string } {
  if (sesion.revocadaEn) return { texto: 'Revocada', tono: 'peligro' };
  if (new Date(sesion.expiraEn) <= new Date()) {
    return { texto: 'Vencida', tono: 'neutro' };
  }
  return { texto: 'Activa', tono: 'exito' };
}

/**
 * Panel de sesiones. Exclusivo del superadministrador.
 *
 * Revocar una sesion invalida su token en la peticion siguiente, porque el
 * identificador de sesion viaja dentro del JWT y se comprueba contra la base.
 */
export function PaginaSesiones() {
  const { usuario } = useAutenticacion();

  const [soloActivas, setSoloActivas] = useState(true);
  const [pagina, setPagina] = useState(1);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [procesando, setProcesando] = useState<string | null>(null);

  const consulta = usarConsulta(
    () =>
      api.listar<Sesion>('/sesiones', {
        soloActivas: soloActivas ? 'true' : undefined,
        pagina,
        limite: 20,
      }),
    [soloActivas, pagina],
  );

  async function revocar(sesion: Sesion) {
    setError(null);
    setProcesando(sesion.id);

    try {
      await api.eliminar(`/sesiones/${sesion.id}`);
      consulta.recargar();
    } catch (fallo) {
      setError(
        fallo instanceof ErrorApi
          ? fallo
          : new ErrorApi('ERROR_RED', 'No se pudo revocar la sesion.', 0),
      );
    } finally {
      setProcesando(null);
    }
  }

  async function revocarTodasDe(sesion: Sesion) {
    setError(null);
    setProcesando(sesion.id);

    try {
      await api.eliminar(`/sesiones/usuario/${sesion.usuarioId}`);
      consulta.recargar();
    } catch (fallo) {
      setError(
        fallo instanceof ErrorApi
          ? fallo
          : new ErrorApi('ERROR_RED', 'No se pudieron revocar las sesiones.', 0),
      );
    } finally {
      setProcesando(null);
    }
  }

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 16 }}>
        <div>
          <h1>Sesiones</h1>
          <p className="texto-tenue" style={{ margin: '2px 0 0' }}>
            Al revocar una sesion, su token deja de servir en la peticion siguiente.
          </p>
        </div>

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
            checked={soloActivas}
            onChange={(evento) => {
              setSoloActivas(evento.target.checked);
              setPagina(1);
            }}
            style={{ width: 'auto', margin: 0 }}
          />
          <span>Solo sesiones vigentes</span>
        </label>
      </div>

      {error && (
        <div style={{ marginBottom: 14 }}>
          <AvisoError mensaje={error.mensaje} />
        </div>
      )}

      <div className="tarjeta">
        {consulta.cargando && !consulta.datos ? (
          <Cargando />
        ) : consulta.error ? (
          <AvisoError mensaje={consulta.error.mensaje} alReintentar={consulta.recargar} />
        ) : !consulta.datos || consulta.datos.datos.length === 0 ? (
          <SinResultados mensaje="No hay sesiones que mostrar." />
        ) : (
          <>
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Usuario</th>
                    <th>Rol</th>
                    <th>Origen</th>
                    <th>Estado</th>
                    <th>Ultima actividad</th>
                    <th>Expira</th>
                    <th style={{ textAlign: 'right' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {consulta.datos.datos.map((sesion) => {
                    const estado = estadoSesion(sesion);
                    const esPropia = sesion.id === usuario?.sesionId;
                    const puedeRevocar = estado.texto === 'Activa' && !esPropia;

                    return (
                      <tr key={sesion.id}>
                        <td>
                          {sesion.usuario.nombreCompleto}
                          {esPropia && (
                            <span
                              className="etiqueta etiqueta-info"
                              style={{ marginLeft: 7 }}
                            >
                              Esta sesion
                            </span>
                          )}
                          <div className="texto-tenue">{sesion.usuario.correo}</div>
                        </td>
                        <td>
                          <span className="etiqueta etiqueta-neutro">
                            {humanizar(sesion.usuario.rol)}
                          </span>
                        </td>
                        <td className="texto-suave">
                          {navegadorLegible(sesion.agenteUsuario)}
                          <div className="texto-tenue texto-mono">
                            {sesion.direccionIp ?? '—'}
                          </div>
                        </td>
                        <td>
                          <span className={`etiqueta etiqueta-${estado.tono}`}>
                            {estado.texto}
                          </span>
                        </td>
                        <td className="texto-suave">
                          {formatearFechaHora(sesion.ultimaActividad)}
                        </td>
                        <td className="texto-suave">
                          {formatearFechaHora(sesion.expiraEn)}
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          {puedeRevocar ? (
                            <>
                              <button
                                type="button"
                                className="boton-secundario"
                                disabled={procesando === sesion.id}
                                onClick={() => void revocar(sesion)}
                                style={{ marginRight: 6 }}
                              >
                                Revocar
                              </button>
                              <button
                                type="button"
                                className="boton-texto"
                                disabled={procesando === sesion.id}
                                onClick={() => void revocarTodasDe(sesion)}
                                title="Cierra todas las sesiones de este usuario"
                              >
                                Todas
                              </button>
                            </>
                          ) : (
                            <span className="texto-tenue">
                              {esPropia ? 'Usa cerrar sesion' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Paginacion meta={consulta.datos.meta} alCambiar={setPagina} />
          </>
        )}
      </div>
    </div>
  );
}
