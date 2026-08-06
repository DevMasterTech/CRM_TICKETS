import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Notificacion, Rol } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import { UsuarioActual } from '../autenticacion/decoradores/usuario-actual.decorador';
import { FiltrarNotificacionesDto } from './dto/filtrar-notificaciones.dto';
import { NotificacionesServicio, ResumenVigilancia } from './notificaciones.servicio';

/**
 * Notificaciones del usuario autenticado.
 *
 * Todas las rutas operan sobre las notificaciones de quien pide: el
 * identificador de usuario se toma del token, nunca de la URL, de modo que no
 * existe forma de leer los avisos de otra persona.
 */
@ApiTags('Notificaciones')
@ApiBearerAuth()
@Controller('notificaciones')
export class NotificacionesControlador {
  constructor(private readonly servicio: NotificacionesServicio) {}

  @Get()
  @ApiOperation({ summary: 'Notificaciones del usuario autenticado.' })
  listar(
    @UsuarioActual('id') usuarioId: string,
    @Query() filtros: FiltrarNotificacionesDto,
  ): Promise<ResultadoPaginado<Notificacion>> {
    return this.servicio.listar(usuarioId, filtros);
  }

  @Get('sin-leer')
  @ApiOperation({
    summary: 'Cuenta de avisos sin leer, para el indicador de la campana.',
  })
  contarNoLeidas(
    @UsuarioActual('id') usuarioId: string,
  ): Promise<{ noLeidas: number }> {
    return this.servicio.contarNoLeidas(usuarioId);
  }

  @Patch('leer-todas')
  @ApiOperation({ summary: 'Marca como leidas todas las notificaciones propias.' })
  marcarTodasLeidas(
    @UsuarioActual('id') usuarioId: string,
  ): Promise<{ marcadas: number }> {
    return this.servicio.marcarTodasLeidas(usuarioId);
  }

  @Patch(':id/leer')
  @ApiOperation({ summary: 'Marca una notificación como leida.' })
  @ApiResponse({ status: 404, description: 'No existe o no es tuya.' })
  marcarLeida(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual('id') usuarioId: string,
  ): Promise<Notificacion> {
    return this.servicio.marcarLeida(id, usuarioId);
  }

  @Post('vigilar')
  // Disparo manual de la ronda de vigilancia. Solo el superadministrador: es
  // una operacion de gobierno del sistema y puede generar correos.
  @Roles(Rol.SUPERADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Ejecuta de inmediato la deteccion de tickets estancados, sin esperar al proceso programado.',
  })
  vigilarAhora(): Promise<ResumenVigilancia> {
    return this.servicio.vigilarTicketsEstancados();
  }
}
