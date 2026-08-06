import type { EstadoTicket, PrioridadTicket, Rol } from '@/tipos/api';

/**
 * Formato y presentacion de datos.
 *
 * Centralizado para que un estado o una prioridad se vean igual en toda la
 * aplicacion: si cada componente eligiera su propio color, el mismo ticket
 * cambiaria de aspecto entre el listado y la ficha.
 */

const FORMATO_FECHA = new Intl.DateTimeFormat('es', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const FORMATO_FECHA_HORA = new Intl.DateTimeFormat('es', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatearFecha(valor: string | null): string {
  if (!valor) return '—';
  return FORMATO_FECHA.format(new Date(valor));
}

export function formatearFechaHora(valor: string | null): string {
  if (!valor) return '—';
  return FORMATO_FECHA_HORA.format(new Date(valor));
}

/** Folio en el formato legible que ve el usuario: TCK-000042. */
export function formatearFolio(folio: number): string {
  return `TCK-${String(folio).padStart(6, '0')}`;
}

/**
 * Convierte minutos a una duracion legible en dias, horas y minutos.
 * Se usa para plazos de SLA, donde "4320 min" no le dice nada a nadie.
 */
export function formatearDuracion(minutos: number | null): string {
  if (minutos === null) return '—';

  const negativo = minutos < 0;
  const total = Math.abs(Math.round(minutos));

  const dias = Math.floor(total / 1440);
  const horas = Math.floor((total % 1440) / 60);
  const restoMinutos = total % 60;

  const partes: string[] = [];
  if (dias > 0) partes.push(`${dias} d`);
  if (horas > 0) partes.push(`${horas} h`);
  // Los minutos solo se muestran si no hay dias, para no dar un detalle
  // irrelevante en plazos largos.
  if (restoMinutos > 0 && dias === 0) partes.push(`${restoMinutos} min`);

  const texto = partes.length > 0 ? partes.join(' ') : '0 min';

  return negativo ? `hace ${texto}` : texto;
}

export function formatearHoras(horas: number | null): string {
  if (horas === null) return '—';
  return `${horas.toFixed(1)} h`;
}

// ---------------------------------------------------------------------------
// Estados y prioridades
// ---------------------------------------------------------------------------

type Tono = 'exito' | 'alerta' | 'peligro' | 'info' | 'neutro';

const ESTADOS: Record<EstadoTicket, { texto: string; tono: Tono }> = {
  ABIERTO: { texto: 'Abierto', tono: 'info' },
  EN_PROGRESO: { texto: 'En progreso', tono: 'alerta' },
  EN_ESPERA: { texto: 'En espera', tono: 'neutro' },
  RESUELTO: { texto: 'Resuelto', tono: 'exito' },
  CERRADO: { texto: 'Cerrado', tono: 'neutro' },
  CANCELADO: { texto: 'Cancelado', tono: 'peligro' },
};

const PRIORIDADES: Record<PrioridadTicket, { texto: string; tono: Tono }> = {
  BAJA: { texto: 'Baja', tono: 'neutro' },
  MEDIA: { texto: 'Media', tono: 'info' },
  ALTA: { texto: 'Alta', tono: 'alerta' },
  CRITICA: { texto: 'Critica', tono: 'peligro' },
};

export function etiquetaEstado(estado: EstadoTicket) {
  return ESTADOS[estado];
}

export function etiquetaPrioridad(prioridad: PrioridadTicket) {
  return PRIORIDADES[prioridad];
}

export const ESTADOS_DISPONIBLES = Object.keys(ESTADOS) as EstadoTicket[];
export const PRIORIDADES_DISPONIBLES = Object.keys(PRIORIDADES) as PrioridadTicket[];

/** Convierte SNAKE_CASE en texto legible: "PORTAL_WEB" -> "Portal web". */
export function humanizar(valor: string): string {
  const enMinusculas = valor.toLowerCase().replace(/_/g, ' ');
  return enMinusculas.charAt(0).toUpperCase() + enMinusculas.slice(1);
}

/**
 * Nombre del rol tal como lo ve el usuario.
 *
 * AGENTE se muestra como "Soporte": es quien crea clientes y atiende
 * tickets, y ese es el nombre con el que se conoce el area puertas afuera del
 * codigo. El valor interno del enum (AGENTE) no cambia, solo su etiqueta.
 */
const ROLES: Record<Rol, string> = {
  AGENTE: 'Soporte',
  ADMINISTRADOR: 'Administrador',
  SUPERADMIN: 'Superadministrador',
};

export function etiquetaRol(rol: Rol): string {
  return ROLES[rol];
}

/**
 * Agrupa el codigo de seguimiento en dos bloques de cuatro (SPTB-YW69).
 *
 * Se dicta por telefono, y ocho caracteres seguidos se pierden a la mitad. El
 * guion es solo presentacion: la consulta publica acepta el codigo con o sin el.
 */
export function codigoLegible(codigo: string): string {
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

// ---------------------------------------------------------------------------
// Colores de las graficas
//
// Validados con el verificador de paletas contra la superficie blanca de las
// tarjetas: banda de luminosidad, piso de croma, separacion para daltonismo
// (protan/deuteran/tritan) y contraste. No sustituir valores "a ojo": un par de
// tonos que parece distinguible en pantalla puede ser identico para quien tiene
// deficiencia de vision al color.
// ---------------------------------------------------------------------------

/**
 * Paleta categorica, en orden fijo. Se asignan por posicion y nunca se ciclan:
 * el color acompana a la serie, no a su lugar en el ranking.
 */
export const COLORES_SERIE = {
  /** Serie 1: tickets creados. */
  creados: '#2a78d6',
  /** Serie 2: tickets resueltos. */
  resueltos: '#eb6834',
} as const;

/** Hue unico para las barras de magnitud (una sola serie). */
export const COLOR_MAGNITUD = '#2a78d6';

/**
 * Rampa ordinal para la prioridad, de menor a mayor.
 * La prioridad esta ordenada, asi que corresponde una rampa de un solo tono
 * claro->oscuro, no colores categoricos sin relacion entre si.
 */
export const RAMPA_PRIORIDAD: Record<PrioridadTicket, string> = {
  BAJA: '#86b6ef',
  MEDIA: '#5598e7',
  ALTA: '#2a78d6',
  CRITICA: '#1c5cab',
};

/** Tinta y lineas de los ejes: deben quedar por detras de los datos. */
export const TINTA_GRAFICA = {
  ejes: '#898781',
  rejilla: '#e1e0d9',
  linea: '#c3c2b7',
} as const;
