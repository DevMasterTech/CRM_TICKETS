import '@/componentes/animacion-ticket.css';
import imagenIconos from '@/recursos/iconos.png';
import imagenTicket from '@/recursos/ticket.png';
import imagenTicketsPar from '@/recursos/tickets-par.png';

/**
 * Animacion de entrada al sistema, sobre las imagenes reales de la marca.
 *
 * Ciclo de 3.2 s:
 *   0.00 - 0.85 s  el par de tickets entra desde abajo con rebote y una luz lo recorre
 *   0.85 - 1.60 s  se desvanece mientras las particulas se dispersan
 *   1.60 - 2.55 s  los cinco iconos se revelan de izquierda a derecha
 *   2.55 - 3.20 s  los iconos se apagan y el ticket se rearma con un destello
 *
 * Las imagenes son las que entrego la empresa. Al ser mapas de bits no se puede
 * hacer el trazado progresivo que permitiria un SVG, asi que los iconos se
 * revelan con un barrido: da la misma sensacion de "se estan dibujando" sin
 * sacrificar la fidelidad del original.
 */

/**
 * Particulas del desarmado. Cada una lleva su desplazamiento y un escalonado
 * propio; los valores estan escritos a mano y no generados al azar para que la
 * transicion se vea igual en cada entrada.
 *
 * `x` e `y` son porcentajes dentro de la escena.
 */
const PARTICULAS = [
  { x: 24, y: 30, dx: -70, dy: -54, retardo: 0 },
  { x: 38, y: 24, dx: -30, dy: -74, retardo: 0.05 },
  { x: 50, y: 22, dx: 4, dy: -80, retardo: 0.02 },
  { x: 62, y: 24, dx: 38, dy: -72, retardo: 0.07 },
  { x: 76, y: 30, dx: 74, dy: -52, retardo: 0.04 },
  { x: 84, y: 44, dx: 90, dy: -22, retardo: 0.09 },
  { x: 86, y: 56, dx: 96, dy: 6, retardo: 0.06 },
  { x: 84, y: 68, dx: 90, dy: 34, retardo: 0.11 },
  { x: 76, y: 76, dx: 74, dy: 58, retardo: 0.08 },
  { x: 62, y: 80, dx: 38, dy: 74, retardo: 0.13 },
  { x: 50, y: 82, dx: 4, dy: 80, retardo: 0.1 },
  { x: 38, y: 80, dx: -30, dy: 74, retardo: 0.15 },
  { x: 24, y: 76, dx: -70, dy: 56, retardo: 0.12 },
  { x: 16, y: 68, dx: -94, dy: 34, retardo: 0.17 },
  { x: 14, y: 56, dx: -100, dy: 6, retardo: 0.14 },
  { x: 16, y: 44, dx: -94, dy: -22, retardo: 0.19 },
  { x: 34, y: 46, dx: -44, dy: -26, retardo: 0.22 },
  { x: 50, y: 42, dx: 2, dy: -36, retardo: 0.2 },
  { x: 66, y: 46, dx: 46, dy: -24, retardo: 0.24 },
  { x: 40, y: 62, dx: -26, dy: 44, retardo: 0.21 },
  { x: 56, y: 64, dx: 20, dy: 50, retardo: 0.26 },
  { x: 70, y: 60, dx: 56, dy: 36, retardo: 0.23 },
  { x: 30, y: 54, dx: -60, dy: 2, retardo: 0.28 },
  { x: 74, y: 54, dx: 66, dy: 2, retardo: 0.25 },
];

interface Propiedades {
  /**
   * Si se repite indefinidamente. Al entrar al sistema se reproduce una sola
   * vez: un bucle detras de una transicion daria la impresion de que la carga
   * se quedo colgada.
   */
  enBucle?: boolean;
}

export function AnimacionTicket({ enBucle = false }: Propiedades) {
  return (
    <div
      className={`anim-contenedor${enBucle ? '' : ' anim-contenedor--una-vez'}`}
      aria-hidden="true"
    >
      <div className="anim-escena">
        {/* --- Fase 1 y 2: el par de tickets entra y se desvanece --- */}
        <div className="anim-capa anim-capa-par">
          <div className="anim-marco-brillo">
            <img src={imagenTicketsPar} alt="" className="imagen-tickets-par" />
            {/* Luz que recorre la imagen. El marco la recorta para que no se
                salga por los lados. */}
            <span className="anim-brillo" />
          </div>
        </div>

        {/* --- Particulas del desarmado --- */}
        <div className="anim-capa">
          {PARTICULAS.map((particula, indice) => (
            <span
              key={indice}
              className="anim-particula"
              style={
                {
                  left: `${particula.x}%`,
                  top: `${particula.y}%`,
                  '--dx': particula.dx,
                  '--dy': particula.dy,
                  '--retardo': particula.retardo,
                  // Una de cada cuatro toma el color de acento, para que la
                  // dispersion no se lea como una nube gris uniforme.
                  background: indice % 4 === 0 ? '#2a78d6' : '#4b5563',
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* --- Fase 3: los cinco iconos se revelan con un barrido --- */}
        <div className="anim-capa anim-capa-iconos">
          <img src={imagenIconos} alt="" className="imagen-iconos" />
        </div>

        {/* --- Fase 4: el ticket se rearma --- */}
        <div className="anim-capa anim-capa-final">
          <span className="anim-destello" />
          <img src={imagenTicket} alt="" className="imagen-ticket" />
        </div>
      </div>
    </div>
  );
}
