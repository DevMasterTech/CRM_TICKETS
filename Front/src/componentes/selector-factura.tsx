import { useState } from 'react';
import { AvisoError } from '@/componentes/comunes';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type { FacturaDetalle, FacturaResumen, LineaFactura } from '@/tipos/api';

/** Articulo de la factura marcado para intervenir. */
export interface ItemReclamado {
  linea: LineaFactura;
  cantidadAfectada: number;
  detalle: string;
}

/** Factura elegida con los articulos sobre los que se va a trabajar. */
export interface ReclamoFactura {
  factura: FacturaDetalle;
  items: ItemReclamado[];
}

/**
 * Asocia una factura del ERP a un ticket.
 *
 * Vive en `componentes/` porque lo usan dos pantallas: el alta de ticket y (a
 * futuro) la edicion. Muestra tres estados: cerrado, buscando y ya elegida.
 */
export function BloqueFactura({
  reclamo,
  obligatoria = false,
  nombreCategoria = null,
  aplicando,
  alAplicar,
  alQuitar,
}: {
  reclamo: ReclamoFactura | null;
  /**
   * La categoria elegida exige factura. Lo decide el catalogo, no esta pantalla.
   *
   * Cuando es cierto el buscador se abre solo y no se puede cerrar: si el ticket
   * no puede existir sin factura, un bloque plegado con un boton "Asociar una
   * factura" sugiere lo contrario.
   */
  obligatoria?: boolean;
  /** Categoria que impone la exigencia, para poder nombrarla en el aviso. */
  nombreCategoria?: string | null;
  /** El padre esta resolviendo el cliente contra el CRM. */
  aplicando: boolean;
  alAplicar: (datos: ReclamoFactura) => void;
  alQuitar: () => void;
}) {
  const [abierto, setAbierto] = useState(false);

  // --- Ya hay una factura asociada -----------------------------------------
  if (reclamo) {
    return (
      <div className="aviso aviso-info" style={{ marginBottom: 14 }}>
        <div className="fila-espaciada">
          <div>
            <strong className="texto-mono">{reclamo.factura.numero}</strong>
            <div style={{ fontSize: '0.8125rem', marginTop: 2 }}>
              {reclamo.factura.nombreCliente ?? reclamo.factura.identificacionCliente}
              {' · '}
              {reclamo.items.length} artículo{reclamo.items.length === 1 ? '' : 's'} a
              intervenir
            </div>
          </div>
          <button
            type="button"
            className="boton-texto"
            onClick={() => {
              alQuitar();
              setAbierto(false);
            }}
          >
            Quitar
          </button>
        </div>

        <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: '0.8125rem' }}>
          {reclamo.items.map((item) => (
            <li key={item.linea.codigoProducto}>
              <span className="texto-mono">{item.linea.codigoProducto}</span> —{' '}
              {item.cantidadAfectada} de {item.linea.cantidad}
              {item.detalle ? `: ${item.detalle}` : ''}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  // --- Cerrado: solo el boton para abrirlo ---------------------------------
  // Con la factura obligatoria no hay estado cerrado: se pasa directo al
  // buscador, porque no hay nada que decidir.
  if (!abierto && !obligatoria) {
    return (
      <div
        style={{
          marginBottom: 14,
          paddingBottom: 14,
          borderBottom: '1px solid var(--color-borde)',
        }}
      >
        <button
          type="button"
          className="boton-secundario"
          onClick={() => setAbierto(true)}
        >
          Asociar una factura
        </button>
        <p className="texto-tenue" style={{ margin: '8px 0 0' }}>
          Opcional en esta categoría. Si el trabajo es sobre algo facturado, al
          elegir la factura se fija el cliente y se marcan los artículos a
          intervenir.
        </p>
      </div>
    );
  }

  return (
    <>
      {obligatoria && (
        <div className="aviso aviso-alerta" style={{ marginBottom: 10 }}>
          {nombreCategoria ? (
            <>
              La categoría <strong>{nombreCategoria}</strong> se trabaja sobre algo
              facturado: hay que elegir la factura y marcar el artículo o los
              artículos a intervenir antes de crear el ticket.
            </>
          ) : (
            'Esta categoría exige partir de una factura: elige la factura y marca ' +
            'los artículos a intervenir antes de crear el ticket.'
          )}
        </div>
      )}

      <BuscadorFactura
        aplicando={aplicando}
        alAplicar={alAplicar}
        // Sin factura no hay ticket posible: cancelar no llevaria a ningun sitio.
        alCancelar={obligatoria ? null : () => setAbierto(false)}
      />
    </>
  );
}

/** Rango por defecto: los ultimos 90 dias, que cubre casi toda garantia. */
function rangoPorDefecto(): { desde: string; hasta: string } {
  const hoy = new Date();
  const atras = new Date(hoy.getTime() - 90 * 24 * 60 * 60 * 1000);

  return {
    desde: atras.toISOString().slice(0, 10),
    hasta: hoy.toISOString().slice(0, 10),
  };
}

/**
 * Busca la factura y permite marcar sus items.
 *
 * Se busca por numero DENTRO de un rango de fechas porque el ERP no admite
 * consultar un documento por su numero: es una limitacion suya. La pantalla lo
 * dice en lugar de dejar al usuario adivinando por que no aparece.
 */
function BuscadorFactura({
  aplicando,
  alAplicar,
  alCancelar,
}: {
  aplicando: boolean;
  alAplicar: (datos: ReclamoFactura) => void;
  /** Nulo cuando la factura es obligatoria: no hay nada a lo que volver. */
  alCancelar: (() => void) | null;
}) {
  const inicial = rangoPorDefecto();

  const [numero, setNumero] = useState('');
  const [desde, setDesde] = useState(inicial.desde);
  const [hasta, setHasta] = useState(inicial.hasta);

  const [resultados, setResultados] = useState<FacturaResumen[] | null>(null);
  const [elegida, setElegida] = useState<FacturaDetalle | null>(null);
  const [marcados, setMarcados] = useState<Map<string, ItemReclamado>>(new Map());

  const [error, setError] = useState<ErrorApi | null>(null);
  const [cargando, setCargando] = useState(false);

  async function abrir(factura: FacturaResumen) {
    setCargando(true);
    setError(null);

    try {
      const detalle = await api.obtener<FacturaDetalle>(
        `/facturas/${encodeURIComponent(factura.numero)}`,
        { desde, hasta },
      );

      setElegida(detalle);
      setMarcados(new Map());
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setCargando(false);
    }
  }

  async function buscar() {
    if (!numero.trim()) {
      setError(new ErrorApi('FALTA_NUMERO', 'Escribe el número de la factura.', 0));
      return;
    }

    setCargando(true);
    setError(null);
    setElegida(null);

    try {
      const encontradas = await api.obtener<FacturaResumen[]>('/facturas', {
        desde,
        hasta,
        numero: numero.trim(),
      });

      setResultados(encontradas);

      // Con una sola coincidencia se abre directo: es el caso habitual y el
      // clic intermedio no aporta nada.
      if (encontradas.length === 1) await abrir(encontradas[0]);
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setCargando(false);
    }
  }

  function alternar(linea: LineaFactura) {
    setMarcados((previo) => {
      const nuevo = new Map(previo);

      if (nuevo.has(linea.codigoProducto)) {
        nuevo.delete(linea.codigoProducto);
      } else {
        // Por defecto se reclama por todo lo facturado de esa linea.
        nuevo.set(linea.codigoProducto, {
          linea,
          cantidadAfectada: linea.cantidad,
          detalle: '',
        });
      }

      return nuevo;
    });
  }

  function editar(codigo: string, cambios: Partial<ItemReclamado>) {
    setMarcados((previo) => {
      const actual = previo.get(codigo);
      if (!actual) return previo;

      const nuevo = new Map(previo);
      nuevo.set(codigo, { ...actual, ...cambios });
      return nuevo;
    });
  }

  const todosMarcados =
    elegida !== null && marcados.size === elegida.lineas.length;

  return (
    <div
      className="tarjeta tarjeta-cuerpo"
      style={{ marginBottom: 14, background: 'var(--color-superficie-alt)' }}
    >
      <div className="fila-espaciada" style={{ marginBottom: 10 }}>
        <strong>Asociar una factura</strong>
        {alCancelar && (
          <button type="button" className="boton-texto" onClick={alCancelar}>
            Cancelar
          </button>
        )}
      </div>

      <div
        className="rejilla"
        style={{
          gridTemplateColumns: '1.2fr 1fr 1fr auto',
          gap: 10,
          alignItems: 'end',
        }}
      >
        <div>
          <label htmlFor="bf-num">N.º de factura</label>
          <input
            id="bf-num"
            value={numero}
            onChange={(evento) => setNumero(evento.target.value)}
            placeholder="38323"
            className="texto-mono"
          />
        </div>
        <div>
          <label htmlFor="bf-desde">Desde</label>
          <input
            id="bf-desde"
            type="date"
            value={desde}
            onChange={(evento) => setDesde(evento.target.value)}
          />
        </div>
        <div>
          <label htmlFor="bf-hasta">Hasta</label>
          <input
            id="bf-hasta"
            type="date"
            value={hasta}
            onChange={(evento) => setHasta(evento.target.value)}
          />
        </div>
        <button
          type="button"
          className="boton-primario"
          onClick={() => void buscar()}
          disabled={cargando}
        >
          {cargando ? 'Buscando...' : 'Buscar'}
        </button>
      </div>

      <p className="texto-tenue" style={{ margin: '8px 0 0' }}>
        El ERP solo permite consultar por fechas, así que el número se busca
        dentro del rango. Si no aparece, amplíalo.
      </p>

      {error && (
        <div style={{ marginTop: 12 }}>
          <AvisoError mensaje={error.mensaje} detalles={error.detalles} />
        </div>
      )}

      {/* Varias coincidencias: hay que elegir cual. */}
      {resultados && !elegida && resultados.length > 1 && (
        <div className="tabla-contenedor" style={{ marginTop: 12 }}>
          <table className="tabla">
            <thead>
              <tr>
                <th>N.º Factura</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th style={{ textAlign: 'right' }}>Total</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {resultados.map((factura) => (
                <tr key={factura.numeroNormalizado}>
                  <td className="texto-mono">{factura.numero}</td>
                  <td className="texto-suave">{factura.fecha}</td>
                  <td className="texto-suave">
                    {factura.nombreCliente ?? factura.identificacionCliente}
                  </td>
                  <td style={{ textAlign: 'right' }}>{factura.total.toFixed(2)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className="boton-texto"
                      onClick={() => void abrir(factura)}
                    >
                      Elegir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {resultados && resultados.length === 0 && !error && (
        <p className="texto-tenue" style={{ marginTop: 12 }}>
          No se encontró ninguna factura con ese número en el rango indicado.
        </p>
      )}

      {/* Factura abierta: marcar los items con problema. */}
      {elegida && (
        <div style={{ marginTop: 14 }}>
          <div className="fila-espaciada" style={{ marginBottom: 8 }}>
            <div>
              <strong className="texto-mono">{elegida.numero}</strong>
              <span className="texto-tenue">
                {' · '}
                {elegida.nombreSucursal ?? elegida.codigoSucursal}
                {' · '}
                {elegida.identificacionCliente}
              </span>
            </div>
            <button
              type="button"
              className="boton-texto"
              onClick={() =>
                setMarcados(
                  todosMarcados
                    ? new Map()
                    : new Map(
                        elegida.lineas.map((linea) => [
                          linea.codigoProducto,
                          { linea, cantidadAfectada: linea.cantidad, detalle: '' },
                        ]),
                      ),
                )
              }
            >
              {todosMarcados ? 'Desmarcar todos' : 'Marcar todos'}
            </button>
          </div>

          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th style={{ width: 32 }} />
                  <th>Código</th>
                  <th>Descripción</th>
                  <th style={{ textAlign: 'right' }}>Cant.</th>
                  <th style={{ width: 210 }}>A intervenir</th>
                </tr>
              </thead>
              <tbody>
                {elegida.lineas.map((linea) => {
                  const marcado = marcados.get(linea.codigoProducto);

                  return (
                    <tr key={linea.codigoProducto}>
                      <td>
                        <input
                          type="checkbox"
                          checked={marcado !== undefined}
                          onChange={() => alternar(linea)}
                          aria-label={`Marcar ${linea.codigoProducto}`}
                          style={{ width: 16, height: 16, margin: 0 }}
                        />
                      </td>
                      <td className="texto-mono">{linea.codigoProducto}</td>
                      <td style={{ maxWidth: 220 }}>{linea.descripcion}</td>
                      <td style={{ textAlign: 'right' }}>{linea.cantidad}</td>
                      <td>
                        {marcado ? (
                          <div className="fila" style={{ gap: 6 }}>
                            <input
                              type="number"
                              value={marcado.cantidadAfectada}
                              onChange={(evento) =>
                                editar(linea.codigoProducto, {
                                  cantidadAfectada: Number(evento.target.value),
                                })
                              }
                              min={0.0001}
                              max={linea.cantidad}
                              step="any"
                              title="Unidades a intervenir"
                              style={{ width: 62 }}
                            />
                            <input
                              value={marcado.detalle}
                              onChange={(evento) =>
                                editar(linea.codigoProducto, {
                                  detalle: evento.target.value,
                                })
                              }
                              placeholder="Falla o trabajo a realizar"
                              maxLength={1000}
                            />
                          </div>
                        ) : (
                          <span className="texto-tenue">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="fila" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="boton-primario"
              disabled={marcados.size === 0 || aplicando}
              onClick={() =>
                alAplicar({ factura: elegida, items: [...marcados.values()] })
              }
            >
              {aplicando
                ? 'Aplicando...'
                : `Usar esta factura (${marcados.size} artículo${
                    marcados.size === 1 ? '' : 's'
                  })`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
