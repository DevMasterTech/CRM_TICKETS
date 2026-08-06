import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AvisoError, Cargando, SinResultados } from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { api } from '@/servicios/cliente-api';
import type { EstadoFactura, FacturaResumen, SucursalErp } from '@/tipos/api';
import { formatearFecha } from '@/utilidades/formato';

/** Rango por defecto: el mes en curso. */
function rangoInicial(): { desde: string; hasta: string } {
  const hoy = new Date();
  const primero = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

  return { desde: aIso(primero), hasta: aIso(hoy) };
}

function aIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

const ESTADOS: { valor: EstadoFactura | ''; texto: string }[] = [
  { valor: '', texto: 'Todos' },
  { valor: 'PENDIENTE', texto: 'Con saldo pendiente' },
  { valor: 'SIN_SALDO', texto: 'Sin saldo' },
];

/**
 * Consulta de facturas del ERP.
 *
 * El rango de fechas es obligatorio y no un adorno: el ERP solo permite
 * consultar por fechas, nunca por numero de factura. Por eso la busqueda por
 * numero filtra DENTRO del rango elegido, y la pantalla lo dice.
 */
export function PaginaFacturas() {
  const [parametros, setParametros] = useSearchParams();

  const inicial = rangoInicial();
  const [desde, setDesde] = useState(parametros.get('desde') ?? inicial.desde);
  const [hasta, setHasta] = useState(parametros.get('hasta') ?? inicial.hasta);
  const [sucursal, setSucursal] = useState(parametros.get('sucursal') ?? '');
  const [numero, setNumero] = useState(parametros.get('numero') ?? '');
  const [estado, setEstado] = useState<EstadoFactura | ''>(
    (parametros.get('estado') as EstadoFactura | null) ?? '',
  );

  /**
   * Filtros ya aplicados. Se separan del formulario a proposito: cada consulta
   * al ERP tarda segundos y mueve megabytes, asi que no se dispara con cada
   * tecla como en el resto de listados, sino al pulsar Buscar.
   */
  const [aplicados, setAplicados] = useState({
    desde,
    hasta,
    sucursal,
    numero,
    estado,
  });

  const sucursales = usarConsulta(
    () => api.obtener<SucursalErp[]>('/facturas/sucursales'),
    [],
  );

  const consulta = usarConsulta(
    () =>
      api.obtener<FacturaResumen[]>('/facturas', {
        desde: aplicados.desde,
        hasta: aplicados.hasta,
        codigoSucursal: aplicados.sucursal || undefined,
        numero: aplicados.numero || undefined,
        estado: aplicados.estado || undefined,
      }),
    [
      aplicados.desde,
      aplicados.hasta,
      aplicados.sucursal,
      aplicados.numero,
      aplicados.estado,
    ],
  );

  function buscar(evento: React.FormEvent) {
    evento.preventDefault();

    setAplicados({ desde, hasta, sucursal, numero, estado });

    // Los filtros van a la URL para poder compartir o volver a la consulta.
    setParametros({
      desde,
      hasta,
      ...(sucursal && { sucursal }),
      ...(numero && { numero }),
      ...(estado && { estado }),
    });
  }

  return (
    <div>
      <div className="fila-espaciada" style={{ marginBottom: 16 }}>
        <div>
          <h1>Facturas</h1>
          <p className="texto-tenue" style={{ margin: '2px 0 0' }}>
            Consulta directa al ERP. Solo lectura: el CRM no emite ni modifica
            facturas.
          </p>
        </div>
      </div>

      {/* --- Filtros --- */}
      <div className="tarjeta tarjeta-cuerpo" style={{ marginBottom: 14 }}>
        <form onSubmit={buscar}>
          <div
            className="rejilla"
            style={{
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 12,
            }}
          >
            <div>
              <label htmlFor="f-desde">Desde *</label>
              <input
                id="f-desde"
                type="date"
                value={desde}
                onChange={(evento) => setDesde(evento.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="f-hasta">Hasta *</label>
              <input
                id="f-hasta"
                type="date"
                value={hasta}
                onChange={(evento) => setHasta(evento.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="f-num">N.º de factura</label>
              <input
                id="f-num"
                value={numero}
                onChange={(evento) => setNumero(evento.target.value)}
                placeholder="38323 o 001-200-38323"
                className="texto-mono"
              />
            </div>

            <div>
              <label htmlFor="f-suc">Sucursal</label>
              <select
                id="f-suc"
                value={sucursal}
                onChange={(evento) => setSucursal(evento.target.value)}
              >
                <option value="">Todas</option>
                {(sucursales.datos ?? []).map((s) => (
                  <option key={s.codigo} value={s.codigo}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="f-est">Estado</label>
              <select
                id="f-est"
                value={estado}
                onChange={(evento) =>
                  setEstado(evento.target.value as EstadoFactura | '')
                }
              >
                {ESTADOS.map((e) => (
                  <option key={e.valor} value={e.valor}>
                    {e.texto}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="fila" style={{ marginTop: 12 }}>
            <button type="submit" className="boton-primario" disabled={consulta.cargando}>
              {consulta.cargando ? 'Consultando el ERP...' : 'Buscar'}
            </button>
          </div>

          <p className="texto-tenue" style={{ margin: '10px 0 0' }}>
            El rango de fechas es obligatorio porque el ERP solo permite consultar
            por fechas. El número de factura se filtra dentro de ese rango: si no
            sabes la fecha, amplíalo.
          </p>
        </form>
      </div>

      {/* --- Resultados --- */}
      <div className="tarjeta">
        {consulta.cargando && !consulta.datos ? (
          <Cargando mensaje="Consultando el ERP. En rangos amplios puede tardar." />
        ) : consulta.error ? (
          <AvisoError mensaje={consulta.error.mensaje} alReintentar={consulta.recargar} />
        ) : !consulta.datos || consulta.datos.length === 0 ? (
          <SinResultados mensaje="Ninguna factura coincide con los filtros. Prueba con otro rango de fechas." />
        ) : (
          <>
            <div className="tarjeta-titulo fila-espaciada">
              <span>
                {consulta.datos.length} factura
                {consulta.datos.length === 1 ? '' : 's'}
              </span>
              <span className="texto-tenue">
                {formatearFecha(aplicados.desde)} — {formatearFecha(aplicados.hasta)}
              </span>
            </div>

            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>N.º Factura</th>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Sucursal</th>
                    <th style={{ textAlign: 'right' }}>Ítems</th>
                    <th style={{ textAlign: 'right' }}>Subtotal</th>
                    <th style={{ textAlign: 'right' }}>IVA</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th style={{ textAlign: 'right' }}>Saldo</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {consulta.datos.map((factura) => (
                    <tr key={factura.numeroNormalizado}>
                      <td>
                        <Link
                          to={`/facturas/${encodeURIComponent(factura.numero)}?desde=${aplicados.desde}&hasta=${aplicados.hasta}`}
                          className="texto-mono"
                        >
                          {factura.numero}
                        </Link>
                      </td>
                      <td className="texto-suave">{formatearFecha(factura.fecha)}</td>
                      <td>
                        {factura.nombreCliente ?? (
                          <span className="texto-tenue">
                            {factura.identificacionCliente}
                          </span>
                        )}
                        {factura.nombreCliente && (
                          <div className="texto-tenue texto-mono">
                            {factura.identificacionCliente}
                          </div>
                        )}
                      </td>
                      <td className="texto-suave">
                        {factura.nombreSucursal ?? factura.codigoSucursal}
                      </td>
                      <td style={{ textAlign: 'right' }}>{factura.cantidadItems}</td>
                      <td style={{ textAlign: 'right' }}>
                        {moneda(factura.subtotal)}
                      </td>
                      <td style={{ textAlign: 'right' }} className="texto-suave">
                        {moneda(factura.impuesto)}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {moneda(factura.total)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {factura.saldo > 0 ? (
                          <span style={{ color: 'var(--color-alerta)', fontWeight: 600 }}>
                            {moneda(factura.saldo)}
                          </span>
                        ) : (
                          <span className="texto-tenue">—</span>
                        )}
                      </td>
                      <td>
                        <EtiquetaEstadoFactura factura={factura} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* El estado es una inferencia y hay que decirlo donde se muestra, no en
          una nota al pie que nadie lee. */}
      {consulta.datos && consulta.datos.length > 0 && (
        <div className="aviso aviso-alerta" style={{ marginTop: 14 }}>
          <strong>Sobre el estado:</strong> el ERP no expone el estado real de la
          factura. «Sin saldo» significa que no aparece en la cartera de
          pendientes, así que una factura <strong>anulada</strong> se ve igual que
          una pagada. Confírmalo en el ERP antes de decidir sobre una garantía.
        </div>
      )}
    </div>
  );
}

/** Etiqueta del estado, marcada como inferida mientras el ERP no lo entregue. */
export function EtiquetaEstadoFactura({ factura }: { factura: FacturaResumen }) {
  if (factura.estado === 'PENDIENTE') {
    return <span className="etiqueta etiqueta-alerta">Con saldo</span>;
  }

  if (factura.estado === 'DESCONOCIDO') {
    return <span className="etiqueta etiqueta-neutro">Sin determinar</span>;
  }

  return (
    <span
      className="etiqueta etiqueta-exito"
      title={
        factura.estadoConfiable
          ? 'Estado confirmado por el ERP.'
          : 'Inferido: no aparece en la cartera de pendientes. Una factura anulada se ve igual.'
      }
    >
      Sin saldo{factura.estadoConfiable ? '' : ' *'}
    </span>
  );
}

/** Importe con dos decimales. El ERP opera en dólares. */
export function moneda(valor: number): string {
  return valor.toLocaleString('es-EC', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
