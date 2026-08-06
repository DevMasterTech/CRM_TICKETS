import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AvisoConexion } from '@/componentes/aviso-conexion';
import { Cargando } from '@/componentes/comunes';
import { Disposicion } from '@/componentes/disposicion';
import { useAutenticacion } from '@/contexto/contexto-autenticacion';
import { PaginaAuditoria } from '@/paginas/auditoria';
import { PaginaClienteDetalle } from '@/paginas/cliente-detalle';
import { PaginaClientesListado } from '@/paginas/clientes-listado';
import { PaginaFacturaDetalle } from '@/paginas/factura-detalle';
import { PaginaFacturas } from '@/paginas/facturas';
import { PaginaInicioSesion } from '@/paginas/inicio-sesion';
import { PaginaSeguimiento } from '@/paginas/seguimiento';
import { PaginaSesiones } from '@/paginas/sesiones';
import { PaginaSucursales } from '@/paginas/sucursales';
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
  if (cargando) return <Cargando mensaje="Verificando sesión..." />;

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
    <>
      {/* Fuera del enrutador: el estado de la red no depende de la pantalla. */}
      <AvisoConexion />
      <Rutas />
    </>
  );
}

function Rutas() {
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

        <Route path="/facturas" element={<PaginaFacturas />} />
        <Route path="/facturas/:numero" element={<PaginaFacturaDetalle />} />

        <Route path="/clientes" element={<PaginaClientesListado />} />
        <Route path="/clientes/:id" element={<PaginaClienteDetalle />} />

        <Route
          path="/usuarios"
          element={
            <RutaProtegida rolMinimo="ADMINISTRADOR">
              <PaginaUsuarios />
            </RutaProtegida>
          }
        />

        {/* Gobierno del sistema. Ciudades y sucursales es de ADMINISTRADOR
            hacia arriba (el superadministrador tambien pasa esa comprobacion
            por la jerarquia de roles); sesiones y auditoria son exclusivas
            del superadministrador. */}
        <Route
          path="/sucursales"
          element={
            <RutaProtegida rolMinimo="ADMINISTRADOR">
              <PaginaSucursales />
            </RutaProtegida>
          }
        />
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
