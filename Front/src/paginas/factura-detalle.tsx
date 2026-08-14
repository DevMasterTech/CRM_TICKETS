import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AvisoError, Cargando, Modal } from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type {
  Categoria,
  Cliente,
  FacturaDetalle,
  LineaFactura,
  PrioridadTicket,
  Ticket,
} from '@/tipos/api';
import { formatearFecha } from '@/utilidades/formato';
import { EtiquetaEstadoFactura, moneda } from '@/paginas/facturas';

/** Seleccion de un item: cuantas unidades fallan y que le pasa. */
interface Seleccion {
  cantidadAfectada: number;
  detalle: string;
}

/**
 * Ficha de una factura del ERP con sus items.
 *
 * Es el punto de partida del flujo de garantia: se marca que items presentan el
 * problema y desde aqui se abre el ticket con esos items ya vinculados.
 *
 * Hace falta el rango de fechas en la URL porque el ERP no permite pedir una
 * factura por su numero: la pantalla lo arrastra desde el listado.
 */
export function PaginaFacturaDetalle() {
  const { numero = '' } = useParams();
  const [parametros] = useSearchParams();

  const desde = parametros.get('desde') ?? '';
  const hasta = parametros.get('hasta') ?? '';

  /** Items marcados, por codigo de producto. */
  const [seleccion, setSeleccion] = useState<Map<string, Seleccion>>(new Map());
  const [abrirTicket, setAbrirTicket] = useState(false);

  const consulta = usarConsulta(
    () =>
      api.obtener<FacturaDetalle>(`/facturas/${encodeURIComponent(numero)}`, {
        desde,
        hasta,
      }),
    [numero, desde, hasta],
  );

  function alternar(linea: LineaFactura) {
    setSeleccion((previo) => {
      const nuevo = new Map(previo);

      if (nuevo.has(linea.codigoProducto)) {
        nuevo.delete(linea.codigoProducto);
      } else {
        // Por defecto se reclama por todo lo facturado de esa linea: es el caso
        // mas frecuente y ahorra escribir la cantidad cada vez.
        nuevo.set(linea.codigoProducto, {
          cantidadAfectada: linea.cantidad,
          detalle: '',
        });
      }

      return nuevo;
    });
  }

  function actualizar(codigo: string, cambios: Partial<Seleccion>) {
    setSeleccion((previo) => {
      const actual = previo.get(codigo);
      if (!actual) return previo;

      const nuevo = new Map(previo);
      nuevo.set(codigo, { ...actual, ...cambios });
      return nuevo;
    });
  }

  const factura = consulta.datos;

  const todasMarcadas =
    factura !== null && factura.lineas.length > 0 && seleccion.size === factura.lineas.length;

  function alternarTodas() {
    if (!factura) return;

    setSeleccion(
      todasMarcadas
        ? new Map()
        : new Map(
            factura.lineas.map((linea) => [
              linea.codigoProducto,
              { cantidadAfectada: linea.cantidad, detalle: '' },
            ]),
          ),
    );
  }

  if (!desde || !hasta) {
    return (
      <div>
        <Link to="/facturas" className="boton-texto" style={{ paddingLeft: 0 }}>
          ← Volver a facturas
        </Link>
        <div style={{ marginTop: 12 }}>
          <AvisoError
            mensaje={
              'Falta el rango de fechas en la dirección. El ERP no permite pedir una ' +
              'factura por su número, así que hay que llegar aquí desde el listado.'
            }
          />
        </div>
      </div>
    );
  }

  if (consulta.cargando && !factura) return <Cargando mensaje="Consultando el ERP..." />;

  if (consulta.error) {
    return (
      <div>
        <Link to="/facturas" className="boton-texto" style={{ paddingLeft: 0 }}>
          ← Volver a facturas
        </Link>
        <div style={{ marginTop: 12 }}>
          <AvisoError mensaje={consulta.error.mensaje} alReintentar={consulta.recargar} />
        </div>
      </div>
    );
  }

  if (!factura) return null;

  return (
    <div>
      <Link
        to={`/facturas?desde=${desde}&hasta=${hasta}`}
        className="boton-texto"
        style={{ paddingLeft: 0 }}
      >
        ← Volver a facturas
      </Link>

      <div className="fila-espaciada" style={{ margin: '10px 0 18px' }}>
        <div>
          <div className="fila">
            <span className="texto-mono texto-tenue">{factura.numero}</span>
            <EtiquetaEstadoFactura factura={factura} />
          </div>
          <h1 style={{ marginTop: 6 }}>
            {factura.nombreCliente ?? factura.identificacionCliente}
          </h1>
          <p className="texto-tenue" style={{ margin: '2px 0 0' }}>
            {formatearFecha(factura.fecha)}
            {factura.nombreSucursal ? ` · ${factura.nombreSucursal}` : ''}
            {factura.formaPago ? ` · ${factura.formaPago}` : ''}
          </p>
        </div>

        <button
          type="button"
          className="boton-primario"
          disabled={seleccion.size === 0}
          onClick={() => setAbrirTicket(true)}
          title={
            seleccion.size === 0
              ? 'Marca al menos un ítem con problema.'
              : undefined
          }
        >
          Abrir ticket con {seleccion.size} ítem{seleccion.size === 1 ? '' : 's'}
        </button>
      </div>

      {/* --- Datos de la factura --- */}
      <div className="tarjeta" style={{ marginBottom: 16 }}>
        <div className="tarjeta-cuerpo">
          <div
            className="rejilla"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}
          >
            <Dato etiqueta="Identificación" valor={factura.identificacionCliente} mono />
            <Dato etiqueta="Vendedor" valor={factura.nombreVendedor ?? '—'} />
            <Dato etiqueta="Tipo de venta" valor={factura.tipoVenta ?? '—'} />
            <Dato etiqueta="Subtotal" valor={moneda(factura.subtotal)} />
            <Dato etiqueta="IVA" valor={moneda(factura.impuesto)} />
            <Dato etiqueta="Total" valor={moneda(factura.total)} />
            <Dato
              etiqueta="Saldo pendiente"
              valor={factura.saldo > 0 ? moneda(factura.saldo) : '—'}
            />
          </div>
        </div>
      </div>

      {/* --- Items --- */}
      <div className="tarjeta">
        <div className="tarjeta-titulo fila-espaciada">
          <span>Ítems facturados ({factura.lineas.length})</span>
          <button type="button" className="boton-texto" onClick={alternarTodas}>
            {todasMarcadas ? 'Desmarcar todos' : 'Marcar todos'}
          </button>
        </div>

        <div className="tarjeta-cuerpo" style={{ paddingBottom: 0 }}>
          <p className="texto-tenue" style={{ margin: 0 }}>
            Marca los ítems que presentan el problema. Puedes reclamar por menos
            unidades de las facturadas: de diez cámaras pueden fallar dos.
          </p>
        </div>

        <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr>
                <th style={{ width: 36 }} />
                <th>Código</th>
                <th>Descripción</th>
                <th>Marca</th>
                <th style={{ textAlign: 'right' }}>Cant.</th>
                <th style={{ textAlign: 'right' }}>P. unitario</th>
                <th style={{ textAlign: 'right' }}>Subtotal</th>
                <th style={{ width: 300 }}>Problema</th>
              </tr>
            </thead>
            <tbody>
              {factura.lineas.map((linea) => {
                const marcada = seleccion.get(linea.codigoProducto);

                return (
                  <tr
                    key={linea.codigoProducto}
                    style={{
                      background: marcada ? 'var(--color-primario-claro)' : undefined,
                    }}
                  >
                    <td>
                      <input
                        type="checkbox"
                        checked={marcada !== undefined}
                        onChange={() => alternar(linea)}
                        aria-label={`Marcar ${linea.codigoProducto} como afectado`}
                        style={{ width: 16, height: 16, margin: 0 }}
                      />
                    </td>
                    <td className="texto-mono">{linea.codigoProducto}</td>
                    <td style={{ maxWidth: 320 }}>{linea.descripcion}</td>
                    <td className="texto-suave">{linea.marca ?? '—'}</td>
                    <td style={{ textAlign: 'right' }}>{linea.cantidad}</td>
                    <td style={{ textAlign: 'right' }} className="texto-suave">
                      {moneda(linea.precioUnitario)}
                    </td>
                    <td style={{ textAlign: 'right' }}>{moneda(linea.subtotal)}</td>
                    <td>
                      {marcada ? (
                        <div className="fila" style={{ gap: 8 }}>
                          <input
                            type="number"
                            value={marcada.cantidadAfectada}
                            onChange={(evento) =>
                              actualizar(linea.codigoProducto, {
                                cantidadAfectada: Number(evento.target.value),
                              })
                            }
                            min={0.0001}
                            max={linea.cantidad}
                            step="any"
                            title="Unidades con problema"
                            style={{ width: 72 }}
                          />
                          <input
                            value={marcada.detalle}
                            onChange={(evento) =>
                              actualizar(linea.codigoProducto, {
                                detalle: evento.target.value,
                              })
                            }
                            placeholder="Qué le pasa"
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
      </div>

      {abrirTicket && (
        <FormularioTicketDesdeFactura
          factura={factura}
          seleccion={seleccion}
          alCerrar={() => setAbrirTicket(false)}
        />
      )}
    </div>
  );
}

function Dato({
  etiqueta,
  valor,
  mono = false,
}: {
  etiqueta: string;
  valor: string;
  mono?: boolean;
}) {
  return (
    <div>
      <div className="texto-tenue">{etiqueta}</div>
      <div className={mono ? 'texto-mono' : undefined} style={{ fontWeight: 500 }}>
        {valor}
      </div>
    </div>
  );
}

/**
 * Alta de ticket a partir de la factura.
 *
 * Es UNA sola peticion: el ticket y los articulos van juntos. Antes eran dos
 * (crear y luego vincular) con el argumento de que los items eran un anexo, pero
 * dejo de ser cierto en cuanto hay categorias que EXIGEN factura: con dos
 * peticiones, un fallo en la segunda deja un ticket que incumple su propia
 * categoria. El backend las guarda en una transaccion.
 *
 * Entrando por aqui la factura ya esta elegida, asi que cualquier categoria es
 * valida, incluidas las que la exigen. Es el camino natural para un
 * mantenimiento: se parte de lo que se vendio.
 */
function FormularioTicketDesdeFactura({
  factura,
  seleccion,
  alCerrar,
}: {
  factura: FacturaDetalle;
  seleccion: Map<string, Seleccion>;
  alCerrar: () => void;
}) {
  const navegar = useNavigate();

  const items = useMemo(
    () =>
      factura.lineas
        .filter((linea) => seleccion.has(linea.codigoProducto))
        .map((linea) => ({
          linea,
          datos: seleccion.get(linea.codigoProducto)!,
        })),
    [factura.lineas, seleccion],
  );

  const [asunto, setAsunto] = useState(
    `Reclamo factura ${factura.numero}`,
  );
  const [descripcion, setDescripcion] = useState(
    items
      .map(
        ({ linea, datos }) =>
          `${linea.codigoProducto} (${datos.cantidadAfectada} de ${linea.cantidad}): ` +
          `${datos.detalle || 'sin detalle'}`,
      )
      .join('\n'),
  );
  const [prioridad, setPrioridad] = useState<PrioridadTicket>('MEDIA');
  const [categoriaId, setCategoriaId] = useState('');

  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  const categorias = usarConsulta(
    () => api.obtener<Categoria[]>('/catalogos/categorias'),
    [],
  );

  /**
   * Cliente del CRM que corresponde a la identificacion de la factura.
   *
   * El ticket exige un cliente del CRM: la factura vive en el ERP y no hay
   * relacion entre ambos mas que el RUC o la cedula.
   */
  const clientes = usarConsulta(
    () =>
      api.listar<Cliente>('/clientes', {
        busqueda: factura.identificacionCliente,
        limite: 5,
      }),
    [factura.identificacionCliente],
  );

  const coincidencia = clientes.datos?.datos[0] ?? null;

  async function crear(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      if (!coincidencia) {
        throw new ErrorApi(
          'CLIENTE_NO_REGISTRADO',
          'Este cliente no está registrado en el CRM. Créalo primero desde Clientes.',
          0,
        );
      }

      const ticket = await api.crear<Ticket>('/tickets', {
        asunto,
        descripcion,
        clienteId: coincidencia.id,
        prioridad,
        canal: 'TELEFONO',
        ...(categoriaId && { categoriaId }),

        // Los articulos viajan con el ticket, en la misma transaccion.
        factura: {
          numeroFactura: factura.numero,
          fechaFactura: factura.fecha,
          items: items.map(({ linea, datos }) => ({
            codigoProducto: linea.codigoProducto,
            descripcionProducto: linea.descripcion,
            cantidad: linea.cantidad,
            precioUnitario: linea.precioUnitario,
            cantidadAfectada: datos.cantidadAfectada,
            detalleProblema: datos.detalle || null,
          })),
        },
      });

      navegar(`/tickets/${ticket.id}`);
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Abrir ticket desde la factura" alCerrar={alCerrar} ancho={640}>
      <form onSubmit={crear}>
        <div className="aviso aviso-info" style={{ marginBottom: 14 }}>
          Factura <strong className="texto-mono">{factura.numero}</strong> ·{' '}
          {items.length} artículo{items.length === 1 ? '' : 's'} a intervenir.
        </div>

        {/* El cliente no se elige: viene de la factura. Mostrarlo evita abrir el
            ticket sobre la cuenta equivocada. */}
        <div style={{ marginBottom: 14 }}>
          <label>Cliente</label>
          {clientes.cargando ? (
            <p className="texto-tenue" style={{ margin: 0 }}>
              Buscando en el CRM...
            </p>
          ) : coincidencia ? (
            <div>
              <strong>{coincidencia.razonSocial}</strong>
              <div className="texto-tenue texto-mono">
                {coincidencia.identificacion}
              </div>
            </div>
          ) : (
            <div className="aviso aviso-alerta">
              No hay ningún cliente en el CRM con la identificación{' '}
              <strong className="texto-mono">{factura.identificacionCliente}</strong>.{' '}
              <Link to="/clientes">Regístralo primero</Link> y vuelve a esta factura.
            </div>
          )}
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="tf-asunto">Asunto *</label>
          <input
            id="tf-asunto"
            value={asunto}
            onChange={(evento) => setAsunto(evento.target.value)}
            minLength={5}
            maxLength={200}
            required
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="tf-desc">Descripción *</label>
          <textarea
            id="tf-desc"
            value={descripcion}
            onChange={(evento) => setDescripcion(evento.target.value)}
            minLength={10}
            rows={5}
            required
          />
          <p className="texto-tenue" style={{ margin: '6px 0 0' }}>
            Se rellenó con los ítems marcados. Ajústalo si hace falta.
          </p>
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}
        >
          <div>
            <label htmlFor="tf-cat">Tipo de trabajo</label>
            <select
              id="tf-cat"
              value={categoriaId}
              onChange={(evento) => setCategoriaId(evento.target.value)}
            >
              <option value="">Sin categoría</option>
              {(categorias.datos ?? []).map((categoria) => (
                <option key={categoria.id} value={categoria.id}>
                  {categoria.nombre}
                </option>
              ))}
            </select>
            {/* Aqui no hace falta advertir de `exigeFactura`: la factura ya esta
                elegida, asi que toda categoria es valida por definicion. */}
            <p className="texto-tenue" style={{ margin: '6px 0 0' }}>
              Mantenimiento, garantía, instalación...
            </p>
          </div>

          <div>
            <label htmlFor="tf-prio">Prioridad</label>
            <select
              id="tf-prio"
              value={prioridad}
              onChange={(evento) => setPrioridad(evento.target.value as PrioridadTicket)}
            >
              <option value="BAJA">Baja</option>
              <option value="MEDIA">Media</option>
              <option value="ALTA">Alta</option>
              <option value="CRITICA">Crítica</option>
            </select>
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
            disabled={enviando || !coincidencia}
          >
            {enviando ? 'Creando...' : 'Crear ticket'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
