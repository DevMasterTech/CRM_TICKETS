import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AvisoError,
  Cargando,
  Paginacion,
  SinResultados,
} from '@/componentes/comunes';
import { FormularioCliente } from '@/componentes/formulario-cliente';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { api } from '@/servicios/cliente-api';
import type { Cliente, Sucursal } from '@/tipos/api';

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
              placeholder="Razón social, identificación, ciudad o sucursal"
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
                    <th>Razón social</th>
                    <th>Identificación</th>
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
        <FormularioCliente
          cliente={null}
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
