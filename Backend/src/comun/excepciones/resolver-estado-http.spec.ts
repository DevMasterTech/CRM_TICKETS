import { BadRequestException, HttpStatus, NotFoundException } from '@nestjs/common';
import {
  ErrorAccesoDenegado,
  ErrorCredencialesInvalidas,
  ErrorRecursoDuplicado,
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
  ErrorTransicionInvalida,
} from './errores-dominio';
import { resolverEstadoHttp } from './resolver-estado-http';

/**
 * Este mapeo lo consumen el filtro global y el interceptor de auditoria.
 *
 * Las pruebas existen por un fallo concreto: cuando la traduccion vivia solo
 * dentro del filtro, la auditoria anotaba 500 en toda operacion rechazada, de
 * modo que un permiso denegado era indistinguible de una caida del servidor.
 */
describe('resolverEstadoHttp', () => {
  describe('errores de dominio', () => {
    it.each([
      [new ErrorRecursoNoEncontrado('el ticket', 'abc'), HttpStatus.NOT_FOUND],
      [
        new ErrorRecursoDuplicado('un cliente', 'identificacion', 'X1'),
        HttpStatus.CONFLICT,
      ],
      [new ErrorReglaNegocio('Regla violada.'), HttpStatus.CONFLICT],
      [new ErrorTransicionInvalida('CERRADO', 'ABIERTO'), HttpStatus.CONFLICT],
      [new ErrorAccesoDenegado(), HttpStatus.FORBIDDEN],
      [new ErrorCredencialesInvalidas(), HttpStatus.UNAUTHORIZED],
    ])('traduce $constructor.name al codigo esperado', (error, esperado) => {
      expect(resolverEstadoHttp(error)).toBe(esperado);
    });

    it('nunca devuelve 500 para un error de dominio', () => {
      // Un error de dominio es siempre un problema de la peticion, no del
      // servidor. Si alguno cayera en 500, la auditoria lo confundiria con una
      // falla real del sistema.
      const errores = [
        new ErrorRecursoNoEncontrado('x'),
        new ErrorRecursoDuplicado('x', 'y', 'z'),
        new ErrorReglaNegocio('x'),
        new ErrorTransicionInvalida('A', 'B'),
        new ErrorAccesoDenegado(),
        new ErrorCredencialesInvalidas(),
      ];

      for (const error of errores) {
        expect(resolverEstadoHttp(error)).toBeLessThan(500);
      }
    });
  });

  describe('excepciones de Nest', () => {
    it('respeta el codigo que ya traen', () => {
      expect(resolverEstadoHttp(new NotFoundException())).toBe(HttpStatus.NOT_FOUND);
      expect(resolverEstadoHttp(new BadRequestException())).toBe(
        HttpStatus.BAD_REQUEST,
      );
    });
  });

  describe('errores no previstos', () => {
    it('los trata como fallo del servidor', () => {
      expect(resolverEstadoHttp(new Error('algo inesperado'))).toBe(
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
      expect(resolverEstadoHttp('texto suelto')).toBe(
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
      expect(resolverEstadoHttp(null)).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(resolverEstadoHttp(undefined)).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    });
  });
});
