import { useState } from 'react';
import {
  AvisoError,
  Cargando,
  Paginacion,
  SinResultados,
} from '@/componentes/comunes';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { api } from '@/servicios/cliente-api';
import type { RendimientoAgente, Usuario } from '@/tipos/api';
import { formatearFechaHora, formatearHoras, humanizar } from '@/utilidades/formato';

/**
 * Administracion de usuarios y rendimiento del equipo.
 *
 * Visible para SUPERVISOR y superior; el alta y la baja quedan reservadas a
 * ADMINISTRADOR, tal como lo impone el backend.
 */
export function PaginaUsuarios() {
  const { tieneRol } = useAutenticacion();
  const [pagina, setPagina] = useState(1);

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
      <h1 style={{ marginBottom: 16 }}>Equipo</h1>

      {/* --- Rendimiento --- */}
      <div className="tarjeta" style={{ marginBottom: 16 }}>
        <div className="tarjeta-titulo">Rendimiento de los ultimos 30 dias</div>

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
                    <th>Ultimo acceso</th>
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
                          {humanizar(usuario.rol)}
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
    </div>
  );
}
