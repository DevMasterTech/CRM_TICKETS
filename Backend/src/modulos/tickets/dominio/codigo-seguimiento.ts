import { randomInt } from 'node:crypto';

/**
 * Codigo con el que un cliente consulta su ticket sin iniciar sesion.
 *
 * NO se usa el folio para esto. El folio es una secuencia (1, 2, 3...), asi que
 * cualquiera podria recorrerla del 1 al 10.000 y leer los datos de todos los
 * tickets: razon social del cliente, descripcion del problema, nombre del agente.
 * Este codigo es aleatorio y no guarda relacion con el folio ni con la fecha.
 *
 * El alfabeto excluye los caracteres que se confunden al dictarlos por telefono
 * o copiarlos a mano: 0 y O, 1 e I y L. Quedan 31 simbolos; con 8 posiciones
 * salen 31^8, unas 852.000 millones de combinaciones. Junto con el limite de
 * peticiones del endpoint publico, probar codigos al azar es inviable.
 */
export class CodigoSeguimiento {
  /** Sin 0, O, 1, I ni L: se confunden entre si al leerlos. */
  private static readonly ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  static readonly LONGITUD = 8;

  /**
   * Genera un codigo nuevo.
   *
   * Usa `randomInt` de `node:crypto` y no `Math.random()`: el generador de
   * Math.random no es criptografico y su secuencia es predecible a partir de
   * unas cuantas salidas, lo que permitiria deducir los codigos siguientes.
   */
  static generar(): string {
    let codigo = '';

    for (let posicion = 0; posicion < CodigoSeguimiento.LONGITUD; posicion++) {
      codigo += CodigoSeguimiento.ALFABETO[
        randomInt(CodigoSeguimiento.ALFABETO.length)
      ];
    }

    return codigo;
  }

  /**
   * Normaliza lo que escribio el cliente.
   *
   * Se admiten minusculas, espacios y guiones porque el codigo se muestra
   * agrupado ("A7K2-M9XQ") y la gente lo copia tal cual.
   *
   * No se intenta "corregir" caracteres parecidos. Como el alfabeto ya excluye
   * los que se confunden (0, O, 1, I, L), ninguno de ellos tiene un sustituto
   * legitimo al que traducirlo: adivinar cual quiso escribir el cliente seria
   * inventar. Un codigo con caracteres ajenos al alfabeto simplemente no existe.
   */
  static normalizar(entrada: string): string {
    return entrada.trim().toUpperCase().replace(/[\s-]/g, '');
  }

  /** Comprueba que la cadena tenga la forma de un codigo valido. */
  static esValido(codigo: string): boolean {
    if (codigo.length !== CodigoSeguimiento.LONGITUD) return false;

    return [...codigo].every((caracter) =>
      CodigoSeguimiento.ALFABETO.includes(caracter),
    );
  }

  /** Formatea el codigo en dos grupos de cuatro, mas facil de dictar y copiar. */
  static formatear(codigo: string): string {
    return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
  }
}
