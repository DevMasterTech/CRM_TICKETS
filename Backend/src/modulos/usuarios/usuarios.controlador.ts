import {
  Body,
  Controller,
  Delete,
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
import { Rol } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import { UsuarioActual } from '../autenticacion/decoradores/usuario-actual.decorador';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CambiarClaveDto } from './dto/cambiar-clave.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { FiltrarUsuariosDto } from './dto/filtrar-usuarios.dto';
import { UsuarioPublico, UsuariosServicio } from './usuarios.servicio';

/**
 * Controlador de usuarios.
 *
 * La gestion de cuentas es exclusiva del administrador, salvo el cambio de
 * la propia contrasena, que cualquier usuario autenticado puede hacer.
 */
@ApiTags('Usuarios')
@ApiBearerAuth()
@Controller('usuarios')
export class UsuariosControlador {
  constructor(private readonly servicio: UsuariosServicio) {}

  @Post()
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Registra un nuevo usuario del sistema.' })
  @ApiResponse({ status: 201, description: 'Usuario creado.' })
  @ApiResponse({ status: 409, description: 'El correo ya esta registrado.' })
  crear(@Body() datos: CrearUsuarioDto): Promise<UsuarioPublico> {
    return this.servicio.crear(datos);
  }

  @Get()
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Lista usuarios con filtros y paginacion.' })
  listar(
    @Query() filtros: FiltrarUsuariosDto,
  ): Promise<ResultadoPaginado<UsuarioPublico>> {
    return this.servicio.listar(filtros);
  }

  // Ruta declarada antes de :id para que "mi-clave" no se interprete como UUID.
  @Patch('mi-clave')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cambia la contraseña del usuario autenticado.' })
  @ApiResponse({ status: 204, description: 'Contraseña actualizada.' })
  @ApiResponse({ status: 401, description: 'La contraseña actual no coincide.' })
  cambiarMiClave(
    @UsuarioActual('id') idUsuario: string,
    @Body() datos: CambiarClaveDto,
  ): Promise<void> {
    return this.servicio.cambiarClave(idUsuario, datos);
  }

  @Get(':id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Obtiene un usuario por su identificador.' })
  obtener(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<UsuarioPublico> {
    return this.servicio.obtenerPorId(id);
  }

  @Patch(':id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Actualiza los datos de un usuario.' })
  actualizar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: ActualizarUsuarioDto,
  ): Promise<UsuarioPublico> {
    return this.servicio.actualizar(id, datos);
  }

  @Delete(':id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Desactiva un usuario (baja logica, conserva su historial).',
  })
  @ApiResponse({ status: 409, description: 'No puedes desactivar tu propia cuenta.' })
  desactivar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual('id') idSolicitante: string,
  ): Promise<UsuarioPublico> {
    return this.servicio.desactivar(id, idSolicitante);
  }
}
