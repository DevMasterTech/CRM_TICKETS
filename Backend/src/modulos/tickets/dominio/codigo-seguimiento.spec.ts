import { CodigoSeguimiento } from './codigo-seguimiento';

/**
 * El codigo protege el acceso publico a un ticket, asi que estas pruebas velan
 * por dos propiedades: que no se pueda adivinar y que no se confunda al copiarlo.
 */
describe('CodigoSeguimiento', () => {
  describe('generar', () => {
    it('produce codigos de la longitud declarada', () => {
      for (let intento = 0; intento < 50; intento++) {
        expect(CodigoSeguimiento.generar()).toHaveLength(CodigoSeguimiento.LONGITUD);
      }
    });

    it('nunca usa caracteres que se confunden al dictarlos', () => {
      // 0 y O, 1 e I y L: si aparecieran, el cliente teclearia el equivocado y
      // la consulta fallaria sin motivo aparente.
      const prohibidos = /[0O1IL]/;

      for (let intento = 0; intento < 200; intento++) {
        expect(CodigoSeguimiento.generar()).not.toMatch(prohibidos);
      }
    });

    it('no repite codigos en un lote grande', () => {
      // No demuestra unicidad (la garantiza el indice unico de la base), pero
      // detectaria un generador roto que devolviera siempre lo mismo.
      const generados = new Set<string>();
      for (let intento = 0; intento < 2000; intento++) {
        generados.add(CodigoSeguimiento.generar());
      }

      expect(generados.size).toBe(2000);
    });

    it('reparte los caracteres por todo el alfabeto', () => {
      // Un generador que se quedara en un tramo del alfabeto reduciria el
      // espacio de busqueda sin que se notara a simple vista.
      const vistos = new Set<string>();
      for (let intento = 0; intento < 3000; intento++) {
        for (const caracter of CodigoSeguimiento.generar()) vistos.add(caracter);
      }

      // El alfabeto tiene 31 simbolos; con 24.000 extracciones deben salir todos.
      expect(vistos.size).toBe(31);
    });
  });

  describe('normalizar', () => {
    it('acepta minusculas, espacios y guiones', () => {
      expect(CodigoSeguimiento.normalizar('a7k2-m9xq')).toBe('A7K2M9XQ');
      expect(CodigoSeguimiento.normalizar('  A7K2 M9XQ  ')).toBe('A7K2M9XQ');
      expect(CodigoSeguimiento.normalizar('A7K2-M9XQ')).toBe('A7K2M9XQ');
    });

    it('no inventa correcciones de caracteres ajenos al alfabeto', () => {
      // Traducir 0 a O (o al contrario) seria adivinar: ninguno de los dos
      // pertenece al alfabeto, asi que no hay sustituto legitimo.
      expect(CodigoSeguimiento.normalizar('A0K2M9XQ')).toBe('A0K2M9XQ');
      expect(CodigoSeguimiento.esValido('A0K2M9XQ')).toBe(false);
    });
  });

  describe('esValido', () => {
    it('acepta lo que genera', () => {
      for (let intento = 0; intento < 100; intento++) {
        expect(CodigoSeguimiento.esValido(CodigoSeguimiento.generar())).toBe(true);
      }
    });

    it('rechaza longitudes distintas', () => {
      expect(CodigoSeguimiento.esValido('A7K2M9X')).toBe(false);
      expect(CodigoSeguimiento.esValido('A7K2M9XQZ')).toBe(false);
      expect(CodigoSeguimiento.esValido('')).toBe(false);
    });

    it('rechaza caracteres fuera del alfabeto', () => {
      expect(CodigoSeguimiento.esValido('A7K2M9X!')).toBe(false);
      expect(CodigoSeguimiento.esValido('a7k2m9xq')).toBe(false);
      expect(CodigoSeguimiento.esValido('A7K2M9XO')).toBe(false);
    });
  });

  describe('formatear', () => {
    it('agrupa en dos bloques de cuatro', () => {
      expect(CodigoSeguimiento.formatear('A7K2M9XQ')).toBe('A7K2-M9XQ');
    });

    it('lo formateado vuelve al original al normalizarlo', () => {
      const codigo = CodigoSeguimiento.generar();

      expect(CodigoSeguimiento.normalizar(CodigoSeguimiento.formatear(codigo))).toBe(
        codigo,
      );
    });
  });
});
