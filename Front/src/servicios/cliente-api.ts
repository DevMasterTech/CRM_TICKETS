import type {
  MetaPaginacion,
  RespuestaError,
  RespuestaExitosa,
} from '@/tipos/api';

/**
 * Cliente HTTP unico de la aplicacion.
 *
 * Concentra el prefijo de la API, el envio del token, el desempaquetado de
 * `{ exito, datos }` y la traduccion de errores. Ningun componente llama a
 * `fetch` directamente: si manana cambia la cabecera de autenticacion o el
 * formato de error, se ajusta aqui y nada mas.
 */

/**
 * Ruta relativa a proposito: en desarrollo la resuelve el proxy de Vite y en
 * produccion nginx. En ambos casos el navegador ve un mismo origen, asi que no
 * hay peticiones cruzadas ni configuracion de CORS que mantener.
 */
const BASE_API = '/api/v1';

const CLAVE_TOKEN = 'crm_tickets_token';

/** Error de API con el codigo estable que envia el backend. */
export class ErrorApi extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
    readonly estado: number,
    readonly detalles?: string[],
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }

  /**
   * Alias en espanol de `message`, para que el resto del codigo se mantenga en
   * un solo idioma sin renunciar a extender Error.
   */
  get mensaje(): string {
    return this.message;
  }

  /** La sesion expiro o fue revocada. */
  get esNoAutorizado(): boolean {
    return this.estado === 401;
  }
}

/** Resultado de una consulta paginada. */
export interface PaginaResultados<T> {
  datos: T[];
  meta: MetaPaginacion;
}

// ---------------------------------------------------------------------------
// Token
// ---------------------------------------------------------------------------

export const almacenToken = {
  leer: (): string | null => localStorage.getItem(CLAVE_TOKEN),
  guardar: (token: string): void => localStorage.setItem(CLAVE_TOKEN, token),
  borrar: (): void => localStorage.removeItem(CLAVE_TOKEN),
};

/**
 * Se notifica a la aplicacion cuando la sesion deja de ser valida, para que
 * redirija al login. Se usa un callback en lugar de importar el enrutador aqui:
 * este modulo no debe depender de React ni de react-router.
 */
let alPerderSesion: (() => void) | null = null;

export function registrarManejadorSesionInvalida(manejador: () => void): void {
  alPerderSesion = manejador;
}

// ---------------------------------------------------------------------------
// Peticiones
// ---------------------------------------------------------------------------

type Metodo = 'GET' | 'POST' | 'PATCH' | 'DELETE';

interface OpcionesPeticion {
  metodo?: Metodo;
  cuerpo?: unknown;
  /** Parametros de consulta. Los valores nulos o vacios se descartan. */
  parametros?: Record<string, string | number | boolean | undefined | null>;
}

async function peticion<T>(ruta: string, opciones: OpcionesPeticion = {}): Promise<T> {
  const { metodo = 'GET', cuerpo, parametros } = opciones;

  const url = new URL(`${BASE_API}${ruta}`, window.location.origin);

  if (parametros) {
    for (const [clave, valor] of Object.entries(parametros)) {
      // Se omiten los vacios para no enviar `?estado=` y que el backend lo
      // rechace por validacion.
      if (valor === undefined || valor === null || valor === '') continue;
      url.searchParams.set(clave, String(valor));
    }
  }

  const token = almacenToken.leer();

  const respuesta = await fetch(url.toString(), {
    method: metodo,
    headers: {
      ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
  });

  // 204 sin contenido: no hay cuerpo que interpretar.
  if (respuesta.status === 204) {
    return undefined as T;
  }

  const texto = await respuesta.text();

  let cargaUtil: unknown;
  try {
    cargaUtil = texto ? JSON.parse(texto) : null;
  } catch {
    // Una respuesta no-JSON viene de nginx o de un fallo de red, no de la API.
    throw new ErrorApi(
      'RESPUESTA_INVALIDA',
      'El servidor devolvio una respuesta inesperada.',
      respuesta.status,
    );
  }

  if (!respuesta.ok) {
    const error = cargaUtil as RespuestaError;

    // Sesion invalida: se limpia el token y se avisa para redirigir al login.
    if (respuesta.status === 401) {
      almacenToken.borrar();
      alPerderSesion?.();
    }

    throw new ErrorApi(
      error?.codigo ?? 'ERROR_DESCONOCIDO',
      error?.mensaje ?? 'Ocurrio un error al comunicarse con el servidor.',
      respuesta.status,
      error?.detalles,
    );
  }

  const exitosa = cargaUtil as RespuestaExitosa<T>;
  return exitosa.datos;
}

/** Igual que `peticion`, pero conservando los metadatos de paginacion. */
async function peticionPaginada<T>(
  ruta: string,
  parametros?: OpcionesPeticion['parametros'],
): Promise<PaginaResultados<T>> {
  const url = new URL(`${BASE_API}${ruta}`, window.location.origin);

  if (parametros) {
    for (const [clave, valor] of Object.entries(parametros)) {
      if (valor === undefined || valor === null || valor === '') continue;
      url.searchParams.set(clave, String(valor));
    }
  }

  const token = almacenToken.leer();

  const respuesta = await fetch(url.toString(), {
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
  });

  const texto = await respuesta.text();
  const cargaUtil = texto ? JSON.parse(texto) : null;

  if (!respuesta.ok) {
    const error = cargaUtil as RespuestaError;

    if (respuesta.status === 401) {
      almacenToken.borrar();
      alPerderSesion?.();
    }

    throw new ErrorApi(
      error?.codigo ?? 'ERROR_DESCONOCIDO',
      error?.mensaje ?? 'Ocurrio un error al comunicarse con el servidor.',
      respuesta.status,
      error?.detalles,
    );
  }

  const exitosa = cargaUtil as RespuestaExitosa<T[]>;

  return {
    datos: exitosa.datos,
    meta:
      exitosa.meta ??
      {
        total: exitosa.datos.length,
        pagina: 1,
        limite: exitosa.datos.length,
        totalPaginas: 1,
        tieneSiguiente: false,
        tieneAnterior: false,
      },
  };
}

export const api = {
  obtener: <T,>(ruta: string, parametros?: OpcionesPeticion['parametros']) =>
    peticion<T>(ruta, { parametros }),

  listar: <T,>(ruta: string, parametros?: OpcionesPeticion['parametros']) =>
    peticionPaginada<T>(ruta, parametros),

  crear: <T,>(ruta: string, cuerpo: unknown) =>
    peticion<T>(ruta, { metodo: 'POST', cuerpo }),

  modificar: <T,>(ruta: string, cuerpo: unknown) =>
    peticion<T>(ruta, { metodo: 'PATCH', cuerpo }),

  eliminar: <T,>(ruta: string) => peticion<T>(ruta, { metodo: 'DELETE' }),
};
