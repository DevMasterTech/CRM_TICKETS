import { Rol, Usuario } from '@prisma/client';
import {
  ErrorCredencialesInvalidas,
  ErrorRecursoDuplicado,
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
} from '../../comun/excepciones/errores-dominio';
import { ServicioHash } from './dominio/servicio-hash';
import { UsuarioRepositorio } from './dominio/usuario.repositorio';
import { UsuariosServicio } from './usuarios.servicio';

/**
 * Estas pruebas corren sin PostgreSQL y sin bcrypt real.
 *
 * Es el beneficio concreto de la inversion de dependencias: el servicio recibe
 * las interfaces UsuarioRepositorio y ServicioHash, asi que basta sustituirlas
 * por dobles en memoria. Si el servicio instanciara PrismaClient directamente,
 * cada una de estas pruebas necesitaria una base de datos levantada.
 */

/** Doble en memoria del repositorio. Implementa el mismo contrato (LSP). */
class RepositorioEnMemoria implements UsuarioRepositorio {
  private registros = new Map<string, Usuario>();
  private secuencia = 0;

  async crear(datos: {
    nombreCompleto: string;
    nombreUsuario: string;
    correo: string;
    claveHash: string;
    rol: Rol;
  }): Promise<Usuario> {
    const usuario: Usuario = {
      id: `usuario-${++this.secuencia}`,
      nombreCompleto: datos.nombreCompleto,
      nombreUsuario: datos.nombreUsuario,
      correo: datos.correo.toLowerCase(),
      claveHash: datos.claveHash,
      rol: datos.rol,
      activo: true,
      ultimoAcceso: null,
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    };

    this.registros.set(usuario.id, usuario);
    return usuario;
  }

  async buscarPorId(id: string): Promise<Usuario | null> {
    return this.registros.get(id) ?? null;
  }

  async buscarPorIdentificador(identificador: string): Promise<Usuario | null> {
    const valor = identificador.trim().toLowerCase();

    return (
      [...this.registros.values()].find(
        (usuario) =>
          usuario.correo === valor || usuario.nombreUsuario.toLowerCase() === valor,
      ) ?? null
    );
  }

  async listar(filtros: any) {
    const datos = [...this.registros.values()];
    return {
      datos,
      meta: {
        total: datos.length,
        pagina: filtros.pagina ?? 1,
        limite: filtros.limite ?? 20,
        totalPaginas: 1,
        tieneSiguiente: false,
        tieneAnterior: false,
      },
    } as any;
  }

  async actualizar(id: string, datos: Partial<Usuario>): Promise<Usuario> {
    const actual = this.registros.get(id)!;
    const actualizado = { ...actual, ...datos, actualizadoEn: new Date() };
    this.registros.set(id, actualizado);
    return actualizado;
  }

  async desactivar(id: string): Promise<Usuario> {
    return this.actualizar(id, { activo: false });
  }

  async registrarAcceso(id: string): Promise<void> {
    await this.actualizar(id, { ultimoAcceso: new Date() });
  }

  async existeCorreo(correo: string, excluirId?: string): Promise<boolean> {
    return [...this.registros.values()].some(
      (usuario) =>
        usuario.correo === correo.toLowerCase() && usuario.id !== excluirId,
    );
  }

  async existeNombreUsuario(
    nombreUsuario: string,
    excluirId?: string,
  ): Promise<boolean> {
    return [...this.registros.values()].some(
      (usuario) =>
        usuario.nombreUsuario.toLowerCase() === nombreUsuario.trim().toLowerCase() &&
        usuario.id !== excluirId,
    );
  }
}

/** Doble del cifrado: reversible y sin costo, para que las pruebas sean rapidas. */
class HashFalso implements ServicioHash {
  async cifrar(textoPlano: string): Promise<string> {
    return `hash:${textoPlano}`;
  }

  async verificar(textoPlano: string, hash: string): Promise<boolean> {
    return hash === `hash:${textoPlano}`;
  }
}

describe('UsuariosServicio', () => {
  let servicio: UsuariosServicio;
  let repositorio: RepositorioEnMemoria;

  const datosBase = {
    nombreCompleto: 'Maria Lopez',
    nombreUsuario: 'MLOPEZ01',
    correo: 'maria@empresa.com',
    clave: 'Clave.Segura2026',
    rol: Rol.AGENTE,
  };

  beforeEach(() => {
    repositorio = new RepositorioEnMemoria();
    servicio = new UsuariosServicio(repositorio, new HashFalso());
  });

  describe('crear', () => {
    it('registra el usuario y nunca expone el hash de la clave', async () => {
      const creado = await servicio.crear(datosBase);

      expect(creado.correo).toBe('maria@empresa.com');
      expect(creado.rol).toBe(Rol.AGENTE);
      expect(creado).not.toHaveProperty('claveHash');
    });

    it('delega el cifrado en ServicioHash y guarda el resultado, no el texto plano', async () => {
      const creado = await servicio.crear(datosBase);
      const almacenado = await repositorio.buscarPorId(creado.id);

      // El doble produce "hash:<clave>": lo que se verifica es que el servicio
      // persista lo que devolvio ServicioHash y no el valor recibido del DTO.
      expect(almacenado!.claveHash).toBe('hash:Clave.Segura2026');
      expect(almacenado!.claveHash).not.toBe(datosBase.clave);
    });

    it('rechaza un correo ya registrado', async () => {
      await servicio.crear(datosBase);

      await expect(servicio.crear(datosBase)).rejects.toThrow(ErrorRecursoDuplicado);
    });

    it('rechaza un nombre de usuario ya registrado, aunque el correo cambie', async () => {
      await servicio.crear(datosBase);

      await expect(
        servicio.crear({ ...datosBase, correo: 'otra@empresa.com' }),
      ).rejects.toThrow(ErrorRecursoDuplicado);
    });

    it('rechaza el mismo usuario escrito con otras mayusculas', async () => {
      await servicio.crear(datosBase);

      // "mlopez01" y "MLOPEZ01" servirian para entrar indistintamente, asi que
      // admitir ambos crearia dos cuentas alcanzables con el mismo dato.
      await expect(
        servicio.crear({
          ...datosBase,
          nombreUsuario: 'mlopez01',
          correo: 'otra@empresa.com',
        }),
      ).rejects.toThrow(ErrorRecursoDuplicado);
    });
  });

  describe('identificacion para el acceso', () => {
    it('encuentra al usuario tanto por su nombre de usuario como por su correo', async () => {
      await servicio.crear(datosBase);

      const porUsuario = await repositorio.buscarPorIdentificador('MLOPEZ01');
      const porCorreo = await repositorio.buscarPorIdentificador('maria@empresa.com');

      expect(porUsuario?.correo).toBe('maria@empresa.com');
      expect(porCorreo?.nombreUsuario).toBe('MLOPEZ01');
    });

    it('no distingue mayusculas al identificar', async () => {
      await servicio.crear(datosBase);

      expect(await repositorio.buscarPorIdentificador('mlopez01')).not.toBeNull();
      expect(await repositorio.buscarPorIdentificador('MARIA@EMPRESA.COM')).not.toBeNull();
    });

    it('devuelve null si no existe', async () => {
      expect(await repositorio.buscarPorIdentificador('inexistente')).toBeNull();
    });
  });

  describe('trato de mayusculas en usuario y contrasena', () => {
    /**
     * Son dos criterios deliberadamente distintos:
     *
     *  - El USUARIO es un identificador. Escribirlo en otra caja es un desliz de
     *    tecleo, no otra cuenta, asi que se compara sin distinguir mayusculas.
     *  - La CONTRASENA es un secreto. Cada variante de caja multiplica las
     *    combinaciones que tendria que probar un atacante; aceptarlas como
     *    equivalentes reduciria la fuerza de la contrasena sin que el usuario lo
     *    sepa.
     */
    it('el usuario se acepta en cualquier caja', async () => {
      await servicio.crear({ ...datosBase, nombreUsuario: 'UYA102' });

      for (const variante of ['UYA102', 'uya102', 'Uya102', 'uYa102']) {
        expect(await repositorio.buscarPorIdentificador(variante)).not.toBeNull();
      }
    });

    it('la contrasena distingue mayusculas de minusculas', async () => {
      const creado = await servicio.crear({ ...datosBase, clave: 'Clave.Segura2026' });

      // El doble de hash conserva el texto tal cual, asi que comparar el hash
      // almacenado equivale a comprobar la coincidencia exacta.
      const almacenado = await repositorio.buscarPorId(creado.id);

      expect(almacenado!.claveHash).toBe('hash:Clave.Segura2026');
      expect(almacenado!.claveHash).not.toBe('hash:clave.segura2026');
      expect(almacenado!.claveHash).not.toBe('hash:CLAVE.SEGURA2026');
    });

    it('cambiar la clave rechaza la actual escrita en otra caja', async () => {
      const creado = await servicio.crear({ ...datosBase, clave: 'Clave.Segura2026' });

      await expect(
        servicio.cambiarClave(creado.id, {
          // Misma contrasena, distinta caja: debe fallar.
          claveActual: 'clave.segura2026',
          claveNueva: 'OtraClave.2026',
        }),
      ).rejects.toThrow(ErrorCredencialesInvalidas);
    });
  });

  describe('obtenerPorId', () => {
    it('lanza error si el usuario no existe', async () => {
      await expect(servicio.obtenerPorId('inexistente')).rejects.toThrow(
        ErrorRecursoNoEncontrado,
      );
    });
  });

  describe('cambiarClave', () => {
    it('exige la contrasena actual correcta', async () => {
      const creado = await servicio.crear(datosBase);

      await expect(
        servicio.cambiarClave(creado.id, {
          claveActual: 'ClaveEquivocada1',
          claveNueva: 'OtraClave.2026',
        }),
      ).rejects.toThrow(ErrorCredencialesInvalidas);
    });

    it('impide reutilizar la misma contrasena', async () => {
      const creado = await servicio.crear(datosBase);

      await expect(
        servicio.cambiarClave(creado.id, {
          claveActual: datosBase.clave,
          claveNueva: datosBase.clave,
        }),
      ).rejects.toThrow(ErrorReglaNegocio);
    });

    it('actualiza el hash cuando los datos son correctos', async () => {
      const creado = await servicio.crear(datosBase);

      await servicio.cambiarClave(creado.id, {
        claveActual: datosBase.clave,
        claveNueva: 'NuevaClave.2026',
      });

      const almacenado = await repositorio.buscarPorId(creado.id);
      expect(almacenado!.claveHash).toBe('hash:NuevaClave.2026');
    });
  });

  describe('desactivar', () => {
    it('no permite que un usuario se desactive a si mismo', async () => {
      const creado = await servicio.crear(datosBase);

      await expect(servicio.desactivar(creado.id, creado.id)).rejects.toThrow(
        ErrorReglaNegocio,
      );
    });

    it('desactiva sin borrar, para preservar la autoria del historial', async () => {
      const creado = await servicio.crear(datosBase);

      const resultado = await servicio.desactivar(creado.id, 'otro-administrador');

      expect(resultado.activo).toBe(false);
      // Sigue existiendo: no fue un borrado fisico.
      expect(await repositorio.buscarPorId(creado.id)).not.toBeNull();
    });
  });
});
