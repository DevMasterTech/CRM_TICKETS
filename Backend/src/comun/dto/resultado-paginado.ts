/**
 * Contenedor estandar para respuestas paginadas.
 *
 * Al ser generico, sirve para cualquier entidad sin duplicar la estructura
 * de metadatos en cada modulo.
 */
export class ResultadoPaginado<T> {
  datos: T[];

  meta: {
    total: number;
    pagina: number;
    limite: number;
    totalPaginas: number;
    tieneSiguiente: boolean;
    tieneAnterior: boolean;
  };

  constructor(datos: T[], total: number, pagina: number, limite: number) {
    const totalPaginas = limite > 0 ? Math.ceil(total / limite) : 0;

    this.datos = datos;
    this.meta = {
      total,
      pagina,
      limite,
      totalPaginas,
      tieneSiguiente: pagina < totalPaginas,
      tieneAnterior: pagina > 1,
    };
  }
}
