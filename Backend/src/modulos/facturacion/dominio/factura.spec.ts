import { normalizarNumero } from './factura';

/**
 * El normalizador es la pieza mas delicada de la integracion: el ERP devuelve el
 * MISMO documento con dos formatos segun el endpoint, y si esto falla el cruce
 * con la cartera da cero coincidencias en silencio. De ahi que se pruebe aparte.
 */
describe('normalizarNumero', () => {
  it('quita los ceros a la izquierda del secuencial', () => {
    expect(normalizarNumero('001-200-000031955')).toBe('001-200-31955');
  });

  it('deja igual un secuencial que ya viene sin ceros', () => {
    expect(normalizarNumero('001-200-512')).toBe('001-200-512');
  });

  it('hace coincidir los dos formatos del mismo documento', () => {
    // Este es el caso real: transacciones envia uno y cartera el otro.
    expect(normalizarNumero('001-200-000031955')).toBe(
      normalizarNumero('001-200-31955'),
    );
  });

  it('conserva los ceros del establecimiento y del punto de emision', () => {
    // Solo el tercer segmento se normaliza: 001 y 004 son establecimientos
    // distintos, y perder ese cero los confundiria.
    expect(normalizarNumero('004-200-19494')).toBe('004-200-19494');
    expect(normalizarNumero('001-200-1')).toBe('001-200-1');
  });

  it('no confunde establecimientos distintos con el mismo secuencial', () => {
    expect(normalizarNumero('001-200-500')).not.toBe(normalizarNumero('004-200-500'));
  });

  it('recorta espacios y pasa a mayusculas lo que no puede normalizar', () => {
    expect(normalizarNumero('  fact-a  ')).toBe('FACT-A');
  });

  it('deja intacto un numero sin los tres segmentos', () => {
    expect(normalizarNumero('38323')).toBe('38323');
    expect(normalizarNumero('001-200')).toBe('001-200');
  });

  it('no normaliza un secuencial no numerico', () => {
    // Preferible no cruzar que cruzar con el documento equivocado.
    expect(normalizarNumero('001-200-ABC')).toBe('001-200-ABC');
  });

  it('trata el secuencial cero sin dejarlo vacio', () => {
    expect(normalizarNumero('001-200-000')).toBe('001-200-0');
  });
});
