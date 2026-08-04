import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  almacenToken,
  api,
  registrarManejadorSesionInvalida,
} from '@/servicios/cliente-api';
import type { Rol, SesionIniciada, UsuarioAutenticado } from '@/tipos/api';

interface ValorContexto {
  usuario: UsuarioAutenticado | null;
  cargando: boolean;
  /** Acepta nombre de usuario o correo como identificador. */
  iniciarSesion: (identificador: string, clave: string) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  /**
   * Comprueba el rol respetando la jerarquia
   * SUPERADMIN > ADMINISTRADOR > SUPERVISOR > AGENTE.
   */
  tieneRol: (minimo: Rol) => boolean;
}

const Contexto = createContext<ValorContexto | null>(null);

/** Jerarquia de roles, espejo de la que aplica el backend. */
const NIVEL: Record<Rol, number> = {
  AGENTE: 1,
  SUPERVISOR: 2,
  ADMINISTRADOR: 3,
  SUPERADMIN: 4,
};

/**
 * Estado de sesion de la aplicacion.
 *
 * El token se guarda en localStorage y el perfil se revalida contra la API al
 * arrancar. Nunca se confia en datos del usuario cacheados en el navegador para
 * decidir permisos: la interfaz solo oculta lo que no corresponde, mientras que
 * la autorizacion real la impone el backend en cada peticion.
 */
export function ProveedorAutenticacion({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioAutenticado | null>(null);
  const [cargando, setCargando] = useState(true);

  const cerrarSesion = useCallback(async () => {
    // Se avisa al servidor para que revoque la sesion: borrar el token solo del
    // navegador dejaria un token todavia valido si alguien lo hubiera copiado.
    try {
      await api.crear<void>('/autenticacion/cerrar-sesion', {});
    } catch {
      // Si la peticion falla (sin red, token ya vencido), igual se limpia la
      // sesion local: el usuario pidio salir y debe salir.
    } finally {
      almacenToken.borrar();
      setUsuario(null);
    }
  }, []);

  // Si cualquier peticion recibe 401, se limpia la sesion aqui.
  useEffect(() => {
    registrarManejadorSesionInvalida(() => setUsuario(null));
  }, []);

  // Al arrancar, se valida el token existente pidiendo el perfil. Asi un token
  // vencido o revocado no deja la interfaz en un estado falso de "conectado".
  useEffect(() => {
    let cancelado = false;

    async function recuperarSesion() {
      if (!almacenToken.leer()) {
        setCargando(false);
        return;
      }

      try {
        const perfil = await api.obtener<UsuarioAutenticado>('/autenticacion/perfil');
        if (!cancelado) setUsuario(perfil);
      } catch {
        // El cliente ya borro el token en el 401.
        if (!cancelado) setUsuario(null);
      } finally {
        if (!cancelado) setCargando(false);
      }
    }

    void recuperarSesion();

    return () => {
      cancelado = true;
    };
  }, []);

  /** @param identificador Nombre de usuario o correo, indistintamente. */
  const iniciarSesion = useCallback(async (identificador: string, clave: string) => {
    const sesion = await api.crear<SesionIniciada>('/autenticacion/iniciar-sesion', {
      identificador,
      clave,
    });

    almacenToken.guardar(sesion.token);
    setUsuario(sesion.usuario);
  }, []);

  const tieneRol = useCallback(
    (minimo: Rol) => (usuario ? NIVEL[usuario.rol] >= NIVEL[minimo] : false),
    [usuario],
  );

  const valor = useMemo(
    () => ({ usuario, cargando, iniciarSesion, cerrarSesion, tieneRol }),
    [usuario, cargando, iniciarSesion, cerrarSesion, tieneRol],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAutenticacion(): ValorContexto {
  const contexto = useContext(Contexto);

  if (!contexto) {
    throw new Error(
      'useAutenticacion debe usarse dentro de <ProveedorAutenticacion>.',
    );
  }

  return contexto;
}
