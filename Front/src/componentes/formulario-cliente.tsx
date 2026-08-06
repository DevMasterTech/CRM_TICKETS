import { useState } from 'react';
import { AvisoError, Modal } from '@/componentes/comunes';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { ErrorApi, aErrorApi, api } from '@/servicios/cliente-api';
import type { Ciudad, Cliente, Sucursal } from '@/tipos/api';

/**
 * Alta y edicion de cliente en un mismo formulario.
 *
 * Los campos y sus validaciones son identicos en los dos casos, asi que tener
 * dos formularios obligaria a corregir cada regla dos veces: el dia que cambie
 * el formato del RUC, uno de los dos se quedaria atras.
 *
 * Vive en `componentes/` y no dentro de una pagina porque lo usan dos: el
 * listado (para crear) y la ficha del cliente (para editar).
 */
export function FormularioCliente({
  cliente,
  alCerrar,
  alGuardar,
}: {
  /** Cliente a editar, o null para dar de alta uno nuevo. */
  cliente: Cliente | null;
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const editando = cliente !== null;

  const [razonSocial, setRazonSocial] = useState(cliente?.razonSocial ?? '');
  const [identificacion, setIdentificacion] = useState(cliente?.identificacion ?? '');
  const [correo, setCorreo] = useState(cliente?.correo ?? '');
  const [telefono, setTelefono] = useState(cliente?.telefono ?? '');
  const [direccion, setDireccion] = useState(cliente?.direccion ?? '');
  const [ciudadId, setCiudadId] = useState(cliente?.ciudadId ?? '');
  const [sucursalId, setSucursalId] = useState(cliente?.sucursalId ?? '');
  const [notas, setNotas] = useState(cliente?.notas ?? '');

  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  const ciudades = usarConsulta(() => api.obtener<Ciudad[]>('/catalogos/ciudades'), []);

  /**
   * Sucursales de la ciudad elegida, y todas si no se eligio ninguna.
   *
   * No se obliga a que la sucursal este en la ciudad del cliente: uno de Milagro
   * puede atenderse desde Guayaquil. Filtrar por ciudad es solo una ayuda para
   * encontrarla antes, no una restriccion.
   */
  const sucursales = usarConsulta(
    () =>
      api.obtener<Sucursal[]>('/catalogos/sucursales', {
        ciudadId: ciudadId || undefined,
      }),
    [ciudadId],
  );

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    const cuerpo = {
      razonSocial,
      identificacion,
      correo,
      telefono,
      direccion,
      ciudadId,
      sucursalId,
      // Las notas son opcionales. Al editar se envia null para poder vaciarlas;
      // al crear se omiten, que es lo que espera el DTO.
      notas: notas || (editando ? null : undefined),
    };

    try {
      if (editando) {
        await api.modificar<Cliente>(`/clientes/${cliente.id}`, cuerpo);
      } else {
        await api.crear<Cliente>('/clientes', cuerpo);
      }

      alGuardar();
    } catch (fallo) {
      setError(aErrorApi(fallo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo={editando ? 'Editar cliente' : 'Nuevo cliente'} alCerrar={alCerrar}>
      <form onSubmit={manejarEnvio}>
        <div style={{ marginBottom: 12 }}>
          <label htmlFor="cl-razon">Razón social / Nombre *</label>
          <input
            id="cl-razon"
            value={razonSocial}
            onChange={(evento) => setRazonSocial(evento.target.value)}
            placeholder="Empresa S.A. o nombre de la persona"
            minLength={2}
            maxLength={200}
            required
            autoFocus
          />
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}
        >
          <div>
            <label htmlFor="cl-ident">Cédula / RUC *</label>
            <input
              id="cl-ident"
              value={identificacion}
              onChange={(evento) =>
                setIdentificacion(evento.target.value.replace(/\D/g, ''))
              }
              placeholder="1792146739001"
              inputMode="numeric"
              pattern="\d{10}|\d{13}"
              maxLength={13}
              title="Cédula (10 dígitos) o RUC (13 dígitos). Solo números."
              required
            />
          </div>

          <div>
            <label htmlFor="cl-correo">Correo *</label>
            <input
              id="cl-correo"
              type="email"
              value={correo}
              onChange={(evento) => setCorreo(evento.target.value)}
              placeholder="contacto@empresa.com"
              required
            />
          </div>
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}
        >
          <div>
            <label htmlFor="cl-ciudad">Ciudad *</label>
            <select
              id="cl-ciudad"
              value={ciudadId}
              onChange={(evento) => {
                setCiudadId(evento.target.value);
                // Cambiar de ciudad reinicia la sucursal: la elegida podria no
                // estar en la lista filtrada de la ciudad nueva.
                setSucursalId('');
              }}
              required
            >
              <option value="">Selecciona una ciudad</option>
              {(ciudades.datos ?? []).map((ciudad) => (
                <option key={ciudad.id} value={ciudad.id}>
                  {ciudad.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cl-sucursal">Sucursal que lo atiende *</label>
            <select
              id="cl-sucursal"
              value={sucursalId}
              onChange={(evento) => setSucursalId(evento.target.value)}
              required
            >
              <option value="">Selecciona una sucursal</option>
              {(sucursales.datos ?? []).map((sucursal) => (
                <option key={sucursal.id} value={sucursal.id}>
                  {sucursal.nombre}
                  {/* Se indica la ciudad cuando no coincide con la del cliente,
                      para que se vea que se atiende desde otra plaza. */}
                  {ciudadId && sucursal.ciudadId !== ciudadId
                    ? ` (${sucursal.ciudad.nombre})`
                    : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          className="rejilla"
          style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}
        >
          <div>
            <label htmlFor="cl-telefono">Teléfono *</label>
            <input
              id="cl-telefono"
              value={telefono}
              onChange={(evento) => setTelefono(evento.target.value.replace(/\D/g, ''))}
              placeholder="0991234567"
              inputMode="numeric"
              pattern="\d{7,15}"
              minLength={7}
              maxLength={15}
              title="Solo números, entre 7 y 15 dígitos."
              required
            />
          </div>

          <div>
            <label htmlFor="cl-direccion">Dirección *</label>
            <input
              id="cl-direccion"
              value={direccion}
              onChange={(evento) => setDireccion(evento.target.value)}
              required
            />
          </div>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label htmlFor="cl-notas">Notas internas</label>
          <textarea
            id="cl-notas"
            value={notas}
            onChange={(evento) => setNotas(evento.target.value)}
            placeholder="Observaciones sobre la cuenta. El cliente nunca las ve."
            rows={2}
            maxLength={5000}
          />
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
            {enviando ? 'Guardando...' : editando ? 'Guardar cambios' : 'Crear cliente'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
