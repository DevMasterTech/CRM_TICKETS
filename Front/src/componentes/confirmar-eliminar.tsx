import { useEffect, useState } from 'react';
import { AvisoError, Modal } from '@/componentes/comunes';
import { ErrorApi, aErrorApi } from '@/servicios/cliente-api';

/** Segundos que el boton de confirmar permanece bloqueado. */
const ESPERA_SEGUNDOS = 2;

/**
 * Borrado con doble confirmacion.
 *
 * Son dos barreras deliberadas, porque borrar no se puede deshacer:
 *
 *  1. El primer clic no borra: abre este dialogo, que dice QUE se va a borrar
 *     por su nombre. Un clic accidental en la lista no destruye nada.
 *  2. El boton de confirmar nace deshabilitado y se habilita tras dos segundos,
 *     con una barra que muestra el avance. Ese retardo rompe el automatismo de
 *     "clic, clic" con el que se aceptan los avisos sin leerlos: obliga a que la
 *     vista se pose en el texto antes de que el boton responda.
 *
 * El componente no sabe QUE borra: recibe la accion. Asi sirve para clientes,
 * contactos, usuarios o cualquier otra entidad sin duplicar el dialogo.
 */
export function ConfirmarEliminar({
  titulo,
  nombre,
  advertencia,
  textoBoton = 'Eliminar',
  alConfirmar,
  alCerrar,
}: {
  /** Titulo del dialogo. Ejemplo: "Dar de baja el cliente". */
  titulo: string;
  /** Lo que se va a borrar, por su nombre. Se muestra destacado. */
  nombre: string;
  /** Consecuencia concreta, si hay algo que el usuario deba saber antes. */
  advertencia?: string;
  textoBoton?: string;
  /** Debe lanzar si falla: el dialogo muestra el error y no se cierra. */
  alConfirmar: () => Promise<unknown>;
  alCerrar: () => void;
}) {
  /** Segundos que faltan para poder confirmar. */
  const [restantes, setRestantes] = useState(ESPERA_SEGUNDOS);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);

  // Cuenta atras de un segundo. Se limpia al desmontar para no dejar el
  // temporizador vivo si el usuario cancela antes de que termine.
  useEffect(() => {
    if (restantes <= 0) return;

    const temporizador = setTimeout(() => setRestantes((n) => n - 1), 1000);
    return () => clearTimeout(temporizador);
  }, [restantes]);

  const listo = restantes <= 0;

  async function confirmar() {
    setProcesando(true);
    setError(null);

    try {
      await alConfirmar();
      alCerrar();
    } catch (fallo) {
      // No se cierra: el usuario necesita leer por que no se pudo borrar.
      setError(aErrorApi(fallo));
    } finally {
      setProcesando(false);
    }
  }

  return (
    <Modal titulo={titulo} alCerrar={alCerrar} ancho={460}>
      <p style={{ margin: '0 0 10px' }}>
        Se va a eliminar <strong>{nombre}</strong>.
      </p>

      {advertencia && (
        <div className="aviso aviso-alerta" style={{ marginBottom: 12 }}>
          {advertencia}
        </div>
      )}

      <p className="texto-tenue" style={{ margin: '0 0 14px' }}>
        Esta acción no se puede deshacer.
      </p>

      {error && (
        <div style={{ marginBottom: 14 }}>
          <AvisoError mensaje={error.mensaje} detalles={error.detalles} />
        </div>
      )}

      {/* Barra de espera: hace visible por qué el botón todavía no responde. */}
      {!listo && (
        <div
          style={{
            height: 3,
            borderRadius: 999,
            background: 'var(--color-borde)',
            overflow: 'hidden',
            marginBottom: 12,
          }}
          aria-hidden="true"
        >
          <div
            style={{
              height: '100%',
              borderRadius: 999,
              background: 'var(--color-peligro)',
              animation: `esperaConfirmacion ${ESPERA_SEGUNDOS}s linear forwards`,
            }}
          />
        </div>
      )}

      <div className="fila" style={{ justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="boton-secundario"
          onClick={alCerrar}
          disabled={procesando}
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => void confirmar()}
          disabled={!listo || procesando}
          // Rojo y no azul: el color advierte de lo que hace antes de leerlo.
          style={{
            background: listo ? 'var(--color-peligro)' : 'var(--color-borde-fuerte)',
            color: '#fff',
            border: 'none',
            cursor: listo && !procesando ? 'pointer' : 'not-allowed',
          }}
        >
          {procesando
            ? 'Eliminando...'
            : listo
              ? `Sí, ${textoBoton.toLowerCase()}`
              : `Espera ${restantes} s...`}
        </button>
      </div>

      <style>{`
        @keyframes esperaConfirmacion {
          from { width: 0%; }
          to   { width: 100%; }
        }
      `}</style>
    </Modal>
  );
}
