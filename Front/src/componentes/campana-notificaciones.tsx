import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/servicios/cliente-api';
import type { Notificacion } from '@/tipos/api';
import { formatearFechaHora } from '@/utilidades/formato';

/** Cada cuanto se consulta el contador de avisos sin leer. */
const INTERVALO_SONDEO_MS = 60_000;

/**
 * Campana de notificaciones.
 *
 * Consulta periodicamente el contador de avisos sin leer. Se usa sondeo y no
 * WebSockets a proposito: para un panel interno con alertas cuya urgencia se
 * mide en horas, un sondeo por minuto es suficiente y evita mantener conexiones
 * persistentes, reconexiones y estado en el servidor.
 */
export function CampanaNotificaciones() {
  const navegar = useNavigate();

  const [abierto, setAbierto] = useState(false);
  const [noLeidas, setNoLeidas] = useState(0);
  const [avisos, setAvisos] = useState<Notificacion[]>([]);
  const [cargando, setCargando] = useState(false);

  const contenedor = useRef<HTMLDivElement>(null);

  const consultarContador = useCallback(async () => {
    try {
      const resultado = await api.obtener<{ noLeidas: number }>(
        '/notificaciones/sin-leer',
      );
      setNoLeidas(resultado.noLeidas);
    } catch {
      // Un fallo del sondeo no debe molestar al usuario: se reintenta al
      // siguiente ciclo.
    }
  }, []);

  // Sondeo del contador.
  useEffect(() => {
    void consultarContador();

    const temporizador = setInterval(() => void consultarContador(), INTERVALO_SONDEO_MS);
    return () => clearInterval(temporizador);
  }, [consultarContador]);

  // Cierre al pulsar fuera del panel.
  useEffect(() => {
    if (!abierto) return;

    function alPulsarFuera(evento: MouseEvent) {
      if (!contenedor.current?.contains(evento.target as Node)) {
        setAbierto(false);
      }
    }

    document.addEventListener('mousedown', alPulsarFuera);
    return () => document.removeEventListener('mousedown', alPulsarFuera);
  }, [abierto]);

  async function alternar() {
    const abrir = !abierto;
    setAbierto(abrir);

    // La lista se carga al abrir, no en cada sondeo: solo hace falta el
    // contador para pintar el indicador.
    if (!abrir) return;

    setCargando(true);
    try {
      const pagina = await api.listar<Notificacion>('/notificaciones', { limite: 15 });
      setAvisos(pagina.datos);
    } catch {
      setAvisos([]);
    } finally {
      setCargando(false);
    }
  }

  async function marcarLeida(aviso: Notificacion) {
    if (aviso.leidaEn === null) {
      try {
        await api.modificar(`/notificaciones/${aviso.id}/leer`, {});
        setAvisos((previos) =>
          previos.map((elemento) =>
            elemento.id === aviso.id
              ? { ...elemento, leidaEn: new Date().toISOString() }
              : elemento,
          ),
        );
        setNoLeidas((previo) => Math.max(0, previo - 1));
      } catch {
        // Si falla, el aviso simplemente sigue sin leer.
      }
    }

    if (aviso.ticketId) {
      setAbierto(false);
      navegar(`/tickets/${aviso.ticketId}`);
    }
  }

  async function marcarTodas() {
    try {
      await api.modificar('/notificaciones/leer-todas', {});
      const ahora = new Date().toISOString();
      setAvisos((previos) =>
        previos.map((aviso) => ({ ...aviso, leidaEn: aviso.leidaEn ?? ahora })),
      );
      setNoLeidas(0);
    } catch {
      // Sin cambios visibles si falla.
    }
  }

  return (
    <div ref={contenedor} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => void alternar()}
        aria-label={`Notificaciones${noLeidas > 0 ? `: ${noLeidas} sin leer` : ''}`}
        style={{
          position: 'relative',
          width: '100%',
          background: 'transparent',
          border: '1px solid #334155',
          color: '#cbd5e1',
          textAlign: 'left',
        }}
      >
        Avisos
        {noLeidas > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -6,
              right: -6,
              minWidth: 19,
              height: 19,
              padding: '0 5px',
              borderRadius: 999,
              background: 'var(--color-peligro)',
              color: '#fff',
              fontSize: 11,
              fontWeight: 700,
              lineHeight: '19px',
              textAlign: 'center',
            }}
          >
            {noLeidas > 99 ? '99+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div
          className="tarjeta"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            left: 0,
            width: 340,
            maxHeight: 420,
            overflowY: 'auto',
            zIndex: 40,
            boxShadow: 'var(--sombra-media)',
          }}
        >
          <div className="tarjeta-titulo fila-espaciada" style={{ padding: '11px 14px' }}>
            <span style={{ fontSize: '0.875rem' }}>Notificaciones</span>
            {noLeidas > 0 && (
              <button
                type="button"
                className="boton-texto"
                style={{ fontSize: '0.75rem' }}
                onClick={() => void marcarTodas()}
              >
                Marcar todas
              </button>
            )}
          </div>

          {cargando ? (
            <div className="vacio" style={{ padding: 24 }}>
              Cargando...
            </div>
          ) : avisos.length === 0 ? (
            <div className="vacio" style={{ padding: 24 }}>
              No tienes notificaciones.
            </div>
          ) : (
            avisos.map((aviso) => (
              <button
                key={aviso.id}
                type="button"
                onClick={() => void marcarLeida(aviso)}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  padding: '11px 14px',
                  border: 'none',
                  borderBottom: '1px solid var(--color-borde)',
                  borderRadius: 0,
                  // Las no leidas se destacan con un fondo tenue.
                  background:
                    aviso.leidaEn === null ? 'var(--color-primario-claro)' : 'transparent',
                  cursor: aviso.ticketId ? 'pointer' : 'default',
                }}
              >
                <div
                  style={{
                    fontWeight: aviso.leidaEn === null ? 600 : 500,
                    fontSize: '0.8125rem',
                    marginBottom: 3,
                  }}
                >
                  {aviso.titulo}
                </div>
                <div
                  className="texto-suave"
                  style={{ fontSize: '0.75rem', whiteSpace: 'pre-wrap' }}
                >
                  {aviso.cuerpo}
                </div>
                <div className="fila-espaciada" style={{ marginTop: 5 }}>
                  <span className="texto-tenue" style={{ fontSize: '0.6875rem' }}>
                    {formatearFechaHora(aviso.creadoEn)}
                  </span>
                  {aviso.correoEnviadoEn && (
                    <span className="texto-tenue" style={{ fontSize: '0.6875rem' }}>
                      correo enviado
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
