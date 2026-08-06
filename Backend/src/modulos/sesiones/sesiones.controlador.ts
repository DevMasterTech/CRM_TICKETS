import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Rol, SesionUsuario } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import { UsuarioActual } from '../autenticacion/decoradores/usuario-actual.decorador';
import { UsuarioAutenticado } from '../autenticacion/dominio/carga-jwt';
import { SesionConUsuario } from './dominio/sesion.repositorio';
import { FiltrarSesionesDto } from './dto/filtrar-sesiones.dto';
import { SesionesServicio } from './sesiones.servicio';

/**
 * Gobierno de sesiones.
 *
 * Reservado al superadministrador: ver quien esta conectado y poder expulsarlo
 * es una capacidad de administracion del sistema, ajena a la atencion de
 * tickets. Un administrador normal no la necesita para su trabajo.
 */
@ApiTags('Sesiones')
@ApiBearerAuth()
@Roles(Rol.SUPERADMIN)
@Controller('sesiones')
export class SesionesControlador {
  constructor(private readonly servicio: SesionesServicio) {}

  @Get()
  @ApiOperation({
    summary: 'Lista las sesiones con su origen y última actividad.',
  })
  listar(
    @Query() filtros: FiltrarSesionesDto,
  ): Promise<ResultadoPaginado<SesionConUsuario>> {
    return this.servicio.listar(filtros);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Revoca una sesión: su token deja de servir en la petición siguiente.',
  })
  @ApiResponse({
    status: 409,
    description: 'No puedes revocar la sesión con la que estas trabajando.',
  })
  revocar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<SesionUsuario> {
    return this.servicio.revocar(id, solicitante.sesionId, solicitante.id);
  }

  @Delete('usuario/:usuarioId')
  @ApiOperation({
    summary:
      'Cierra todas las sesiones de un usuario. Para cuando se sospecha que sus credenciales quedaron expuestas.',
  })
  revocarTodasDeUsuario(
    @Param('usuarioId', new ParseUUIDPipe({ version: '4' })) usuarioId: string,
    @UsuarioActual('id') solicitanteId: string,
  ): Promise<{ revocadas: number }> {
    return this.servicio.revocarTodasDeUsuario(usuarioId, solicitanteId);
  }

  @Post('purgar')
  @ApiOperation({
    summary: 'Elimina las sesiones vencidas hace mas de 30 días.',
  })
  purgar(): Promise<{ eliminadas: number }> {
    return this.servicio.purgar();
  }
}
