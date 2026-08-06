import { useState } from 'react';
import { AvisoError, Modal } from '@/componentes/comunes';
import {
  BloqueFactura,
  type ReclamoFactura,
} from '@/componentes/selector-factura';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type {
  Categoria,
  Cliente,
  Contacto,
  PrioridadTicket,
  Ticket,
} from '@/tipos/api';
import { PRIORIDADES_DISPONIBLES, etiquetaPrioridad } from '@/utilidades/formato';

const CANALES = ['CORREO', 'TELEFONO', 'PRESENCIAL', 'PORTAL_WEB', 'CHAT'] as const;

const TEXTO_CANAL: Record<string, string> = {
  CORREO: 'Correo',
  TELEFONO: 'Teléfono',
  PRESENCIAL: 'Presencial',
  PORTAL_WEB: 'Portal web',
  CHAT: 'Chat',
};

/**
 * Formulario de alta de ticket.
 *
 * Los desplegables se llenan desde los catalogos y desde clientes: el usuario no
 * escribe categorias ni ciudades a mano, que es lo que producia duplicados como
 * "Redes" y "redes" antes de normalizar.
 */
export function FormularioNuevoTicket({
  alCerrar,
  alGuardar,
}: {
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const [asunto, setAsunto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [clienteId, setClienteId] = useState('');
  const [contactoId, setContactoId] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [prioridad, setPrioridad] = useState<PrioridadTicket>('MEDIA');
  const [canal, setCanal] = useState<string>('PORTAL_WEB');

  /**
   * Factura del ERP con los items marcados, si el ticket nace de un reclamo.
   *
   * Es opcional: no todo ticket viene de una factura (una consulta, una
   * configuracion). Cuando se elige una, el cliente se fija a partir de ella y
   * el selector se bloquea: abrir el reclamo sobre otra cuenta seria un error.
   */
  const [reclamo, setReclamo] = useState<ReclamoFactura | null>(null);
  const [buscandoFactura, setBuscandoFactura] = useState(false);

  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  const clientes = usarConsulta(
    () => api.listar<Cliente>('/clientes', { limite: 100 }),
    [],
  );

  const categorias = usarConsulta(
    () => api.obtener<Categoria[]>('/catalogos/categorias'),
    [],
  );

  // Los contactos dependen del cliente elegido: la API solo acepta contactos que
  // pertenezcan a ese cliente, asi que el selector se filtra en consecuencia.
  const contactos = usarConsulta(
    () =>
      clienteId
        ? api.listar<Contacto>('/contactos', { clienteId, limite: 100 })
        : Promise.resolve({
            datos: [],
            meta: {
              total: 0,
              pagina: 1,
              limite: 0,
              totalPaginas: 0,
              tieneSiguiente: false,
              tieneAnterior: false,
            },
          }),
    [clienteId],
  );

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      const ticket = await api.crear<Ticket>('/tickets', {
        asunto,
        descripcion,
        clienteId,
        // Los opcionales se omiten en lugar de enviarse vacios: el DTO rechaza
        // una cadena vacia donde espera un UUID.
        ...(contactoId && { contactoId }),
        ...(categoriaId && { categoriaId }),
        prioridad,
        canal,
      });

      // Los items se vinculan en una segunda peticion: el ticket es valido por
      // si mismo y los items son un anexo. Si esto fallara, queda el ticket
      // creado (y los items se pueden agregar despues desde la factura) en
      // lugar de perderse el reporte completo.
      if (reclamo && reclamo.items.length > 0) {
        await api.modificar(`/tickets/${ticket.id}/items-factura`, {
          numeroFactura: reclamo.factura.numero,
          fechaFactura: reclamo.factura.fecha,
          items: reclamo.items.map((item) => ({
            codigoProducto: item.linea.codigoProducto,
            descripcionProducto: item.linea.descripcion,
            cantidad: item.linea.cantidad,
            precioUnitario: item.linea.precioUnitario,
            cantidadAfectada: item.cantidadAfectada,
            detalleProblema: item.detalle || null,
          })),
        });
      }

      alGuardar();
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setEnviando(false);
    }
  }

  /**
   * Aplica la factura elegida: fija el cliente y prellena asunto y descripcion.
   *
   * El cliente se resuelve por la identificacion, que es lo unico que relaciona
   * al ERP con el CRM. Si no existe en el CRM se avisa y no se aplica nada: sin
   * cliente no hay ticket posible.
   */
  async function aplicarFactura(datos: ReclamoFactura) {
    setBuscandoFactura(true);
    setError(null);

    try {
      const encontrados = await api.listar<Cliente>('/clientes', {
        busqueda: datos.factura.identificacionCliente,
        limite: 5,
      });

      const cliente = encontrados.datos.find(
        (c) => c.identificacion === datos.factura.identificacionCliente,
      );

      if (!cliente) {
        throw new ErrorApi(
          'CLIENTE_NO_REGISTRADO',
          `El cliente con identificación ${datos.factura.identificacionCliente} no está ` +
            'registrado en el CRM. Créalo primero desde Clientes.',
          0,
        );
      }

      setReclamo(datos);
      setClienteId(cliente.id);
      // Cambiar de cliente invalida el contacto que hubiera elegido antes.
      setContactoId('');

      if (!asunto) setAsunto(`Reclamo factura ${datos.factura.numero}`);

      if (!descripcion) {
        setDescripcion(
          datos.items
            .map(
              (item) =>
                `${item.linea.codigoProducto} (${item.cantidadAfectada} de ` +
                `${item.linea.cantidad}): ${item.detalle || 'sin detalle'}`,
            )
            .join('\n'),
        );
      }
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setBuscandoFactura(false);
    }
  }

  function quitarFactura() {
    setReclamo(null);
    setClienteId('');
    setContactoId('');
  }

  return (
    <Modal titulo="Nuevo ticket" alCerrar={alCerrar} ancho={680}>
      <form onSubmit={manejarEnvio}>
        {/* La factura va primero: si el reclamo nace de una, elegirla resuelve
            el cliente y prellena el resto. */}
        <BloqueFactura
          reclamo={reclamo}
          aplicando={buscandoFactura}
          alAplicar={aplicarFactura}
          alQuitar={quitarFactura}
        />

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="n-asunto">Asunto *</label>
          <input
            id="n-asunto"
            value={asunto}
            onChange={(evento) => setAsunto(evento.target.value)}
            placeholder="Resumen breve del problema"
            minLength={5}
            maxLength={200}
            required
            autoFocus
          />
        </div>

        <div style={{ marginBottom: 12 }}>
          <label htmlFor="n-descripcion">Descripción *</label>
          <textarea
            id="n-descripcion"
            value={descripcion}
            onChange={(evento) => setDescripcion(evento.target.value)}
            placeholder="Detalle de lo que ocurre, desde cuando y a quien afecta"
            minLength={10}
            required
          />
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}
        >
          <div>
            <label htmlFor="n-cliente">Cliente *</label>
            <select
              id="n-cliente"
              value={clienteId}
              onChange={(evento) => {
                setClienteId(evento.target.value);
                // Cambiar de cliente invalida el contacto elegido.
                setContactoId('');
              }}
              // Con una factura elegida el cliente lo fija ella: cambiarlo
              // dejaria el reclamo apuntando a la cuenta equivocada.
              disabled={reclamo !== null}
              required
            >
              <option value="">Selecciona un cliente</option>
              {(clientes.datos?.datos ?? []).map((cliente) => (
                <option key={cliente.id} value={cliente.id}>
                  {cliente.razonSocial}
                </option>
              ))}
            </select>
            {reclamo && (
              <p className="texto-tenue" style={{ margin: '6px 0 0' }}>
                Lo determina la factura.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="n-contacto">Contacto</label>
            <select
              id="n-contacto"
              value={contactoId}
              onChange={(evento) => setContactoId(evento.target.value)}
              disabled={!clienteId}
            >
              <option value="">
                {clienteId ? 'Sin contacto' : 'Elige primero un cliente'}
              </option>
              {(contactos.datos?.datos ?? []).map((contacto) => (
                <option key={contacto.id} value={contacto.id}>
                  {contacto.nombreCompleto}
                  {contacto.esPrincipal ? ' (principal)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 14 }}
        >
          <div>
            <label htmlFor="n-categoria">Categoría</label>
            <select
              id="n-categoria"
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
          </div>

          <div>
            <label htmlFor="n-prioridad">Prioridad</label>
            <select
              id="n-prioridad"
              value={prioridad}
              onChange={(evento) =>
                setPrioridad(evento.target.value as PrioridadTicket)
              }
            >
              {PRIORIDADES_DISPONIBLES.map((valor) => (
                <option key={valor} value={valor}>
                  {etiquetaPrioridad(valor).texto}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="n-canal">Canal</label>
            <select
              id="n-canal"
              value={canal}
              onChange={(evento) => setCanal(evento.target.value)}
            >
              {CANALES.map((valor) => (
                <option key={valor} value={valor}>
                  {TEXTO_CANAL[valor]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="aviso aviso-info" style={{ marginBottom: 14 }}>
          Los plazos de SLA se calculan automáticamente según la prioridad elegida.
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
            {enviando ? 'Guardando...' : 'Crear ticket'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
