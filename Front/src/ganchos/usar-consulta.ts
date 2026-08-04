import { useCallback, useEffect, useState } from 'react';
import { ErrorApi } from '@/servicios/cliente-api';

interface EstadoConsulta<T> {
  datos: T | null;
  cargando: boolean;
  error: ErrorApi | null;
}

/**
 * Ejecuta una consulta a la API y expone su estado.
 *
 * Evita repetir el trio cargando/error/datos en cada pagina. La bandera
 * `cancelado` impide actualizar el estado de un componente ya desmontado, que es
 * la causa habitual de avisos de fuga de memoria al navegar rapido.
 *
 * @param consultar Funcion que hace la peticion.
 * @param dependencias Cuando cambian, se vuelve a consultar.
 */
export function usarConsulta<T>(
  consultar: () => Promise<T>,
  dependencias: unknown[] = [],
): EstadoConsulta<T> & { recargar: () => void } {
  const [estado, setEstado] = useState<EstadoConsulta<T>>({
    datos: null,
    cargando: true,
    error: null,
  });

  const [contadorRecarga, setContadorRecarga] = useState(0);

  const recargar = useCallback(() => setContadorRecarga((valor) => valor + 1), []);

  useEffect(() => {
    let cancelado = false;

    // Se conservan los datos previos mientras se recarga: la tabla no
    // desaparece al cambiar de pagina o de filtro.
    setEstado((previo) => ({ ...previo, cargando: true, error: null }));

    consultar()
      .then((datos) => {
        if (!cancelado) setEstado({ datos, cargando: false, error: null });
      })
      .catch((fallo: unknown) => {
        if (cancelado) return;

        const error =
          fallo instanceof ErrorApi
            ? fallo
            : new ErrorApi(
                'ERROR_RED',
                'No se pudo conectar con el servidor.',
                0,
              );

        setEstado({ datos: null, cargando: false, error });
      });

    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencias, contadorRecarga]);

  return { ...estado, recargar };
}
