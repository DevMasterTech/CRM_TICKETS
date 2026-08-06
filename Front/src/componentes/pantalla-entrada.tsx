import { useEffect, useState } from 'react';
import { AnimacionTicket } from '@/componentes/animacion-ticket';
import type { Rol } from '@/tipos/api';
import { etiquetaRol } from '@/utilidades/formato';

/**
 * Duracion de la animacion, en milisegundos.
 *
 * Debe coincidir con `--duracion` de animacion-ticket.css. Se declara aqui
 * tambien porque JavaScript necesita saber cuando termina para continuar, y
 * leerla del CSS en tiempo de ejecucion seria mas fragil que mantener las dos
 * cifras juntas y documentadas.
 */
const DURACION_ANIMACION_MS = 3200;

/** Pausa tras la animacion, para que el ultimo fotograma se alcance a ver. */
const PAUSA_FINAL_MS = 400;

/** Duracion del fundido de salida. */
const FUNDIDO_MS = 320;

interface Propiedades {
  nombreCompleto: string;
  rol: Rol;
  /** Se llama cuando la transicion termina; el enrutador continua al tablero. */
  alTerminar: () => void;
}

/**
 * Transicion que se muestra tras autenticarse, antes del tablero.
 *
 * Cumple una funcion y no solo decora: marca el limite entre "estaba fuera" y
 * "ya estoy dentro", y cubre el tiempo que tarda el tablero en pedir sus datos.
 * Se reproduce UNA vez; un bucle aqui daria a entender que la carga se quedo
 * colgada.
 *
 * El fondo es el mismo degradado oscuro de la pantalla de acceso: las imagenes
 * llevan el fondo recortado, asi que se apoyan sobre el sin recuadro alguno y la
 * transicion se lee como continuacion del acceso, no como otra pantalla.
 *
 * Si el sistema pide menos movimiento, la animacion no corre pero el saludo si
 * aparece y la transicion avanza igual: nadie queda atascado esperando.
 */
export function PantallaEntrada({ nombreCompleto, rol, alTerminar }: Propiedades) {
  const [saliendo, setSaliendo] = useState(false);

  useEffect(() => {
    const temporizadorSalida = setTimeout(
      () => setSaliendo(true),
      DURACION_ANIMACION_MS + PAUSA_FINAL_MS,
    );

    // Se continua justo despues de completarse el fundido, para que no se corte.
    const temporizadorFin = setTimeout(
      alTerminar,
      DURACION_ANIMACION_MS + PAUSA_FINAL_MS + FUNDIDO_MS,
    );

    return () => {
      clearTimeout(temporizadorSalida);
      clearTimeout(temporizadorFin);
    };
  }, [alTerminar]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        background: 'linear-gradient(155deg, #0d1622 0%, #1b3453 55%, #12253c 100%)',
        opacity: saliendo ? 0 : 1,
        transition: `opacity ${FUNDIDO_MS}ms ease-out`,
      }}
      // Se anuncia a los lectores de pantalla: es un cambio de contexto, no
      // solo un adorno.
      role="status"
      aria-live="polite"
    >
      <div style={{ width: '100%', maxWidth: 460, textAlign: 'center' }}>
        <AnimacionTicket />

        <div style={{ marginTop: 26 }}>
          <div
            style={{
              fontSize: '0.75rem',
              textTransform: 'uppercase',
              letterSpacing: '0.16em',
              color: '#7f94b0',
              fontWeight: 600,
            }}
          >
            Bienvenido
          </div>
          <div
            style={{
              fontSize: '1.25rem',
              fontWeight: 700,
              color: '#ffffff',
              marginTop: 6,
            }}
          >
            {nombreCompleto}
          </div>
          <div
            style={{
              fontSize: '0.8125rem',
              color: '#94a3b8',
              marginTop: 3,
            }}
          >
            {etiquetaRol(rol)}
          </div>

          {/* Barra de avance sincronizada con la animacion: comunica que el
              sistema esta trabajando y cuanto falta. */}
          <div
            style={{
              width: 168,
              height: 3,
              margin: '22px auto 0',
              borderRadius: 999,
              background: 'rgba(255, 255, 255, 0.14)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                borderRadius: 999,
                background: '#2a78d6',
                // Se anima la anchura por sencillez: es un unico elemento de
                // 168 px y no compite con el resto de la escena.
                width: 0,
                animation: `avance ${DURACION_ANIMACION_MS}ms linear forwards`,
              }}
            />
          </div>
        </div>
      </div>

      <style>{`
        @keyframes avance {
          from { width: 0%; }
          to   { width: 100%; }
        }

        /* Con movimiento reducido la barra aparece completa en lugar de crecer:
           informa lo mismo sin animacion. */
        @media (prefers-reduced-motion: reduce) {
          @keyframes avance {
            from { width: 100%; }
            to   { width: 100%; }
          }
        }
      `}</style>
    </div>
  );
}
