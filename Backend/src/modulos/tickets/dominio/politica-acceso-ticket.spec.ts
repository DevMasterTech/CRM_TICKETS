import { Rol } from '@prisma/client';
import { ErrorAccesoDenegado } from '../../../comun/excepciones/errores-dominio';
import { UsuarioAutenticado } from '../../autenticacion/dominio/carga-jwt';
import { PoliticaAccesoTicket } from './politica-acceso-ticket';

const usuario = (rol: Rol, id = 'usuario-1'): UsuarioAutenticado => ({
  id,
  rol,
  correo: `${id}@empresa.com`,
  nombreUsuario: id.toUpperCase(),
  nombreCompleto: 'Usuario de Prueba',
  sesionId: `sesion-${id}`,
});

const ticket = (agenteAsignadoId: string | null, creadoPorId = 'otro-usuario') => ({
  agenteAsignadoId,
  creadoPorId,
});

describe('PoliticaAccesoTicket', () => {
  describe('visibilidad total', () => {
    it('la tienen superadmin, administrador y supervisor', () => {
      expect(PoliticaAccesoTicket.tieneVisibilidadTotal(usuario(Rol.SUPERADMIN))).toBe(
        true,
      );
      expect(PoliticaAccesoTicket.tieneVisibilidadTotal(usuario(Rol.ADMINISTRADOR))).toBe(
        true,
      );
      expect(PoliticaAccesoTicket.tieneVisibilidadTotal(usuario(Rol.SUPERVISOR))).toBe(
        true,
      );
    });

    it('no la tiene el agente', () => {
      expect(PoliticaAccesoTicket.tieneVisibilidadTotal(usuario(Rol.AGENTE))).toBe(false);
    });
  });

  describe('capacidad de forzar', () => {
    it('la tiene unicamente el superadministrador', () => {
      expect(PoliticaAccesoTicket.puedeForzar(usuario(Rol.SUPERADMIN))).toBe(true);

      // Deliberadamente no se deduce de la jerarquia de niveles: un
      // administrador tiene visibilidad total pero no puede romper las reglas
      // del ciclo de vida.
      for (const rol of [Rol.ADMINISTRADOR, Rol.SUPERVISOR, Rol.AGENTE]) {
        expect(PoliticaAccesoTicket.puedeForzar(usuario(rol))).toBe(false);
      }
    });

    it('validarForzado rechaza a cualquiera que no sea superadministrador', () => {
      expect(() =>
        PoliticaAccesoTicket.validarForzado(usuario(Rol.SUPERADMIN)),
      ).not.toThrow();

      expect(() =>
        PoliticaAccesoTicket.validarForzado(usuario(Rol.ADMINISTRADOR)),
      ).toThrow(ErrorAccesoDenegado);
    });
  });

  describe('restriccion de listado', () => {
    it('no restringe a los roles de supervision', () => {
      expect(
        PoliticaAccesoTicket.restriccionListado(usuario(Rol.SUPERVISOR)),
      ).toBeUndefined();
    });

    it('restringe al agente a sus propios tickets', () => {
      expect(PoliticaAccesoTicket.restriccionListado(usuario(Rol.AGENTE, 'ana'))).toBe(
        'ana',
      );
    });
  });

  describe('lectura', () => {
    it('el supervisor lee cualquier ticket', () => {
      expect(() =>
        PoliticaAccesoTicket.validarLectura(usuario(Rol.SUPERVISOR), ticket('ajeno')),
      ).not.toThrow();
    });

    it('el agente lee los propios', () => {
      expect(() =>
        PoliticaAccesoTicket.validarLectura(usuario(Rol.AGENTE, 'ana'), ticket('ana')),
      ).not.toThrow();
    });

    it('el agente lee los que estan sin asignar, para poder tomarlos', () => {
      expect(() =>
        PoliticaAccesoTicket.validarLectura(usuario(Rol.AGENTE, 'ana'), ticket(null)),
      ).not.toThrow();
    });

    it('el agente lee los que el mismo registro', () => {
      expect(() =>
        PoliticaAccesoTicket.validarLectura(
          usuario(Rol.AGENTE, 'ana'),
          ticket('carlos', 'ana'),
        ),
      ).not.toThrow();
    });

    it('el agente no lee un ticket ajeno que no creo', () => {
      expect(() =>
        PoliticaAccesoTicket.validarLectura(
          usuario(Rol.AGENTE, 'ana'),
          ticket('carlos', 'admin'),
        ),
      ).toThrow(ErrorAccesoDenegado);
    });
  });

  describe('escritura', () => {
    it('ser el autor no habilita a modificar un ticket ajeno', () => {
      // Diferencia deliberada respecto a la lectura: ver no es operar.
      expect(() =>
        PoliticaAccesoTicket.validarEscritura(usuario(Rol.AGENTE, 'ana'), ticket('carlos')),
      ).toThrow(ErrorAccesoDenegado);
    });

    it('el agente modifica los propios y los libres', () => {
      expect(() =>
        PoliticaAccesoTicket.validarEscritura(usuario(Rol.AGENTE, 'ana'), ticket('ana')),
      ).not.toThrow();

      expect(() =>
        PoliticaAccesoTicket.validarEscritura(usuario(Rol.AGENTE, 'ana'), ticket(null)),
      ).not.toThrow();
    });
  });

  describe('reasignacion', () => {
    it('el supervisor asigna a cualquiera', () => {
      expect(() =>
        PoliticaAccesoTicket.validarReasignacion(usuario(Rol.SUPERVISOR), 'carlos'),
      ).not.toThrow();
    });

    it('el agente solo puede tomar el ticket para si mismo', () => {
      expect(() =>
        PoliticaAccesoTicket.validarReasignacion(usuario(Rol.AGENTE, 'ana'), 'ana'),
      ).not.toThrow();

      expect(() =>
        PoliticaAccesoTicket.validarReasignacion(usuario(Rol.AGENTE, 'ana'), 'carlos'),
      ).toThrow(ErrorAccesoDenegado);
    });
  });
});
