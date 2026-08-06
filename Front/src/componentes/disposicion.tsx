import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { etiquetaRol } from '@/utilidades/formato';

/** Entradas del menu, con el rol minimo necesario para verlas. */
const ENTRADAS = [
  { ruta: '/tablero', texto: 'Tablero', rolMinimo: 'AGENTE' as const },
  { ruta: '/tickets', texto: 'Tickets', rolMinimo: 'AGENTE' as const },
  { ruta: '/clientes', texto: 'Clientes', rolMinimo: 'AGENTE' as const },
  { ruta: '/facturas', texto: 'Facturas', rolMinimo: 'AGENTE' as const },
  { ruta: '/usuarios', texto: 'Equipo', rolMinimo: 'ADMINISTRADOR' as const },
];

/**
 * Gobierno del sistema: solo el superadministrador. Se agrupa aparte del menu
 * operativo porque no forma parte de la atencion de tickets.
 */
const ENTRADAS_GOBIERNO = [
  {
    ruta: '/sucursales',
    texto: 'Ciudades y sucursales',
    rolMinimo: 'ADMINISTRADOR' as const,
  },
  { ruta: '/sesiones', texto: 'Sesiones', rolMinimo: 'SUPERADMIN' as const },
  { ruta: '/auditoria', texto: 'Auditoría', rolMinimo: 'SUPERADMIN' as const },
];

/**
 * Estructura comun de las paginas autenticadas: barra lateral, cabecera y area
 * de contenido donde el enrutador inserta cada vista.
 *
 * Ocultar una entrada del menu es solo comodidad visual: quien conozca la URL
 * igual recibira un 403 del backend, que es donde vive la autorizacion real.
 */
export function Disposicion() {
  const { usuario, cerrarSesion, tieneRol } = useAutenticacion();
  const ubicacion = useLocation();

  /**
   * Cajon lateral abierto. Solo tiene efecto en pantallas estrechas: a partir
   * de 860 px la barra esta siempre visible y esta bandera se ignora.
   */
  const [menuAbierto, setMenuAbierto] = useState(false);

  // Navegar cierra el cajon: en un telefono, quedarse abierto tapando la
  // pagina a la que se acaba de entrar obliga a un toque extra siempre.
  useEffect(() => setMenuAbierto(false), [ubicacion.pathname]);

  // Escape cierra, como cualquier capa superpuesta.
  useEffect(() => {
    if (!menuAbierto) return;

    function alPulsarTecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setMenuAbierto(false);
    }

    window.addEventListener('keydown', alPulsarTecla);
    return () => window.removeEventListener('keydown', alPulsarTecla);
  }, [menuAbierto]);

  const visibles = ENTRADAS.filter((entrada) => tieneRol(entrada.rolMinimo));
  const gobierno = ENTRADAS_GOBIERNO.filter((entrada) => tieneRol(entrada.rolMinimo));

  /** Estilo comun de las entradas del menu. */
  const estiloEnlace = ({ isActive }: { isActive: boolean }) => ({
    display: 'block',
    padding: '9px 12px',
    marginBottom: 2,
    borderRadius: 'var(--radio-chico)',
    color: isActive ? '#fff' : '#cbd5e1',
    background: isActive ? 'var(--color-primario)' : 'transparent',
    fontWeight: isActive ? 600 : 400,
    textDecoration: 'none',
    fontSize: '0.875rem',
  });

  return (
    <div style={{ minHeight: '100vh' }}>
      {/* Capa oscura tras el cajon. Solo se pinta en pantallas estrechas (lo
          decide el CSS) y cerrar al pulsarla es lo que se espera de un cajon. */}
      {menuAbierto && (
        <div
          className="capa-menu"
          onClick={() => setMenuAbierto(false)}
          aria-hidden="true"
        />
      )}

      {/*
        La barra lateral se fija a la ventana y no acompana al desplazamiento.
        Asi el boton de cerrar sesión queda siempre a la vista abajo a la
        izquierda: antes, en una página larga, habia que bajar hasta el final
        para encontrarlo.

        En pantallas estrechas se convierte en un cajon deslizante: con 232 px
        fijos, en un telefono no quedaba ancho utilizable para el contenido.

        La estructura vive en CSS (`.barra-lateral`) y no en estilos en linea,
        porque un estilo en linea no se puede cambiar con una consulta de medios.
      */}
      <aside className={`barra-lateral${menuAbierto ? ' abierta' : ''}`}>
        <div style={{ padding: '18px 18px 14px', borderBottom: '1px solid #1e293b' }}>
          <div style={{ fontWeight: 600, fontSize: '1rem', color: '#fff' }}>
            CRM
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>
            Soporte interno
          </div>
        </div>

        <nav style={{ padding: 10, flex: 1 }}>
          {visibles.map((entrada) => (
            <NavLink key={entrada.ruta} to={entrada.ruta} style={estiloEnlace}>
              {entrada.texto}
            </NavLink>
          ))}

          {gobierno.length > 0 && (
            <>
              <div
                style={{
                  margin: '16px 12px 6px',
                  fontSize: '0.6875rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: '#64748b',
                  fontWeight: 600,
                }}
              >
                Gobierno
              </div>
              {gobierno.map((entrada) => (
                <NavLink key={entrada.ruta} to={entrada.ruta} style={estiloEnlace}>
                  {entrada.texto}
                </NavLink>
              ))}
            </>
          )}
        </nav>

        <div style={{ padding: 14, borderTop: '1px solid #1e293b' }}>
          <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#fff' }}>
            {usuario?.nombreCompleto}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 10 }}>
            {usuario ? etiquetaRol(usuario.rol) : ''}
          </div>
          <button
            type="button"
            onClick={() => void cerrarSesion()}
            style={{
              width: '100%',
              background: 'transparent',
              border: '1px solid #334155',
              color: '#cbd5e1',
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Al estar la barra fuera del flujo, el contenido lleva un margen de su
          ancho para no quedar debajo. En pantallas estrechas el CSS lo anula. */}
      <div className="contenido-principal">
        {/*
          Cabecera con el boton de menu a la izquierda y la campana de avisos a
          la derecha, donde se busca por convencion. Antes la campana estaba al
          pie de la barra lateral y su panel se abria hacia arriba, quedando por
          debajo del borde de la ventana.
        */}
        <header className="cabecera">
          <button
            type="button"
            className="boton-menu"
            onClick={() => setMenuAbierto((abierto) => !abierto)}
            aria-label={menuAbierto ? 'Cerrar el menú' : 'Abrir el menú'}
            aria-expanded={menuAbierto}
          >
            {/* Tres barras dibujadas en SVG: sin dependencia de iconos. */}
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          {/* Empuja la campana a la derecha cuando no hay boton de menu. */}
          <div style={{ marginLeft: 'auto' }}>
            <CampanaNotificaciones />
          </div>
        </header>

        <main className="area-trabajo">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
