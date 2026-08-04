import type { ReactNode } from 'react';
import type { EstadoTicket, MetaPaginacion, PrioridadTicket } from '@/tipos/api';
import { etiquetaEstado, etiquetaPrioridad } from '@/utilidades/formato';

/**
 * Componentes de presentacion reutilizables.
 *
 * Sin logica de negocio ni llamadas a la API: solo reciben datos y los pintan,
 * de modo que se pueden usar desde cualquier pagina sin arrastrar dependencias.
 */

/** Indicador de carga centrado. */
export function Cargando({ mensaje = 'Cargando...' }: { mensaje?: string }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', gap: 12, padding: 48 }}>
      <div className="cargador" />
      <span className="texto-tenue">{mensaje}</span>
    </div>
  );
}

/** Mensaje de error con opcion de reintentar. */
export function AvisoError({
  mensaje,
  detalles,
  alReintentar,
}: {
  mensaje: string;
  detalles?: string[];
  alReintentar?: () => void;
}) {
  return (
    <div className="aviso aviso-error">
      <div className="fila-espaciada">
        <strong>{mensaje}</strong>
        {alReintentar && (
          <button type="button" className="boton-secundario" onClick={alReintentar}>
            Reintentar
          </button>
        )}
      </div>

      {detalles && detalles.length > 0 && (
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          {detalles.map((detalle) => (
            <li key={detalle}>{detalle}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Estado vacio de una tabla o listado. */
export function SinResultados({ mensaje }: { mensaje: string }) {
  return <div className="vacio">{mensaje}</div>;
}

/** Etiqueta de estado de ticket, con color consistente en toda la aplicacion. */
export function EtiquetaEstado({ estado }: { estado: EstadoTicket }) {
  const { texto, tono } = etiquetaEstado(estado);
  return <span className={`etiqueta etiqueta-${tono}`}>{texto}</span>;
}

/** Etiqueta de prioridad. */
export function EtiquetaPrioridad({ prioridad }: { prioridad: PrioridadTicket }) {
  const { texto, tono } = etiquetaPrioridad(prioridad);
  return <span className={`etiqueta etiqueta-${tono}`}>{texto}</span>;
}

/**
 * Indicador de SLA.
 *
 * Los valores llegan derivados del backend; aqui solo se eligen color y texto.
 */
export function IndicadorSla({
  incumplido,
  enRiesgo,
}: {
  incumplido: boolean;
  enRiesgo: boolean;
}) {
  if (incumplido) {
    return <span className="etiqueta etiqueta-peligro">Vencido</span>;
  }

  if (enRiesgo) {
    return <span className="etiqueta etiqueta-alerta">Por vencer</span>;
  }

  return <span className="etiqueta etiqueta-exito">En plazo</span>;
}

/** Tarjeta de indicador para el tablero. */
export function TarjetaIndicador({
  titulo,
  valor,
  detalle,
  tono = 'neutro',
}: {
  titulo: string;
  valor: string | number;
  detalle?: string;
  tono?: 'exito' | 'alerta' | 'peligro' | 'info' | 'neutro';
}) {
  const colores: Record<string, string> = {
    exito: 'var(--color-exito)',
    alerta: 'var(--color-alerta)',
    peligro: 'var(--color-peligro)',
    info: 'var(--color-primario)',
    neutro: 'var(--color-texto)',
  };

  return (
    <div className="tarjeta tarjeta-cuerpo">
      <div className="texto-tenue" style={{ marginBottom: 6 }}>
        {titulo}
      </div>
      <div
        style={{
          fontSize: '1.75rem',
          fontWeight: 600,
          lineHeight: 1.1,
          color: colores[tono],
        }}
      >
        {valor}
      </div>
      {detalle && (
        <div className="texto-tenue" style={{ marginTop: 4 }}>
          {detalle}
        </div>
      )}
    </div>
  );
}

/** Controles de paginacion. Se oculta solo si hay una unica pagina. */
export function Paginacion({
  meta,
  alCambiar,
}: {
  meta: MetaPaginacion;
  alCambiar: (pagina: number) => void;
}) {
  if (meta.totalPaginas <= 1) return null;

  return (
    <div
      className="fila-espaciada"
      style={{ padding: '12px 16px', borderTop: '1px solid var(--color-borde)' }}
    >
      <span className="texto-tenue">
        {meta.total} registro{meta.total === 1 ? '' : 's'} · pagina {meta.pagina} de{' '}
        {meta.totalPaginas}
      </span>

      <div className="fila">
        <button
          type="button"
          className="boton-secundario"
          disabled={!meta.tieneAnterior}
          onClick={() => alCambiar(meta.pagina - 1)}
        >
          Anterior
        </button>
        <button
          type="button"
          className="boton-secundario"
          disabled={!meta.tieneSiguiente}
          onClick={() => alCambiar(meta.pagina + 1)}
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}

/** Ventana modal sencilla, para formularios de alta y edicion. */
export function Modal({
  titulo,
  alCerrar,
  children,
  ancho = 560,
}: {
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
  ancho?: number;
}) {
  return (
    <div
      onClick={alCerrar}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        zIndex: 50,
      }}
    >
      {/* Se detiene la propagacion para que un clic dentro no cierre el modal. */}
      <div
        onClick={(evento) => evento.stopPropagation()}
        className="tarjeta"
        style={{
          width: '100%',
          maxWidth: ancho,
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: 'var(--sombra-media)',
        }}
      >
        <div className="tarjeta-titulo fila-espaciada">
          <span>{titulo}</span>
          <button
            type="button"
            className="boton-texto"
            onClick={alCerrar}
            aria-label="Cerrar"
            style={{ fontSize: '1.25rem', lineHeight: 1 }}
          >
            ×
          </button>
        </div>
        <div className="tarjeta-cuerpo">{children}</div>
      </div>
    </div>
  );
}
