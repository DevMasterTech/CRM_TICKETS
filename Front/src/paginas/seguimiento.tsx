import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { EtiquetaEstado, EtiquetaPrioridad } from '@/componentes/comunes';
import { TicketEstatico } from '@/componentes/ticket-estatico';
import { usarConsulta } from '@/ganchos/usar-consulta';
import { api } from '@/servicios/cliente-api';
import type { TicketPublico } from '@/tipos/api';
import {
  etiquetaEstado,
  formatearFechaHora,
  formatearFolio,
  humanizar,
} from '@/utilidades/formato';

/**
 * Consulta publica del estado de un ticket. No requiere iniciar sesion.
 *
 * El cliente escribe el codigo que le dio el equipo de soporte y ve en que va su
 * solicitud. Deliberadamente NO se busca por folio: el folio es secuencial
 * (1, 2, 3...) y permitiria recorrer los tickets de todos los clientes.
 */
export function PaginaSeguimiento() {
  const { codigo } = useParams();

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'start center',
        padding: '40px 24px',
        background: 'linear-gradient(155deg, #0d1622 0%, #1b3453 55%, #12253c 100%)',
      }}
    >
      <div style={{ width: '100%', maxWidth: codigo ? 720 : 460 }}>
        <div style={{ textAlign: 'center', marginBottom: 26 }}>
          <div style={{ width: 210, margin: '0 auto 14px' }}>
            <TicketEstatico />
          </div>
          <h1 style={{ color: '#fff', fontSize: '1.375rem' }}>Consulta tu solicitud</h1>
          <p style={{ margin: '6px 0 0', color: '#94a3b8', fontSize: '0.875rem' }}>
            Escribe el codigo que te entrego nuestro equipo de soporte.
          </p>
        </div>

        {codigo ? <Resultado codigo={codigo} /> : <Formulario />}

        <p
          style={{
            textAlign: 'center',
            color: '#7f94b0',
            fontSize: '0.75rem',
            marginTop: 22,
          }}
        >
          ¿Eres parte del equipo? <Link to="/ingresar">Inicia sesion</Link>
        </p>
      </div>
    </div>
  );
}

/** Formulario de entrada del codigo. */
function Formulario() {
  const navegar = useNavigate();
  const [valor, setValor] = useState('');

  function consultar(evento: React.FormEvent) {
    evento.preventDefault();

    // El codigo va en la URL para que el cliente pueda guardarla en favoritos o
    // volver a ella sin escribirlo otra vez.
    const limpio = valor.trim().toUpperCase().replace(/\s/g, '');
    if (limpio) navegar(`/seguimiento/${encodeURIComponent(limpio)}`);
  }

  return (
    <div className="tarjeta tarjeta-cuerpo">
      <form onSubmit={consultar}>
        <label htmlFor="codigo">Codigo de seguimiento</label>
        <input
          id="codigo"
          value={valor}
          onChange={(evento) => setValor(evento.target.value)}
          placeholder="Ejemplo: A7K2-M9XQ"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          required
          autoFocus
          className="texto-mono"
          style={{ letterSpacing: '0.08em' }}
        />

        <p className="texto-tenue" style={{ margin: '8px 0 14px' }}>
          Son ocho caracteres. Puedes escribirlo con o sin guion.
        </p>

        <button type="submit" className="boton-primario" style={{ width: '100%' }}>
          Consultar
        </button>
      </form>
    </div>
  );
}

/** Resultado de la consulta. */
function Resultado({ codigo }: { codigo: string }) {
  const consulta = usarConsulta(
    () => api.obtener<TicketPublico>(`/seguimiento/${encodeURIComponent(codigo)}`),
    [codigo],
  );

  if (consulta.cargando && !consulta.datos) {
    return (
      <div className="tarjeta tarjeta-cuerpo texto-centrado">
        <div className="cargador" style={{ margin: '12px auto' }} />
        <p className="texto-tenue">Buscando tu solicitud...</p>
      </div>
    );
  }

  if (consulta.error) {
    const esLimite = consulta.error.estado === 429;

    return (
      <div className="tarjeta tarjeta-cuerpo">
        <div className="aviso aviso-error">
          {esLimite
            ? 'Demasiadas consultas seguidas. Espera un minuto y vuelve a intentarlo.'
            : 'No encontramos ninguna solicitud con ese codigo. Revisa que este bien escrito.'}
        </div>
        <Link
          to="/seguimiento"
          className="boton-secundario"
          style={{ display: 'block', textAlign: 'center', marginTop: 14 }}
        >
          Probar otro codigo
        </Link>
      </div>
    );
  }

  const ticket = consulta.datos;
  if (!ticket) return null;

  const cerrado = ticket.estado === 'CERRADO' || ticket.estado === 'RESUELTO';

  return (
    <div>
      {/* --- Encabezado --- */}
      <div className="tarjeta" style={{ marginBottom: 14 }}>
        <div className="tarjeta-cuerpo">
          <div className="fila-espaciada" style={{ marginBottom: 10 }}>
            <span className="texto-mono texto-tenue">
              {formatearFolio(ticket.folio)} · {ticket.codigo}
            </span>
            <span className="fila">
              <EtiquetaEstado estado={ticket.estado} />
              <EtiquetaPrioridad prioridad={ticket.prioridad} />
            </span>
          </div>

          <h2 style={{ marginBottom: 8 }}>{ticket.asunto}</h2>

          <div className="texto-suave" style={{ whiteSpace: 'pre-wrap' }}>
            {ticket.descripcion}
          </div>
        </div>

        <div
          className="tarjeta-cuerpo"
          style={{ borderTop: '1px solid var(--color-borde)' }}
        >
          <div
            className="rejilla"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}
          >
            <Dato etiqueta="Solicitado por" valor={ticket.cliente} />
            <Dato
              etiqueta="Atiende"
              valor={ticket.atiendeAhora ?? 'Por asignar'}
            />
            <Dato etiqueta="Categoria" valor={ticket.categoria ?? 'Sin clasificar'} />
            <Dato etiqueta="Recibido por" valor={humanizar(ticket.canal)} />
            <Dato etiqueta="Fecha de ingreso" valor={formatearFechaHora(ticket.creadoEn)} />
            <Dato
              etiqueta={cerrado ? 'Fecha de solucion' : 'Solucion estimada'}
              valor={formatearFechaHora(
                cerrado ? (ticket.resueltoEn ?? ticket.cerradoEn) : ticket.solucionEstimada,
              )}
            />
          </div>
        </div>
      </div>

      {/* --- Avance --- */}
      <div className="tarjeta" style={{ marginBottom: 14 }}>
        <div className="tarjeta-titulo">En que va tu solicitud</div>
        <div className="tarjeta-cuerpo">
          {ticket.avance.map((paso, indice) => {
            const esUltimo = indice === ticket.avance.length - 1;

            return (
              <div key={`${paso.fecha}-${indice}`} style={{ display: 'flex', gap: 14 }}>
                {/* Linea de tiempo: punto y trazo vertical hasta el paso siguiente. */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <div
                    style={{
                      width: 11,
                      height: 11,
                      borderRadius: '50%',
                      marginTop: 5,
                      background: esUltimo
                        ? 'var(--color-primario)'
                        : 'var(--color-borde-fuerte)',
                    }}
                  />
                  {!esUltimo && (
                    <div
                      style={{
                        width: 2,
                        flex: 1,
                        minHeight: 26,
                        background: 'var(--color-borde)',
                      }}
                    />
                  )}
                </div>

                <div style={{ paddingBottom: esUltimo ? 0 : 16, minWidth: 0 }}>
                  <div style={{ fontWeight: esUltimo ? 700 : 500 }}>
                    {etiquetaEstado(paso.estado).texto}
                  </div>
                  <div className="texto-tenue">{formatearFechaHora(paso.fecha)}</div>
                  {paso.detalle && (
                    <div className="texto-suave" style={{ fontSize: '0.8125rem' }}>
                      {paso.detalle}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* --- Comentarios --- */}
      <div className="tarjeta">
        <div className="tarjeta-titulo">
          Mensajes de nuestro equipo ({ticket.comentarios.length})
        </div>

        {ticket.comentarios.length === 0 ? (
          <div className="vacio">
            Todavia no hay mensajes. Te escribiremos en cuanto tengamos novedades.
          </div>
        ) : (
          <div className="tarjeta-cuerpo">
            {ticket.comentarios.map((comentario, indice) => (
              <div
                key={`${comentario.fecha}-${indice}`}
                style={{
                  padding: 12,
                  marginBottom: 10,
                  borderRadius: 'var(--radio-chico)',
                  border: '1px solid var(--color-borde)',
                  background: 'var(--color-superficie-alt)',
                }}
              >
                <div className="fila-espaciada" style={{ marginBottom: 5 }}>
                  <strong style={{ fontSize: '0.8125rem' }}>{comentario.autor}</strong>
                  <span className="texto-tenue">
                    {formatearFechaHora(comentario.fecha)}
                  </span>
                </div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{comentario.cuerpo}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: 16 }}>
        <Link to="/seguimiento" className="boton-secundario" style={{ padding: '9px 18px' }}>
          Consultar otro codigo
        </Link>
      </div>
    </div>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <div className="texto-tenue">{etiqueta}</div>
      <div style={{ fontWeight: 500 }}>{valor}</div>
    </div>
  );
}
