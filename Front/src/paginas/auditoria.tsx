import { useState } from 'react';
import {
  AvisoError,
  Cargando,
  Paginacion,
  SinResultados,
  TarjetaIndicador,
} from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, api } from '@/servicios/cliente-api';
import type { RegistroAuditoria, ResumenAuditoria, ResumenVigilancia } from '@/tipos/api';
import { etiquetaRol, formatearFechaHora, humanizar } from '@/utilidades/formato';

const ENTIDADES = [
  'tickets',
  'clientes',
  'contactos',
  'usuarios',
  'catalogos',
  'sesiones',
];

const METODOS = ['POST', 'PATCH', 'DELETE'];

/** Color del codigo de respuesta: distingue lo consumado de lo rechazado. */
function tonoEstado(codigo: number): string {
  if (codigo < 300) return 'exito';
  if (codigo < 400) return 'info';
  if (codigo < 500) return 'alerta';
  return 'peligro';
}

/**
 * Bitacora de auditoria. Exclusiva del superadministrador.
 *
 * Registra las operaciones que modificaron datos, incluidas las rechazadas: un
 * intento denegado es justamente lo que interesa revisar.
 */
export function PaginaAuditoria() {
  const [entidad, setEntidad] = useState('');
  const [metodo, setMetodo] = useState('');
  const [soloFallidas, setSoloFallidas] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [expandido, setExpandido] = useState<string | null>(null);

  const [avisoVigilancia, setAvisoVigilancia] = useState<string | null>(null);
  const [errorVigilancia, setErrorVigilancia] = useState<string | null>(null);
  const [vigilando, setVigilando] = useState(false);

  const registros = usarConsulta(
    () =>
      api.listar<RegistroAuditoria>('/auditoria', {
        entidad: entidad || undefined,
        metodo: metodo || undefined,
        soloFallidas: soloFallidas ? 'true' : undefined,
        pagina,
        limite: 25,
      }),
    [entidad, metodo, soloFallidas, pagina],
  );

  const resumen = usarConsulta(
    () => api.obtener<ResumenAuditoria>('/auditoria/resumen'),
    [],
  );

  /** Dispara la ronda de vigilancia sin esperar al proceso programado. */
  async function vigilarAhora() {
    setAvisoVigilancia(null);
    setErrorVigilancia(null);
    setVigilando(true);

    try {
      const resultado = await api.crear<ResumenVigilancia>(
        '/notificaciones/vigilar',
        {},
      );

      setAvisoVigilancia(
        `${resultado.ticketsDetectados} ticket(s) por encima del umbral · ` +
          `${resultado.notificacionesCreadas} aviso(s) creado(s) · ` +
          `${resultado.correosEnviados} correo(s) enviado(s)` +
          (resultado.correosFallidos > 0
            ? ` · ${resultado.correosFallidos} fallido(s)`
            : '') +
          (resultado.ticketsDetectados === 0
            ? '. No hay tickets nuevos que superen el umbral (los ya avisados no se repiten).'
            : '.'),
      );

      registros.recargar();
    } catch (fallo) {
      setErrorVigilancia(
        fallo instanceof ErrorApi
          ? fallo.mensaje
          : 'No se pudo ejecutar la vigilancia.',
      );
    } finally {
      setVigilando(false);
    }
  }

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 16 }}>
        <div>
          <h1>Auditoría</h1>
          <p className="texto-tenue" style={{ margin: '2px 0 0' }}>
            Operaciones que modificaron datos, incluidas las rechazadas.
          </p>
        </div>

        <button
          type="button"
          className="boton-secundario"
          disabled={vigilando}
          onClick={() => void vigilarAhora()}
          title="Detecta tickets estancados y envia las alertas sin esperar al proceso programado"
        >
          {vigilando ? 'Revisando...' : 'Revisar tickets estancados'}
        </button>
      </div>

      {avisoVigilancia && (
        <div className="aviso aviso-exito" style={{ marginBottom: 14 }}>
          {avisoVigilancia}
        </div>
      )}

      {errorVigilancia && (
        <div style={{ marginBottom: 14 }}>
          <AvisoError mensaje={errorVigilancia} />
        </div>
      )}

      {/* --- Indicadores --- */}
      {resumen.datos && (
        <div
          className="rejilla"
          style={{
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            marginBottom: 16,
          }}
        >
          <TarjetaIndicador
            titulo="Operaciones (30 días)"
            valor={resumen.datos.total}
          />
          <TarjetaIndicador
            titulo="Rechazadas"
            valor={resumen.datos.fallidas}
            tono={resumen.datos.fallidas > 0 ? 'alerta' : 'exito'}
            detalle="Código 400 o superior"
          />
          <TarjetaIndicador
            titulo="Entidad mas tocada"
            valor={resumen.datos.porEntidad[0]?.entidad ?? '—'}
            detalle={
              resumen.datos.porEntidad[0]
                ? `${resumen.datos.porEntidad[0].operaciones} operaciones`
                : undefined
            }
          />
          <TarjetaIndicador
            titulo="Usuario mas activo"
            valor={resumen.datos.porUsuario[0]?.nombre ?? '—'}
            detalle={
              resumen.datos.porUsuario[0]
                ? `${resumen.datos.porUsuario[0].operaciones} operaciones`
                : undefined
            }
          />
        </div>
      )}

      {/* --- Filtros --- */}
      <div className="tarjeta tarjeta-cuerpo" style={{ marginBottom: 14 }}>
        <div
          className="rejilla"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}
        >
          <div>
            <label htmlFor="a-entidad">Entidad</label>
            <select
              id="a-entidad"
              value={entidad}
              onChange={(evento) => {
                setEntidad(evento.target.value);
                setPagina(1);
              }}
            >
              <option value="">Todas</option>
              {ENTIDADES.map((valor) => (
                <option key={valor} value={valor}>
                  {humanizar(valor)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="a-metodo">Operacion</label>
            <select
              id="a-metodo"
              value={metodo}
              onChange={(evento) => {
                setMetodo(evento.target.value);
                setPagina(1);
              }}
            >
              <option value="">Todas</option>
              {METODOS.map((valor) => (
                <option key={valor} value={valor}>
                  {valor}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                margin: '0 0 8px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={soloFallidas}
                onChange={(evento) => {
                  setSoloFallidas(evento.target.checked);
                  setPagina(1);
                }}
                style={{ width: 'auto', margin: 0 }}
              />
              <span>Solo rechazadas</span>
            </label>
          </div>
        </div>
      </div>

      {/* --- Bitacora --- */}
      <div className="tarjeta">
        {registros.cargando && !registros.datos ? (
          <Cargando />
        ) : registros.error ? (
          <AvisoError
            mensaje={registros.error.mensaje}
            alReintentar={registros.recargar}
          />
        ) : !registros.datos || registros.datos.datos.length === 0 ? (
          <SinResultados mensaje="No hay operaciones registradas con esos filtros." />
        ) : (
          <>
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Usuario</th>
                    <th>Rol</th>
                    <th>Operacion</th>
                    <th>Entidad</th>
                    <th>Resultado</th>
                    <th>Origen</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {registros.datos.datos.map((registro) => (
                    <>
                      <tr key={registro.id}>
                        <td className="texto-suave" style={{ whiteSpace: 'nowrap' }}>
                          {formatearFechaHora(registro.creadoEn)}
                        </td>
                        <td>
                          {registro.usuario?.nombreCompleto ?? (
                            <span className="texto-tenue">
                              {registro.correoUsuario ?? 'Anonimo'}
                            </span>
                          )}
                        </td>
                        <td>
                          {registro.rolUsuario ? (
                            <span className="etiqueta etiqueta-neutro">
                              {etiquetaRol(registro.rolUsuario)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="texto-mono">{registro.metodo}</td>
                        <td>
                          {registro.entidad}
                          {registro.entidadId && (
                            <div
                              className="texto-tenue texto-mono"
                              style={{ fontSize: '0.6875rem' }}
                            >
                              {registro.entidadId.slice(0, 13)}…
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`etiqueta etiqueta-${tonoEstado(registro.codigoEstado)}`}
                          >
                            {registro.codigoEstado}
                          </span>
                        </td>
                        <td className="texto-tenue texto-mono">
                          {registro.direccionIp ?? '—'}
                        </td>
                        <td>
                          {registro.cargaUtil !== null && (
                            <button
                              type="button"
                              className="boton-texto"
                              onClick={() =>
                                setExpandido(
                                  expandido === registro.id ? null : registro.id,
                                )
                              }
                            >
                              {expandido === registro.id ? 'Ocultar' : 'Datos'}
                            </button>
                          )}
                        </td>
                      </tr>

                      {expandido === registro.id && (
                        <tr key={`${registro.id}-datos`}>
                          <td colSpan={8} style={{ background: 'var(--color-superficie-alt)' }}>
                            <div className="texto-tenue" style={{ marginBottom: 5 }}>
                              {registro.ruta}
                            </div>
                            {/* Las contrasenas y los tokens se guardan como
                                "[omitido]": la bitacora nunca contiene
                                credenciales en claro. */}
                            <pre
                              className="texto-mono"
                              style={{
                                margin: 0,
                                fontSize: '0.75rem',
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-word',
                              }}
                            >
                              {JSON.stringify(registro.cargaUtil, null, 2)}
                            </pre>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>

            <Paginacion meta={registros.datos.meta} alCambiar={setPagina} />
          </>
        )}
      </div>
    </div>
  );
}
