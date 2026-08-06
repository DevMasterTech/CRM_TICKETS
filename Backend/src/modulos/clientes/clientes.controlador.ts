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
import { Cliente, Rol } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import { ClientesServicio } from './clientes.servicio';
import { ClienteConResumen } from './dominio/cliente.repositorio';
import { ActualizarClienteDto } from './dto/actualizar-cliente.dto';
import { CrearClienteDto } from './dto/crear-cliente.dto';
import { FiltrarClientesDto } from './dto/filtrar-clientes.dto';

@ApiTags('Clientes')
@ApiBearerAuth()
@Controller('clientes')
export class ClientesControlador {
  constructor(private readonly servicio: ClientesServicio) {}

  @Post()
  // Sin restriccion de rol: cualquier usuario autenticado puede dar de alta un
  // cliente. Quien atiende un ticket es a menudo el primero en descubrir que la
  // empresa que llama no esta registrada, y obligarle a pedirselo a un
  // supervisor solo detiene la atencion. La baja si sigue reservada, porque
  // desactivar una cuenta afecta a todo su historico.
  @ApiOperation({
    summary: 'Registra un nuevo cliente. Disponible para cualquier rol.',
  })
  @ApiResponse({ status: 409, description: 'La identificación fiscal ya existe.' })
  crear(@Body() datos: CrearClienteDto): Promise<Cliente> {
    return this.servicio.crear(datos);
  }

  @Get()
  @ApiOperation({
    summary: 'Lista clientes con filtros, paginacion y conteo de tickets.',
  })
  listar(
    @Query() filtros: FiltrarClientesDto,
  ): Promise<ResultadoPaginado<ClienteConResumen>> {
    return this.servicio.listar(filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene la ficha completa de un cliente.' })
  obtener(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<ClienteConResumen> {
    return this.servicio.obtenerPorId(id);
  }

  @Patch(':id')
  // Sin restriccion de rol, por la misma razon que el alta: quien atiende la
  // llamada es quien descubre que el telefono o la direccion estan mal, y
  // obligarle a escalar una correccion de un dato deja el error en la base.
  // La baja si sigue reservada: desactivar una cuenta afecta a su historico
  // completo, no a un campo.
  @ApiOperation({
    summary: 'Actualiza los datos de un cliente. Disponible para cualquier rol.',
  })
  @ApiResponse({ status: 409, description: 'La identificación fiscal ya existe.' })
  actualizar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: ActualizarClienteDto,
  ): Promise<Cliente> {
    return this.servicio.actualizar(id, datos);
  }

  @Delete(':id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Da de baja un cliente (baja logica).' })
  @ApiResponse({ status: 409, description: 'El cliente tiene tickets sin cerrar.' })
  eliminar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<Cliente> {
    return this.servicio.eliminar(id);
  }
}
