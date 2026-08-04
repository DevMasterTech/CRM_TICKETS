import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Cargando } from '@/componentes/comunes';
import { Disposicion } from '@/componentes/disposicion';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { PaginaAuditoria } from '@/paginas/auditoria';
import { PaginaClienteDetalle } from '@/paginas/cliente-detalle';
import { PaginaClientesListado } from '@/paginas/clientes-listado';
import { PaginaInicioSesion } from '@/paginas/inicio-sesion';
import { PaginaSeguimiento } from '@/paginas/seguimiento';
import { PaginaSesiones } from '@/paginas/sesiones';
import { PaginaTablero } from '@/paginas/tablero';
import { PaginaTicketDetalle } from '@/paginas/ticket-detalle';
import { PaginaTicketsListado } from '@/paginas/tickets-listado';
import { PaginaUsuarios } from '@/paginas/usuarios';
import type { Rol } from '@/tipos/api';

/**
 * Restringe una rama de rutas a usuarios autenticados.
 *
 * Es solo una comodidad de navegacion: el backend valida el token y el rol en
 * cada peticion, asi que saltarse esta comprobacion no da acceso a ningun dato.
 */
function RutaProtegida({
  children,
  rolMinimo,
}: {
  children: ReactNode;
  rolMinimo?: Rol;
}) {
  const { usuario, cargando, tieneRol } = useAutenticacion();
  const ubicacion = useLocation();

  // Mientras se revalida el token no se decide nada: redirigir aqui expulsaria
  // al usuario en cada recarga de pagina.
  if (cargando) return <Cargando mensaje="Verificando sesion..." />;

  if (!usuario) {
    // Se recuerda el destino para volver a el despues de iniciar sesion.
    return (
      <Navigate to="/ingresar" replace state={{ destino: ubicacion.pathname }} />
    );
  }

  if (rolMinimo && !tieneRol(rolMinimo)) {
    return <Navigate to="/tablero" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      <Route path="/ingresar" element={<PaginaInicioSesion />} />

      {/* Consulta publica: fuera de <RutaProtegida>, sin token ni sesion. Es
          para los clientes, que no tienen cuenta en el sistema. */}
      <Route path="/seguimiento" element={<PaginaSeguimiento />} />
      <Route path="/seguimiento/:codigo" element={<PaginaSeguimiento />} />

      <Route
        element={
          <RutaProtegida>
            <Disposicion />
          </RutaProtegida>
        }
      >
        <Route path="/tablero" element={<PaginaTablero />} />

        <Route path="/tickets" element={<PaginaTicketsListado />} />
        <Route path="/tickets/:id" element={<PaginaTicketDetalle />} />

        <Route path="/clientes" element={<PaginaClientesListado />} />
        <Route path="/clientes/:id" element={<PaginaClienteDetalle />} />

        <Route
          path="/usuarios"
          element={
            <RutaProtegida rolMinimo="SUPERVISOR">
              <PaginaUsuarios />
            </RutaProtegida>
          }
        />

        {/* Gobierno del sistema: exclusivo del superadministrador. */}
        <Route
          path="/sesiones"
          element={
            <RutaProtegida rolMinimo="SUPERADMIN">
              <PaginaSesiones />
            </RutaProtegida>
          }
        />
        <Route
          path="/auditoria"
          element={
            <RutaProtegida rolMinimo="SUPERADMIN">
              <PaginaAuditoria />
            </RutaProtegida>
          }
        />
      </Route>

      {/* Raiz y rutas desconocidas van al tablero. */}
      <Route path="/" element={<Navigate to="/tablero" replace />} />
      <Route path="*" element={<Navigate to="/tablero" replace />} />
    </Routes>
  );
}
