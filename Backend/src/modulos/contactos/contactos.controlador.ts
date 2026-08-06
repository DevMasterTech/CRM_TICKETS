import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Contacto, Rol } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import { ContactosServicio } from './contactos.servicio';
import { ActualizarContactoDto } from './dto/actualizar-contacto.dto';
import { CrearContactoDto } from './dto/crear-contacto.dto';
import { FiltrarContactosDto } from './dto/filtrar-contactos.dto';

@ApiTags('Contactos')
@ApiBearerAuth()
@Controller('contactos')
export class ContactosControlador {
  constructor(private readonly servicio: ContactosServicio) {}

  @Post()
  @ApiOperation({ summary: 'Registra un contacto dentro de un cliente.' })
  @ApiResponse({ status: 404, description: 'El cliente indicado no existe.' })
  crear(@Body() datos: CrearContactoDto): Promise<Contacto> {
    return this.servicio.crear(datos);
  }

  @Get()
  @ApiOperation({ summary: 'Lista contactos, opcionalmente por cliente.' })
  listar(@Query() filtros: FiltrarContactosDto): Promise<ResultadoPaginado<Contacto>> {
    return this.servicio.listar(filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un contacto por su identificador.' })
  obtener(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<Contacto> {
    return this.servicio.obtenerPorId(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza los datos de un contacto.' })
  actualizar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: ActualizarContactoDto,
  ): Promise<Contacto> {
    return this.servicio.actualizar(id, datos);
  }

  @Patch(':id/principal')
  @ApiOperation({
    summary: 'Marca el contacto como principal del cliente (desmarca el anterior).',
  })
  establecerPrincipal(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<Contacto> {
    return this.servicio.establecerPrincipal(id);
  }

  @Delete(':id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Da de baja un contacto (baja logica).' })
  @ApiResponse({ status: 409, description: 'El contacto tiene tickets sin cerrar.' })
  eliminar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<Contacto> {
    return this.servicio.eliminar(id);
  }
}
