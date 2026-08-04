import { useState } from 'react';
import { AvisoError, Modal } from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, api } from '@/servicios/cliente-api';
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
  TELEFONO: 'Telefono',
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
      await api.crear<Ticket>('/tickets', {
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

      alGuardar();
    } catch (fallo) {
      setError(
        fallo instanceof ErrorApi
          ? fallo
          : new ErrorApi('ERROR_RED', 'No se pudo crear el ticket.', 0),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Nuevo ticket" alCerrar={alCerrar} ancho={620}>
      <form onSubmit={manejarEnvio}>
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
          <label htmlFor="n-descripcion">Descripcion *</label>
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
              required
            >
              <option value="">Selecciona un cliente</option>
              {(clientes.datos?.datos ?? []).map((cliente) => (
                <option key={cliente.id} value={cliente.id}>
                  {cliente.razonSocial}
                </option>
              ))}
            </select>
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
            <label htmlFor="n-categoria">Categoria</label>
            <select
              id="n-categoria"
              value={categoriaId}
              onChange={(evento) => setCategoriaId(evento.target.value)}
            >
              <option value="">Sin categoria</option>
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
          Los plazos de SLA se calculan automaticamente segun la prioridad elegida.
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
