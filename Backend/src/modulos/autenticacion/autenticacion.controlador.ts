import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AutenticacionServicio, SesionIniciada } from './autenticacion.servicio';
import { Publico } from './decoradores/publico.decorador';
import { UsuarioActual } from './decoradores/usuario-actual.decorador';
import { UsuarioAutenticado } from './dominio/carga-jwt';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto';

/**
 * Controlador de autenticacion (la "C" de MVC).
 *
 * SRP: recibe la peticion, delega en el servicio y devuelve el resultado. No
 * contiene reglas de negocio ni consultas a la base de datos.
 */
@ApiTags('Autenticacion')
@Controller('autenticacion')
export class AutenticacionControlador {
  constructor(private readonly servicio: AutenticacionServicio) {}

  @Publico()
  // Limite estricto: 5 intentos por minuto por IP frena la fuerza bruta.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('iniciar-sesion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Inicia sesión y devuelve un token JWT.' })
  @ApiResponse({ status: 200, description: 'Sesión iniciada correctamente.' })
  @ApiResponse({ status: 401, description: 'Credenciales inválidas.' })
  @ApiResponse({ status: 429, description: 'Demasiados intentos. Espera un minuto.' })
  iniciarSesion(
    @Body() datos: IniciarSesionDto,
    @Req() peticion: Request,
  ): Promise<SesionIniciada> {
    // El origen se registra en la sesion para poder reconocer un acceso
    // sospechoso desde el panel del superadministrador.
    return this.servicio.iniciarSesion(datos, {
      direccionIp: this.obtenerIp(peticion),
      agenteUsuario: peticion.headers['user-agent'],
    });
  }

  @Post('cerrar-sesion')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cierra la sesión actual: el token deja de ser válido de inmediato.',
  })
  cerrarSesion(@UsuarioActual() usuario: UsuarioAutenticado): Promise<void> {
    return this.servicio.cerrarSesion(usuario.sesionId, usuario.id);
  }

  @Get('perfil')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Devuelve los datos del usuario autenticado.' })
  obtenerPerfil(@UsuarioActual() usuario: UsuarioAutenticado): UsuarioAutenticado {
    // El guardia JWT ya releyo y valido al usuario y su sesion contra la base.
    return usuario;
  }

  /**
   * IP real del cliente. Detras del proxy de nginx, `req.ip` seria la del
   * contenedor, asi que se prefiere la primera entrada de X-Forwarded-For.
   */
  private obtenerIp(peticion: Request): string | undefined {
    const reenviada = peticion.headers['x-forwarded-for'];

    if (typeof reenviada === 'string') {
      return reenviada.split(',')[0]?.trim();
    }

    if (Array.isArray(reenviada)) {
      return reenviada[0]?.split(',')[0]?.trim();
    }

    return peticion.ip;
  }
}
