import { Inject, Injectable } from '@nestjs/common';
import { Usuario } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import {
  ErrorCredencialesInvalidas,
  ErrorRecursoDuplicado,
  ErrorRecursoNoEncontrado,
  ErrorReglaNegocio,
} from '../../comun/excepciones/errores-dominio';
import { SERVICIO_HASH, ServicioHash } from './dominio/servicio-hash';
import {
  USUARIO_REPOSITORIO,
  UsuarioRepositorio,
} from './dominio/usuario.repositorio';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CambiarClaveDto } from './dto/cambiar-clave.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { FiltrarUsuariosDto } from './dto/filtrar-usuarios.dto';

/** Usuario sin el hash de la contrasena: es lo unico que sale de la capa. */
export type UsuarioPublico = Omit<Usuario, 'claveHash'>;

/**
 * Reglas de negocio de usuarios.
 *
 * Depende de las interfaces UsuarioRepositorio y ServicioHash, nunca de
 * Prisma ni de bcrypt (DIP). Eso permite probarlo con dobles en memoria sin
 * levantar la base de datos.
 */
@Injectable()
export class UsuariosServicio {
  constructor(
    @Inject(USUARIO_REPOSITORIO)
    private readonly repositorio: UsuarioRepositorio,
    @Inject(SERVICIO_HASH)
    private readonly hash: ServicioHash,
  ) {}

  async crear(datos: CrearUsuarioDto): Promise<UsuarioPublico> {
    // Se valida antes de cifrar: no gastamos ~250 ms de bcrypt en datos que ya
    // sabemos duplicados.
    if (await this.repositorio.existeCorreo(datos.correo)) {
      throw new ErrorRecursoDuplicado('un usuario', 'correo', datos.correo);
    }

    if (await this.repositorio.existeNombreUsuario(datos.nombreUsuario)) {
      throw new ErrorRecursoDuplicado('un usuario', 'nombre de usuario', datos.nombreUsuario);
    }

    const claveHash = await this.hash.cifrar(datos.clave);

    const usuario = await this.repositorio.crear({
      nombreCompleto: datos.nombreCompleto,
      nombreUsuario: datos.nombreUsuario,
      correo: datos.correo,
      claveHash,
      rol: datos.rol,
    });

    return this.aPublico(usuario);
  }

  async listar(filtros: FiltrarUsuariosDto): Promise<ResultadoPaginado<UsuarioPublico>> {
    const resultado = await this.repositorio.listar(filtros);

    return new ResultadoPaginado(
      resultado.datos.map((usuario) => this.aPublico(usuario)),
      resultado.meta.total,
      resultado.meta.pagina,
      resultado.meta.limite,
    );
  }

  async obtenerPorId(id: string): Promise<UsuarioPublico> {
    return this.aPublico(await this.obtenerOFallar(id));
  }

  async actualizar(id: string, datos: ActualizarUsuarioDto): Promise<UsuarioPublico> {
    await this.obtenerOFallar(id);

    if (datos.correo && (await this.repositorio.existeCorreo(datos.correo, id))) {
      throw new ErrorRecursoDuplicado('un usuario', 'correo', datos.correo);
    }

    if (
      datos.nombreUsuario &&
      (await this.repositorio.existeNombreUsuario(datos.nombreUsuario, id))
    ) {
      throw new ErrorRecursoDuplicado(
        'un usuario',
        'nombre de usuario',
        datos.nombreUsuario,
      );
    }

    const actualizado = await this.repositorio.actualizar(id, datos);
    return this.aPublico(actualizado);
  }

  async cambiarClave(id: string, datos: CambiarClaveDto): Promise<void> {
    const usuario = await this.obtenerOFallar(id);

    const claveCorrecta = await this.hash.verificar(datos.claveActual, usuario.claveHash);
    if (!claveCorrecta) {
      throw new ErrorCredencialesInvalidas();
    }

    if (datos.claveActual === datos.claveNueva) {
      throw new ErrorReglaNegocio('La nueva contrasena debe ser distinta a la actual.');
    }

    const claveHash = await this.hash.cifrar(datos.claveNueva);
    await this.repositorio.actualizar(id, { claveHash });
  }

  /**
   * Desactiva un usuario en lugar de borrarlo: sus tickets y comentarios
   * historicos deben conservar autoria.
   */
  async desactivar(id: string, idSolicitante: string): Promise<UsuarioPublico> {
    if (id === idSolicitante) {
      throw new ErrorReglaNegocio('No puedes desactivar tu propia cuenta.');
    }

    await this.obtenerOFallar(id);
    return this.aPublico(await this.repositorio.desactivar(id));
  }

  /** Busca por id o lanza 404. Centraliza la comprobacion (DRY). */
  private async obtenerOFallar(id: string): Promise<Usuario> {
    const usuario = await this.repositorio.buscarPorId(id);
    if (!usuario) {
      throw new ErrorRecursoNoEncontrado('el usuario', id);
    }
    return usuario;
  }

  /** Elimina el hash antes de que el dato salga del servicio. */
  private aPublico(usuario: Usuario): UsuarioPublico {
    const { claveHash: _claveHash, ...publico } = usuario;
    return publico;
  }
}
