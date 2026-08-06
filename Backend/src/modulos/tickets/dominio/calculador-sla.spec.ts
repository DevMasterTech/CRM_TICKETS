import { EstadoTicket } from '@prisma/client';
import { CalculadorSla, DatosSlaTicket } from './calculador-sla';

/**
 * El momento de referencia se inyecta, asi que estas pruebas no dependen del
 * reloj del sistema ni de la base de datos: verifican pura aritmetica de SLA.
 */
describe('CalculadorSla', () => {
  // Politica de prueba: 2 h para responder, 8 h para resolver.
  const politica = { minutosRespuesta: 120, minutosResolucion: 480 };

  const creadoEn = new Date('2026-08-04T10:00:00.000Z');
  const ahora = new Date('2026-08-04T12:00:00.000Z'); // 2 h despues

  const ticket = (parcial: Partial<DatosSlaTicket> = {}): DatosSlaTicket => ({
    creadoEn,
    estado: EstadoTicket.EN_PROGRESO,
    primeraRespuestaEn: null,
    resueltoEn: null,
    ...parcial,
  });

  describe('vencimientos', () => {
    it('los deriva sumando los minutos de la politica a la creacion', () => {
      const sla = CalculadorSla.calcular(ticket(), politica, ahora);

      expect(sla.vencimientoRespuesta.toISOString()).toBe('2026-08-04T12:00:00.000Z');
      expect(sla.vencimientoResolucion.toISOString()).toBe('2026-08-04T18:00:00.000Z');
    });

    it('cambiar de politica cambia los plazos sin tocar el ticket', () => {
      // Es el beneficio de derivarlos: al reapuntar el ticket a otra politica,
      // los plazos se recalculan solos.
      const critica = { minutosRespuesta: 30, minutosResolucion: 240 };
      const sla = CalculadorSla.calcular(ticket(), critica, ahora);

      expect(sla.vencimientoRespuesta.toISOString()).toBe('2026-08-04T10:30:00.000Z');
      expect(sla.vencimientoResolucion.toISOString()).toBe('2026-08-04T14:00:00.000Z');
    });

    it('no marca plazo manual cuando los plazos vienen de la politica', () => {
      expect(CalculadorSla.calcular(ticket(), politica, ahora).plazoManual).toBe(false);
    });
  });

  describe('plazos fijados a mano', () => {
    it('el plazo manual manda sobre el de la politica', () => {
      const sla = CalculadorSla.calcular(
        ticket({
          vencimientoResolucionManual: new Date('2026-08-20T17:00:00.000Z'),
        }),
        politica,
        ahora,
      );

      // La politica daria 18:00 del mismo dia; el manual la desplaza al dia 20.
      expect(sla.vencimientoResolucion.toISOString()).toBe('2026-08-20T17:00:00.000Z');
      expect(sla.plazoManual).toBe(true);
    });

    it('un plazo manual solo reemplaza el suyo, el otro sigue derivado', () => {
      const sla = CalculadorSla.calcular(
        ticket({
          vencimientoRespuestaManual: new Date('2026-08-04T11:00:00.000Z'),
        }),
        politica,
        ahora,
      );

      expect(sla.vencimientoRespuesta.toISOString()).toBe('2026-08-04T11:00:00.000Z');
      // La resolucion sigue saliendo de la politica: 10:00 + 8 h.
      expect(sla.vencimientoResolucion.toISOString()).toBe('2026-08-04T18:00:00.000Z');
      expect(sla.plazoManual).toBe(true);
    });

    it('el incumplimiento se mide contra el plazo manual, no contra la politica', () => {
      // Segun la politica la respuesta vencia a las 12:00 y ya son las 12:00,
      // asi que estaria incumplida. Con el plazo manual a las 14:00, no.
      const sla = CalculadorSla.calcular(
        ticket({
          vencimientoRespuestaManual: new Date('2026-08-04T14:00:00.000Z'),
        }),
        politica,
        ahora,
      );

      expect(sla.respuestaIncumplida).toBe(false);
    });

    it('los minutos restantes se cuentan contra el plazo manual', () => {
      const sla = CalculadorSla.calcular(
        ticket({
          vencimientoResolucionManual: new Date('2026-08-04T15:00:00.000Z'),
        }),
        politica,
        ahora,
      );

      // De las 12:00 a las 15:00 hay 180 minutos.
      expect(sla.minutosRestantes).toBe(180);
      expect(sla.enRiesgo).toBe(false);
    });

    it('un plazo manual nulo se trata como ausente', () => {
      const sla = CalculadorSla.calcular(
        ticket({
          vencimientoRespuestaManual: null,
          vencimientoResolucionManual: null,
        }),
        politica,
        ahora,
      );

      expect(sla.vencimientoResolucion.toISOString()).toBe('2026-08-04T18:00:00.000Z');
      expect(sla.plazoManual).toBe(false);
    });
  });

  describe('incumplimiento de la primera respuesta', () => {
    it('no se incumple si se respondio dentro del plazo', () => {
      const sla = CalculadorSla.calcular(
        ticket({ primeraRespuestaEn: new Date('2026-08-04T11:00:00.000Z') }),
        politica,
        ahora,
      );

      expect(sla.respuestaIncumplida).toBe(false);
    });

    it('se incumple si se respondio despues del plazo', () => {
      const sla = CalculadorSla.calcular(
        ticket({ primeraRespuestaEn: new Date('2026-08-04T13:00:00.000Z') }),
        politica,
        ahora,
      );

      expect(sla.respuestaIncumplida).toBe(true);
    });

    it('un ticket activo sin responder incumple recien al vencer el plazo', () => {
      const antesDeVencer = new Date('2026-08-04T11:59:00.000Z');
      const despuesDeVencer = new Date('2026-08-04T12:01:00.000Z');

      expect(
        CalculadorSla.calcular(ticket(), politica, antesDeVencer).respuestaIncumplida,
      ).toBe(false);

      expect(
        CalculadorSla.calcular(ticket(), politica, despuesDeVencer).respuestaIncumplida,
      ).toBe(true);
    });

    it('un ticket cerrado sin haber respondido nunca cuenta como incumplido', () => {
      const sla = CalculadorSla.calcular(
        ticket({ estado: EstadoTicket.CERRADO, primeraRespuestaEn: null }),
        politica,
        ahora,
      );

      expect(sla.respuestaIncumplida).toBe(true);
    });
  });

  describe('incumplimiento de la resolucion', () => {
    it('no se incumple si se resolvio dentro del plazo', () => {
      const sla = CalculadorSla.calcular(
        ticket({
          estado: EstadoTicket.RESUELTO,
          resueltoEn: new Date('2026-08-04T17:00:00.000Z'),
        }),
        politica,
        ahora,
      );

      expect(sla.resolucionIncumplida).toBe(false);
    });

    it('se incumple si se resolvio pasado el plazo', () => {
      const sla = CalculadorSla.calcular(
        ticket({
          estado: EstadoTicket.RESUELTO,
          resueltoEn: new Date('2026-08-04T19:00:00.000Z'),
        }),
        politica,
        ahora,
      );

      expect(sla.resolucionIncumplida).toBe(true);
    });

    it('los cancelados nunca incumplen: no llegaron a requerir solucion', () => {
      const muyDespues = new Date('2026-08-10T00:00:00.000Z');

      const sla = CalculadorSla.calcular(
        ticket({ estado: EstadoTicket.CANCELADO }),
        politica,
        muyDespues,
      );

      expect(sla.resolucionIncumplida).toBe(false);
    });
  });

  describe('minutos restantes y riesgo', () => {
    it('cuenta los minutos que faltan mientras el ticket esta activo', () => {
      const sla = CalculadorSla.calcular(ticket(), politica, ahora);

      // Vence 18:00, son las 12:00 -> 360 minutos.
      expect(sla.minutosRestantes).toBe(360);
      expect(sla.enRiesgo).toBe(false);
    });

    it('marca riesgo cuando falta una hora o menos', () => {
      const casiVencido = new Date('2026-08-04T17:05:00.000Z'); // faltan 55 min
      const sla = CalculadorSla.calcular(ticket(), politica, casiVencido);

      expect(sla.minutosRestantes).toBe(55);
      expect(sla.enRiesgo).toBe(true);
    });

    it('devuelve minutos negativos y riesgo si ya vencio', () => {
      const vencido = new Date('2026-08-04T20:00:00.000Z'); // 2 h de retraso
      const sla = CalculadorSla.calcular(ticket(), politica, vencido);

      expect(sla.minutosRestantes).toBe(-120);
      expect(sla.enRiesgo).toBe(true);
      expect(sla.resolucionIncumplida).toBe(true);
    });

    it('no reporta minutos restantes si el ticket ya no esta activo', () => {
      for (const estado of [
        EstadoTicket.RESUELTO,
        EstadoTicket.CERRADO,
        EstadoTicket.CANCELADO,
      ]) {
        const sla = CalculadorSla.calcular(ticket({ estado }), politica, ahora);

        expect(sla.minutosRestantes).toBeNull();
        expect(sla.enRiesgo).toBe(false);
      }
    });

    it('EN_ESPERA sigue consumiendo plazo', () => {
      // El calculador es de horario continuo: esperar al cliente no detiene el
      // reloj. Si el negocio necesitara pausarlo, seria otra implementacion.
      const sla = CalculadorSla.calcular(
        ticket({ estado: EstadoTicket.EN_ESPERA }),
        politica,
        ahora,
      );

      expect(sla.minutosRestantes).toBe(360);
    });
  });
});
