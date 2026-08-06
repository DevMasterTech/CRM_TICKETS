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

/**
 * Tiempo maximo de espera por respuesta.
 *
 * Sin limite, una peticion contra un servidor caido puede quedarse colgada
 * indefinidamente y el usuario ve un cargador eterno sin saber que pasa.
 */
const ESPERA_MAXIMA_MS = 20_000;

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

  /**
   * El problema es de comunicacion, no del contenido de la peticion.
   *
   * Sirve para decidir si tiene sentido ofrecer "Reintentar": reintentar un 409
   * dara el mismo resultado, reintentar una caida de red puede funcionar.
   */
  get esDeConexion(): boolean {
    return this.estado === 0 || this.estado === 502 || this.estado === 503 ||
      this.estado === 504;
  }
}

/**
 * Traduce un fallo de comunicacion a un mensaje que le diga al usuario que
 * hacer.
 *
 * Se distingue el caso sin internet del servidor caido porque la accion es
 * distinta: en el primero hay que revisar la propia conexion, en el segundo hay
 * que avisar a quien administra el sistema.
 */
function errorDeRed(fallo: unknown): ErrorApi {
  // `navigator.onLine` en false es concluyente: el sistema operativo confirma
  // que no hay red. En true no garantiza salida a internet, asi que solo se usa
  // para descartar, nunca para afirmar que la red funciona.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return new ErrorApi(
      'SIN_CONEXION',
      'Sin conexión a internet. Revisa tu red y vuelve a intentarlo.',
      0,
    );
  }

  if (fallo instanceof DOMException && fallo.name === 'AbortError') {
    return new ErrorApi(
      'TIEMPO_AGOTADO',
      'El servidor tardo demasiado en responder. Vuelve a intentarlo.',
      0,
    );
  }

  return new ErrorApi(
    'SERVIDOR_NO_RESPONDE',
    'No se pudo conectar con el servidor. Puede estar apagado o reiniciandose.',
    0,
  );
}

/** Mensaje para los fallos del servidor, que no traen cuerpo util. */
function mensajeDeServidor(estado: number): string | null {
  // nginx responde estos tres cuando la API no esta disponible detras de el, y
  // en ese caso el cuerpo es una pagina HTML de nginx, no un error de la API.
  if (estado === 502 || estado === 503 || estado === 504) {
    return 'El servidor no esta respondiendo. Puede estar reiniciandose; espera un momento.';
  }

  if (estado >= 500) {
    return 'El servidor tuvo un problema al procesar la solicitud. Si se repite, avisa al administrador.';
  }

  return null;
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

/** Arma la URL con los parametros de consulta ya depurados. */
function construirUrl(ruta: string, parametros?: OpcionesPeticion['parametros']): string {
  const url = new URL(`${BASE_API}${ruta}`, window.location.origin);

  if (parametros) {
    for (const [clave, valor] of Object.entries(parametros)) {
      // Se omiten los vacios para no enviar `?estado=` y que el backend lo
      // rechace por validacion.
      if (valor === undefined || valor === null || valor === '') continue;
      url.searchParams.set(clave, String(valor));
    }
  }

  return url.toString();
}

/**
 * Envia la peticion y devuelve el sobre `{ exito, datos, meta }` ya
 * interpretado.
 *
 * Concentra aqui TODO el manejo de fallos de comunicacion: un `fetch` que no
 * llega a destino lanza un TypeError crudo, y sin este envoltorio ese error
 * seco llegaria a la interfaz como "Failed to fetch", que no le dice nada al
 * usuario. Cada pantalla recibe siempre un ErrorApi con un mensaje accionable.
 */
async function enviar<T>(
  ruta: string,
  opciones: OpcionesPeticion = {},
): Promise<RespuestaExitosa<T>> {
  const { metodo = 'GET', cuerpo, parametros } = opciones;

  const token = almacenToken.leer();

  let respuesta: Response;
  try {
    respuesta = await fetch(construirUrl(ruta, parametros), {
      method: metodo,
      headers: {
        ...(cuerpo !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }),
      signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
    });
  } catch (fallo) {
    // Sin red, servidor caido o espera agotada: no hubo respuesta que leer.
    throw errorDeRed(fallo);
  }

  // 204 sin contenido: no hay cuerpo que interpretar.
  if (respuesta.status === 204) {
    return { exito: true, datos: undefined as T };
  }

  const texto = await respuesta.text().catch(() => '');

  let cargaUtil: unknown = null;
  try {
    cargaUtil = texto ? JSON.parse(texto) : null;
  } catch {
    // Cuerpo que no es JSON. Viene de nginx (la API no esta detras) y no de la
    // API, asi que se ignora y se usa el codigo de estado para explicarlo.
    cargaUtil = null;
  }

  if (!respuesta.ok) {
    const error = cargaUtil as RespuestaError | null;

    // Sesion invalida: se limpia el token y se avisa para redirigir al acceso.
    if (respuesta.status === 401) {
      almacenToken.borrar();
      alPerderSesion?.();
    }

    // El mensaje de la API manda cuando existe; si no lo hay (una pagina de
    // error de nginx, por ejemplo) se explica segun el codigo de estado.
    const mensaje =
      error?.mensaje ??
      mensajeDeServidor(respuesta.status) ??
      'Ocurrio un error al comunicarse con el servidor.';

    throw new ErrorApi(
      error?.codigo ?? 'ERROR_DESCONOCIDO',
      mensaje,
      respuesta.status,
      error?.detalles,
    );
  }

  if (cargaUtil === null) {
    throw new ErrorApi(
      'RESPUESTA_INVALIDA',
      'El servidor devolvio una respuesta inesperada.',
      respuesta.status,
    );
  }

  return cargaUtil as RespuestaExitosa<T>;
}

async function peticion<T>(ruta: string, opciones: OpcionesPeticion = {}): Promise<T> {
  const sobre = await enviar<T>(ruta, opciones);
  return sobre.datos;
}

/** Igual que `peticion`, pero conservando los metadatos de paginacion. */
async function peticionPaginada<T>(
  ruta: string,
  parametros?: OpcionesPeticion['parametros'],
): Promise<PaginaResultados<T>> {
  const sobre = await enviar<T[]>(ruta, { parametros });
  const datos = sobre.datos ?? [];

  return {
    datos,
    meta:
      sobre.meta ??
      {
        total: datos.length,
        pagina: 1,
        limite: datos.length,
        totalPaginas: 1,
        tieneSiguiente: false,
        tieneAnterior: false,
      },
  };
}

/**
 * Normaliza cualquier fallo a un ErrorApi con mensaje presentable.
 *
 * Existe para que ninguna pantalla tenga que inventar su propio texto de
 * respaldo: si cada `catch` escribiera el suyo, el mismo problema se explicaria
 * distinto en cada formulario. Los fallos de comunicacion ya llegan
 * clasificados desde `enviar`; esto cubre lo verdaderamente inesperado.
 */
export function aErrorApi(fallo: unknown): ErrorApi {
  if (fallo instanceof ErrorApi) return fallo;

  // Un TypeError de fetch que se escapara por otra via sigue siendo un fallo de
  // comunicacion, no un error de programacion.
  if (fallo instanceof TypeError || fallo instanceof DOMException) {
    return errorDeRed(fallo);
  }

  return new ErrorApi(
    'ERROR_INESPERADO',
    fallo instanceof Error && fallo.message
      ? fallo.message
      : 'Ocurrio un error inesperado. Vuelve a intentarlo.',
    0,
  );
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
