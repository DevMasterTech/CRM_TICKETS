import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AvisoError, Cargando, TarjetaIndicador } from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { api } from '@/servicios/cliente-api';
import type { Tablero } from '@/tipos/api';
import {
  COLORES_SERIE,
  COLOR_MAGNITUD,
  RAMPA_PRIORIDAD,
  TINTA_GRAFICA,
  etiquetaEstado,
  etiquetaPrioridad,
  formatearHoras,
} from '@/utilidades/formato';

/** Rangos predefinidos, en dias. */
const RANGOS = [
  { dias: 7, texto: '7 días' },
  { dias: 30, texto: '30 días' },
  { dias: 90, texto: '90 días' },
];

/** Estilo comun de los tooltips, para que todas las graficas coincidan. */
const ESTILO_TOOLTIP = {
  contentStyle: {
    background: '#ffffff',
    border: '1px solid var(--color-borde-fuerte)',
    borderRadius: 6,
    fontSize: 12,
    boxShadow: 'var(--sombra-media)',
  },
  labelStyle: { color: 'var(--color-texto)', fontWeight: 600, marginBottom: 2 },
};

/** Propiedades comunes de los ejes: recesivos, por detras de los datos. */
const EJE = {
  stroke: TINTA_GRAFICA.ejes,
  fontSize: 11,
  tickLine: false,
  axisLine: { stroke: TINTA_GRAFICA.linea },
};

export function PaginaTablero() {
  const [dias, setDias] = useState(30);

  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();

  const { datos, cargando, error, recargar } = usarConsulta<Tablero>(
    () => api.obtener<Tablero>('/reportes/tablero', { desde }),
    [desde],
  );

  if (cargando && !datos) return <Cargando mensaje="Calculando indicadores..." />;

  if (error) {
    return <AvisoError mensaje={error.mensaje} alReintentar={recargar} />;
  }

  if (!datos) return null;

  const { resumen, porEstado, porPrioridad, porCategoria, serieDiaria, topClientes } =
    datos;

  // Los estados se traducen para el eje; se conserva el orden del backend, que
  // sigue el ciclo de vida del ticket.
  const datosEstado = porEstado.map((fila) => ({
    nombre: etiquetaEstado(fila.estado).texto,
    cantidad: fila.cantidad,
  }));

  const datosPrioridad = porPrioridad.map((fila) => ({
    nombre: etiquetaPrioridad(fila.prioridad).texto,
    cantidad: fila.cantidad,
    color: RAMPA_PRIORIDAD[fila.prioridad],
  }));

  const datosSerie = serieDiaria.map((punto) => ({
    // Etiqueta corta: el eje se saturaria con la fecha completa.
    fecha: punto.fecha.slice(5).replace('-', '/'),
    creados: punto.creados,
    resueltos: punto.resueltos,
  }));

  // Solo las categorias con tickets: una barra en cero no aporta nada.
  const datosCategoria = porCategoria.filter((fila) => fila.cantidad > 0).slice(0, 7);

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 18 }}>
        <div>
          <h1>Tablero</h1>
          <p className="texto-tenue" style={{ margin: '2px 0 0' }}>
            Indicadores de los ultimos {dias} dias
          </p>
        </div>

        {/* Los filtros van en una sola fila, encima de las graficas. */}
        <div className="fila" role="group" aria-label="Rango de fechas">
          {RANGOS.map((rango) => (
            <button
              key={rango.dias}
              type="button"
              className={dias === rango.dias ? 'boton-primario' : 'boton-secundario'}
              onClick={() => setDias(rango.dias)}
            >
              {rango.texto}
            </button>
          ))}
        </div>
      </div>

      {/* --- Indicadores: numeros sueltos, no necesitan grafica --- */}
      <div
        className="rejilla"
        style={{
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          marginBottom: 16,
        }}
      >
        <TarjetaIndicador titulo="Tickets del período" valor={resumen.totalTickets} />
        <TarjetaIndicador
          titulo="Activos"
          valor={resumen.activos}
          detalle={`${resumen.sinAsignar} sin asignar`}
          tono={resumen.sinAsignar > 0 ? 'alerta' : 'neutro'}
        />
        <TarjetaIndicador
          titulo="Resueltos"
          valor={resumen.resueltosEnRango}
          tono="exito"
        />
        <TarjetaIndicador
          titulo="Cumplimiento de SLA"
          valor={`${resumen.cumplimientoSla}%`}
          detalle={`${resumen.slaIncumplidos} vencidos`}
          tono={
            resumen.cumplimientoSla >= 90
              ? 'exito'
              : resumen.cumplimientoSla >= 70
                ? 'alerta'
                : 'peligro'
          }
        />
        <TarjetaIndicador
          titulo="Resolución promedio"
          valor={formatearHoras(resumen.horasPromedioResolucion)}
        />
        <TarjetaIndicador
          titulo="Primera respuesta"
          valor={formatearHoras(resumen.horasPromedioPrimeraRespuesta)}
          detalle={`${resumen.respuestasIncumplidas} fuera de plazo`}
        />
      </div>

      {/* --- Serie temporal: dos series, misma unidad, un solo eje --- */}
      <div className="tarjeta" style={{ marginBottom: 16 }}>
        <div className="tarjeta-titulo">Tickets creados y resueltos por dia</div>
        <div className="tarjeta-cuerpo">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={datosSerie} margin={{ top: 6, right: 12, bottom: 0, left: -18 }}>
              <CartesianGrid stroke={TINTA_GRAFICA.rejilla} vertical={false} />
              {/* Se muestra una etiqueta cada N dias: con 30 o 90 puntos, una
                  por dia se solapa y deja el eje ilegible. */}
              <XAxis
                dataKey="fecha"
                {...EJE}
                interval={Math.max(0, Math.floor(datosSerie.length / 8))}
                minTickGap={12}
              />
              <YAxis {...EJE} allowDecimals={false} />
              <Tooltip {...ESTILO_TOOLTIP} />
              {/* Con dos series la leyenda es obligatoria: la identidad nunca
                  puede depender solo del color. */}
              <Legend
                iconType="plainline"
                wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
              />
              <Line
                type="linear"
                dataKey="creados"
                name="Creados"
                stroke={COLORES_SERIE.creados}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: '#ffffff' }}
              />
              <Line
                type="linear"
                dataKey="resueltos"
                name="Resueltos"
                stroke={COLORES_SERIE.resueltos}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: '#ffffff' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div
        className="rejilla"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}
      >
        {/* --- Distribucion por estado ---
             Barras horizontales: "En progreso" y "En espera" no caben como
             etiquetas verticales sin solaparse, y girarlas las volveria
             incomodas de leer. En horizontal, la etiqueta tiene su propio
             renglon. Una sola serie, asi que un solo tono. */}
        <div className="tarjeta">
          <div className="tarjeta-titulo">Tickets por estado</div>
          <div className="tarjeta-cuerpo">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart
                data={datosEstado}
                layout="vertical"
                margin={{ top: 4, right: 26, bottom: 0, left: 8 }}
              >
                <CartesianGrid stroke={TINTA_GRAFICA.rejilla} horizontal={false} />
                <XAxis type="number" {...EJE} allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="nombre"
                  {...EJE}
                  width={82}
                  interval={0}
                />
                <Tooltip {...ESTILO_TOOLTIP} cursor={{ fill: 'rgba(0,0,0,0.035)' }} />
                {/* Una sola serie: el titulo la nombra, no hace falta leyenda. */}
                <Bar
                  dataKey="cantidad"
                  name="Tickets"
                  fill={COLOR_MAGNITUD}
                  radius={[0, 4, 4, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* --- Prioridad: dimension ordenada, por eso rampa de un solo tono --- */}
        <div className="tarjeta">
          <div className="tarjeta-titulo">Tickets por prioridad</div>
          <div className="tarjeta-cuerpo">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart
                data={datosPrioridad}
                margin={{ top: 6, right: 12, bottom: 0, left: -18 }}
              >
                <CartesianGrid stroke={TINTA_GRAFICA.rejilla} vertical={false} />
                <XAxis dataKey="nombre" {...EJE} interval={0} />
                <YAxis {...EJE} allowDecimals={false} />
                <Tooltip {...ESTILO_TOOLTIP} cursor={{ fill: 'rgba(0,0,0,0.035)' }} />
                <Bar dataKey="cantidad" name="Tickets" radius={[4, 4, 0, 0]} maxBarSize={38}>
                  {/* El tono se oscurece con la prioridad: la escala de color
                      refuerza el orden que ya indica el eje. */}
                  {datosPrioridad.map((fila) => (
                    <Cell key={fila.nombre} fill={fila.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* --- Categorias: barras horizontales porque las etiquetas son largas --- */}
        <div className="tarjeta">
          <div className="tarjeta-titulo">Tickets por categoría</div>
          <div className="tarjeta-cuerpo">
            {datosCategoria.length === 0 ? (
              <div className="vacio">Sin datos en el período.</div>
            ) : (
              <ResponsiveContainer width="100%" height={230}>
                <BarChart
                  data={datosCategoria}
                  layout="vertical"
                  margin={{ top: 4, right: 26, bottom: 0, left: 8 }}
                >
                  <CartesianGrid stroke={TINTA_GRAFICA.rejilla} horizontal={false} />
                  <XAxis type="number" {...EJE} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="nombre"
                    {...EJE}
                    width={96}
                    interval={0}
                  />
                  <Tooltip {...ESTILO_TOOLTIP} cursor={{ fill: 'rgba(0,0,0,0.035)' }} />
                  <Bar
                    dataKey="cantidad"
                    name="Tickets"
                    fill={COLOR_MAGNITUD}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* --- Top de clientes: una tabla comunica mejor que una grafica --- */}
        <div className="tarjeta">
          <div className="tarjeta-titulo">Clientes con mas tickets</div>
          {topClientes.length === 0 ? (
            <div className="vacio">Sin datos en el período.</div>
          ) : (
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Sucursal</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th style={{ textAlign: 'right' }}>Activos</th>
                  </tr>
                </thead>
                <tbody>
                  {topClientes.slice(0, 6).map((cliente) => (
                    <tr key={cliente.clienteId}>
                      <td>{cliente.razonSocial}</td>
                      <td className="texto-suave">
                        {cliente.sucursal ?? cliente.ciudad ?? '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>{cliente.total}</td>
                      <td style={{ textAlign: 'right' }}>{cliente.activos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
