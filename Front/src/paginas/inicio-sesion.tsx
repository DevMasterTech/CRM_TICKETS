import { useCallback, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { PantallaEntrada } from '@/componentes/pantalla-entrada';
import { TicketEstatico } from '@/componentes/ticket-estatico';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { ErrorApi } from '@/servicios/cliente-api';

/** Pantalla de acceso. Es la unica ruta publica de la aplicacion. */
export function PaginaInicioSesion() {
  const { usuario, iniciarSesion } = useAutenticacion();
  const ubicacion = useLocation();

  const [identificador, setIdentificador] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  /**
   * Marca que se acaba de entrar y hay que mostrar la transicion.
   *
   * Sin esta bandera, en cuanto `usuario` queda establecido el redirector de
   * abajo saltaria al tablero de inmediato y la animacion no se veria.
   */
  const [mostrandoEntrada, setMostrandoEntrada] = useState(false);

  const terminarEntrada = useCallback(() => setMostrandoEntrada(false), []);

  const destino = (ubicacion.state as { destino?: string } | null)?.destino;

  // Transicion de entrada: se reproduce una vez y luego cede el paso.
  if (usuario && mostrandoEntrada) {
    return (
      <PantallaEntrada
        nombreCompleto={usuario.nombreCompleto}
        rol={usuario.rol}
        alTerminar={terminarEntrada}
      />
    );
  }

  // Ya autenticado (o al recargar estando dentro): al destino original si venia
  // de una ruta protegida, o al tablero.
  if (usuario) {
    return <Navigate to={destino ?? '/tablero'} replace />;
  }

  async function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      await iniciarSesion(identificador, clave);
      setMostrandoEntrada(true);
    } catch (fallo) {
      // El backend no distingue entre usuario inexistente y clave incorrecta,
      // para no permitir enumerar cuentas. El mensaje se muestra tal cual.
      setError(
        fallo instanceof ErrorApi
          ? fallo.mensaje
          : 'No se pudo conectar con el servidor. Verifica que la API este disponible.',
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'linear-gradient(155deg, #0d1622 0%, #1b3453 55%, #12253c 100%)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 56,
          // `wrap-reverse` deja el formulario arriba al apilarse en pantallas
          // estrechas: es lo que el usuario viene a usar.
          flexWrap: 'wrap-reverse',
          width: '100%',
          maxWidth: 880,
        }}
      >
        {/* --- Ticket quieto, sin animacion --- */}
        <div style={{ width: 320, flexShrink: 0 }}>
          <TicketEstatico />
        </div>

        {/* --- Formulario --- */}
        <div style={{ width: '100%', maxWidth: 372 }}>
          <div style={{ marginBottom: 20, color: '#fff' }}>
            <h1 style={{ fontSize: '1.5rem' }}>CRM</h1>
            <p style={{ margin: '6px 0 0', color: '#94a3b8', fontSize: '0.875rem' }}>
              Acceso al sistema de soporte interno
            </p>
          </div>

          <div className="tarjeta tarjeta-cuerpo">
            <form onSubmit={manejarEnvio}>
              <div style={{ marginBottom: 14 }}>
                <label htmlFor="identificador">Usuario o correo</label>
                {/* Sin texto de ejemplo: un usuario real escrito ahi lo estaria
                    publicando a cualquiera que abra la pantalla de acceso. */}
                <input
                  id="identificador"
                  type="text"
                  value={identificador}
                  onChange={(evento) => setIdentificador(evento.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  autoFocus
                />
              </div>

              <div style={{ marginBottom: 18 }}>
                <label htmlFor="clave">Contrasena</label>
                <input
                  id="clave"
                  type="password"
                  value={clave}
                  onChange={(evento) => setClave(evento.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>

              {error && (
                <div className="aviso aviso-error" style={{ marginBottom: 14 }}>
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="boton-primario"
                style={{ width: '100%' }}
                disabled={enviando}
              >
                {enviando ? 'Verificando...' : 'Iniciar sesion'}
              </button>
            </form>
          </div>

          <p
            style={{
              textAlign: 'center',
              color: '#94a3b8',
              fontSize: '0.75rem',
              marginTop: 16,
            }}
          >
            Si olvidaste tu contrasena, contacta al administrador del sistema.
          </p>

          {/* Los clientes no tienen cuenta: consultan su ticket con el codigo
              que les entrega el equipo de soporte. */}
          <div
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: '1px solid rgba(255, 255, 255, 0.12)',
              textAlign: 'center',
            }}
          >
            <p style={{ margin: '0 0 8px', color: '#94a3b8', fontSize: '0.8125rem' }}>
              ¿Eres cliente y quieres saber en que va tu solicitud?
            </p>
            <Link
              to="/seguimiento"
              className="boton-secundario"
              style={{
                display: 'inline-block',
                padding: '8px 16px',
                textDecoration: 'none',
              }}
            >
              Consultar con mi codigo
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
