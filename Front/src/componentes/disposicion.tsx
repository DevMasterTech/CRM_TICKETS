import { NavLink, Outlet } from 'react-router-dom';
import { CampanaNotificaciones } from '@/componentes/campana-notificaciones';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { humanizar } from '@/utilidades/formato';

/** Entradas del menu, con el rol minimo necesario para verlas. */
const ENTRADAS = [
  { ruta: '/tablero', texto: 'Tablero', rolMinimo: 'AGENTE' as const },
  { ruta: '/tickets', texto: 'Tickets', rolMinimo: 'AGENTE' as const },
  { ruta: '/clientes', texto: 'Clientes', rolMinimo: 'AGENTE' as const },
  { ruta: '/usuarios', texto: 'Equipo', rolMinimo: 'SUPERVISOR' as const },
];

/**
 * Gobierno del sistema: solo el superadministrador. Se agrupa aparte del menu
 * operativo porque no forma parte de la atencion de tickets.
 */
const ENTRADAS_GOBIERNO = [
  { ruta: '/sesiones', texto: 'Sesiones', rolMinimo: 'SUPERADMIN' as const },
  { ruta: '/auditoria', texto: 'Auditoria', rolMinimo: 'SUPERADMIN' as const },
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
      {/*
        La barra lateral se fija a la ventana y no acompana al desplazamiento.
        Asi el boton de cerrar sesion queda siempre a la vista abajo a la
        izquierda: antes, en una pagina larga, habia que bajar hasta el final
        para encontrarlo.

        `overflowY: auto` cubre el caso de una ventana muy baja: el menu se
        desplaza dentro de la propia barra en lugar de recortarse.
      */}
      <aside
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          bottom: 0,
          width: 'var(--ancho-barra-lateral)',
          background: '#101a2b',
          color: '#e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
          zIndex: 20,
        }}
      >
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
          <div style={{ marginBottom: 12 }}>
            <CampanaNotificaciones />
          </div>

          <div style={{ fontSize: '0.8125rem', fontWeight: 500, color: '#fff' }}>
            {usuario?.nombreCompleto}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: 10 }}>
            {usuario ? humanizar(usuario.rol) : ''}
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
            Cerrar sesion
          </button>
        </div>
      </aside>

      {/* Al estar la barra fuera del flujo, el contenido se desplaza con un
          margen del ancho de la barra para no quedar debajo de ella. */}
      <main
        style={{
          marginLeft: 'var(--ancho-barra-lateral)',
          minWidth: 0,
          padding: 24,
        }}
      >
        <Outlet />
      </main>
    </div>
  );
}
