import { EstadoTicket } from '@prisma/client';
import { ErrorTransicionInvalida } from '../../../comun/excepciones/errores-dominio';
import { MaquinaEstadosTicket } from './maquina-estados-ticket';

/**
 * Estas pruebas no necesitan base de datos, ni Nest, ni dobles de prueba.
 * Eso es consecuencia directa de haber dejado las reglas de transicion en una
 * clase de dominio pura en lugar de dentro del servicio o del controlador.
 */
describe('MaquinaEstadosTicket', () => {
  describe('transiciones permitidas', () => {
    it.each([
      [EstadoTicket.ABIERTO, EstadoTicket.EN_PROGRESO],
      [EstadoTicket.ABIERTO, EstadoTicket.EN_ESPERA],
      [EstadoTicket.ABIERTO, EstadoTicket.CANCELADO],
      [EstadoTicket.EN_PROGRESO, EstadoTicket.RESUELTO],
      [EstadoTicket.EN_ESPERA, EstadoTicket.EN_PROGRESO],
      [EstadoTicket.RESUELTO, EstadoTicket.CERRADO],
      [EstadoTicket.RESUELTO, EstadoTicket.EN_PROGRESO],
      [EstadoTicket.CERRADO, EstadoTicket.EN_PROGRESO],
    ])('permite pasar de %s a %s', (desde, hacia) => {
      expect(MaquinaEstadosTicket.puedeTransicionar(desde, hacia)).toBe(true);
      expect(() => MaquinaEstadosTicket.validarTransicion(desde, hacia)).not.toThrow();
    });
  });

  describe('transiciones rechazadas', () => {
    it('no permite resolver un ticket recien abierto sin trabajarlo', () => {
      expect(() =>
        MaquinaEstadosTicket.validarTransicion(
          EstadoTicket.ABIERTO,
          EstadoTicket.RESUELTO,
        ),
      ).toThrow(ErrorTransicionInvalida);
    });

    it('no permite volver a ABIERTO un ticket ya trabajado', () => {
      expect(
        MaquinaEstadosTicket.puedeTransicionar(
          EstadoTicket.CERRADO,
          EstadoTicket.ABIERTO,
        ),
      ).toBe(false);
    });

    it('trata CANCELADO como estado terminal', () => {
      expect(MaquinaEstadosTicket.transicionesDisponibles(EstadoTicket.CANCELADO)).toEqual(
        [],
      );
    });

    it('rechaza la transicion a si mismo', () => {
      expect(() =>
        MaquinaEstadosTicket.validarTransicion(
          EstadoTicket.EN_PROGRESO,
          EstadoTicket.EN_PROGRESO,
        ),
      ).toThrow(ErrorTransicionInvalida);
    });
  });

  describe('clasificacion de estados', () => {
    it('considera activos los estados que requieren atencion', () => {
      expect(MaquinaEstadosTicket.esActivo(EstadoTicket.ABIERTO)).toBe(true);
      expect(MaquinaEstadosTicket.esActivo(EstadoTicket.EN_ESPERA)).toBe(true);
      expect(MaquinaEstadosTicket.esActivo(EstadoTicket.RESUELTO)).toBe(false);
    });

    it('considera finales los estados que detienen el SLA', () => {
      expect(MaquinaEstadosTicket.esFinal(EstadoTicket.CERRADO)).toBe(true);
      expect(MaquinaEstadosTicket.esFinal(EstadoTicket.CANCELADO)).toBe(true);
      expect(MaquinaEstadosTicket.esFinal(EstadoTicket.EN_PROGRESO)).toBe(false);
    });

    it('ningun estado es activo y final a la vez', () => {
      for (const estado of Object.values(EstadoTicket)) {
        expect(
          MaquinaEstadosTicket.esActivo(estado) && MaquinaEstadosTicket.esFinal(estado),
        ).toBe(false);
      }
    });
  });

  describe('cobertura del ciclo de vida', () => {
    it('todo estado no terminal ofrece al menos una salida', () => {
      for (const estado of Object.values(EstadoTicket)) {
        if (estado === EstadoTicket.CANCELADO) continue;

        expect(
          MaquinaEstadosTicket.transicionesDisponibles(estado).length,
        ).toBeGreaterThan(0);
      }
    });

    it('devuelve una copia: mutarla no altera las reglas internas', () => {
      const disponibles = MaquinaEstadosTicket.transicionesDisponibles(
        EstadoTicket.ABIERTO,
      );
      disponibles.push(EstadoTicket.CERRADO);

      expect(
        MaquinaEstadosTicket.transicionesDisponibles(EstadoTicket.ABIERTO),
      ).not.toContain(EstadoTicket.CERRADO);
    });
  });
});
