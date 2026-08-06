import { useEffect, useState } from 'react';

/**
 * Franja fija que avisa cuando se pierde la conexion de red.
 *
 * Sin ella, la unica senal de que no hay internet es que las pantallas empiezan
 * a fallar de una en una, y cada error parece un problema distinto del sistema.
 * Con el aviso arriba, la causa queda clara de inmediato.
 *
 * Se apoya en los eventos `online`/`offline` del navegador, que reflejan lo que
 * informa el sistema operativo. Cubre el caso de quedarse sin red, no el de
 * tener red sin salida a internet: para eso estan los mensajes de error de cada
 * peticion, que distinguen "servidor no responde" de "sin conexión".
 */
export function AvisoConexion() {
  const [sinConexion, setSinConexion] = useState(
    typeof navigator !== 'undefined' && navigator.onLine === false,
  );

  /** Se mantiene visible un momento tras volver, para confirmar la reconexion. */
  const [reconectado, setReconectado] = useState(false);

  useEffect(() => {
    function alPerder() {
      setSinConexion(true);
      setReconectado(false);
    }

    function alRecuperar() {
      setSinConexion(false);
      setReconectado(true);
    }

    window.addEventListener('offline', alPerder);
    window.addEventListener('online', alRecuperar);

    return () => {
      window.removeEventListener('offline', alPerder);
      window.removeEventListener('online', alRecuperar);
    };
  }, []);

  // El mensaje de reconexion se retira solo: es una confirmacion, no una alerta.
  useEffect(() => {
    if (!reconectado) return;

    const temporizador = setTimeout(() => setReconectado(false), 4000);
    return () => clearTimeout(temporizador);
  }, [reconectado]);

  if (!sinConexion && !reconectado) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        // Por encima de todo, incluido el modal: si no hay red, saberlo es mas
        // urgente que cualquier formulario abierto.
        zIndex: 100,
        padding: '9px 16px',
        textAlign: 'center',
        fontSize: '0.8125rem',
        fontWeight: 600,
        color: '#fff',
        background: sinConexion ? 'var(--color-peligro)' : 'var(--color-exito)',
      }}
    >
      {sinConexion
        ? 'Sin conexión a internet. Los cambios no se guardarán hasta que vuelva la red.'
        : 'Conexión restablecida.'}
    </div>
  );
}
