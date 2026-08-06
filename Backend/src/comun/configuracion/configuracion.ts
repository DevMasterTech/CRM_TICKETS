/**
 * Configuracion centralizada de la aplicacion.
 *
 * SRP: este archivo tiene una unica responsabilidad, traducir variables de
 * entorno a un objeto tipado. Ningun otro modulo lee `process.env`
 * directamente, de modo que agregar o renombrar una variable se resuelve
 * en un solo lugar.
 */

/** Lee una variable obligatoria y falla al arrancar si no esta definida. */
function requerida(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor || valor.trim() === '') {
    throw new Error(
      `Falta la variable de entorno obligatoria "${nombre}". ` +
        'Copia .env.example como .env y completa los valores.',
    );
  }
  return valor;
}

/** Lee una variable numerica con valor por defecto. */
function numero(nombre: string, porDefecto: number): number {
  const valor = process.env[nombre];
  if (!valor) return porDefecto;
  const convertido = Number(valor);
  if (Number.isNaN(convertido)) {
    throw new Error(`La variable de entorno "${nombre}" debe ser numerica.`);
  }
  return convertido;
}

/** Lee una variable booleana. Solo "true" activa; cualquier otra cosa desactiva. */
function booleano(nombre: string, porDefecto = false): boolean {
  const valor = process.env[nombre];
  if (valor === undefined || valor === '') return porDefecto;
  return valor.trim().toLowerCase() === 'true';
}

export const configuracion = () => ({
  entorno: process.env.ENTORNO ?? 'desarrollo',
  esProduccion: process.env.ENTORNO === 'produccion',

  api: {
    puerto: numero('PUERTO', 3000),
    prefijo: process.env.PREFIJO_API ?? 'api/v1',
    origenesPermitidos: (process.env.ORIGENES_PERMITIDOS ?? 'http://localhost:5173')
      .split(',')
      .map((origen) => origen.trim())
      .filter(Boolean),
  },

  baseDatos: {
    url: requerida('DATABASE_URL'),
  },

  autenticacion: {
    jwtSecreto: requerida('JWT_SECRETO'),
    jwtExpiracion: process.env.JWT_EXPIRACION ?? '8h',
    bcryptRondas: numero('BCRYPT_RONDAS', 12),
  },

  correo: {
    // Deshabilitado por defecto: sin credenciales validas, cada intento de
    // envio fallaria y llenaria el registro de errores.
    habilitado: booleano('CORREO_HABILITADO', false),
    host: process.env.CORREO_HOST ?? 'smtp.gmail.com',
    puerto: numero('CORREO_PUERTO', 587),
    usuario: process.env.CORREO_USUARIO ?? '',
    // Gmail entrega la contrasena de aplicacion con espacios; SMTP no los admite.
    clave: (process.env.CORREO_CLAVE ?? '').replace(/\s/g, ''),
    remitente: process.env.CORREO_REMITENTE ?? 'CRM de Tickets <no-reply@localhost>',
  },

  notificaciones: {
    horasTicketEstancado: numero('HORAS_TICKET_ESTANCADO', 24),
    minutosRevision: numero('MINUTOS_REVISION_TICKETS', 15),
    urlAplicacion: process.env.URL_APLICACION ?? 'http://localhost:8080',
  },

  /**
   * ERP Insoft, para consultar facturas.
   *
   * La credencial vive SOLO aqui, en el backend. Nunca se envia al navegador:
   * da acceso de lectura a clientes, ventas, costos y utilidades de toda la
   * empresa, asi que el frontend consulta al CRM y el CRM consulta al ERP.
   *
   * Sin ERP_URL la integracion queda apagada y las pantallas de facturas
   * avisan que no esta configurada, en lugar de fallar sin explicacion.
   */
  erp: {
    url: process.env.ERP_URL ?? '',
    autorizacion: process.env.ERP_AUTORIZACION ?? '',
    empresa: process.env.ERP_EMPRESA ?? '102',
    // El catalogo de productos son ~5 MB y cambia poco: no se pide en cada
    // consulta.
    minutosCache: numero('ERP_MINUTOS_CACHE', 60),
    // Holgado a proposito: el ERP tarda varios segundos en rangos amplios.
    segundosEspera: numero('ERP_SEGUNDOS_ESPERA', 60),
  },
});

/** Tipo derivado de la configuracion, para inyectarla con seguridad de tipos. */
export type Configuracion = ReturnType<typeof configuracion>;
