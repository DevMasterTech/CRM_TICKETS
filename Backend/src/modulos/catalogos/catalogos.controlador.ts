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
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CategoriaTicket, Ciudad, PoliticaSla, Rol } from '@prisma/client';
import { IsOptional, IsUUID } from 'class-validator';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import { CatalogosServicio } from './catalogos.servicio';
import {
  CiudadConSucursales,
  SucursalConCiudad,
} from './dominio/catalogos.repositorio';
import { ActualizarCategoriaDto } from './dto/actualizar-categoria.dto';
import { ActualizarSucursalDto } from './dto/actualizar-sucursal.dto';
import { CrearCategoriaDto } from './dto/crear-categoria.dto';
import { CrearCiudadDto } from './dto/crear-ciudad.dto';
import { CrearSucursalDto } from './dto/crear-sucursal.dto';

/** Filtro opcional del listado de sucursales. */
class FiltrarSucursalesDto {
  @IsOptional()
  @IsUUID('4')
  ciudadId?: string;
}

/**
 * Catalogos de referencia.
 *
 * La lectura esta abierta a cualquier usuario autenticado porque alimenta los
 * selectores de la interfaz. La escritura queda restringida: agregar ciudades,
 * sucursales o categorias sin control es la via rapida a un catalogo con
 * duplicados y variantes de escritura, justo lo que se busca evitar al
 * normalizar.
 */
@ApiTags('Catalogos')
@ApiBearerAuth()
@Controller('catalogos')
export class CatalogosControlador {
  constructor(private readonly servicio: CatalogosServicio) {}

  @Get('ciudades')
  @ApiOperation({
    summary: 'Lista las ciudades con el número de sucursales de cada una.',
  })
  listarCiudades(): Promise<CiudadConSucursales[]> {
    return this.servicio.listarCiudades();
  }

  @Post('ciudades')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Agrega una ciudad al catálogo.' })
  crearCiudad(@Body() datos: CrearCiudadDto): Promise<Ciudad> {
    return this.servicio.crearCiudad(datos);
  }

  @Get('sucursales')
  @ApiQuery({ name: 'ciudadId', required: false })
  @ApiOperation({
    summary: 'Lista las sucursales activas con su ciudad, opcionalmente filtradas.',
  })
  listarSucursales(
    @Query() filtros: FiltrarSucursalesDto,
  ): Promise<SucursalConCiudad[]> {
    return this.servicio.listarSucursales(filtros.ciudadId);
  }

  @Post('sucursales')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Agrega una sucursal al catálogo.' })
  crearSucursal(@Body() datos: CrearSucursalDto): Promise<SucursalConCiudad> {
    return this.servicio.crearSucursal(datos);
  }

  @Patch('sucursales/:id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Actualiza una sucursal. Con activa = true vuelve a abrirla.',
  })
  @ApiResponse({ status: 409, description: 'Ya existe otra sucursal con ese nombre.' })
  actualizarSucursal(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: ActualizarSucursalDto,
  ): Promise<SucursalConCiudad> {
    return this.servicio.actualizarSucursal(id, datos);
  }

  @Delete('sucursales/:id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Cierra una sucursal (baja logica).',
    description:
      'No se borra: los clientes la referencian y el historico de a que sucursal ' +
      'pertenecia cada uno debe sobrevivir. Se rechaza si tiene clientes asignados.',
  })
  @ApiResponse({ status: 409, description: 'La sucursal tiene clientes asignados.' })
  desactivarSucursal(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<SucursalConCiudad> {
    return this.servicio.desactivarSucursal(id);
  }

  @Get('categorias')
  @ApiOperation({
    summary: 'Lista las categorias de ticket activas.',
    description:
      'Cada categoría trae `exigeFactura`: si es true, un ticket de esa categoría ' +
      'no se puede crear sin una factura del ERP con ítems seleccionados. El ' +
      'formulario de alta lo usa para pedir la factura antes de guardar.',
  })
  listarCategorias(): Promise<CategoriaTicket[]> {
    return this.servicio.listarCategorias(true);
  }

  @Post('categorias')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Agrega una categoría de ticket.' })
  @ApiResponse({ status: 409, description: 'Ya existe una categoría con ese nombre.' })
  crearCategoria(@Body() datos: CrearCategoriaDto): Promise<CategoriaTicket> {
    return this.servicio.crearCategoria(datos);
  }

  @Patch('categorias/:id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Actualiza una categoría de ticket.',
    description:
      'Es la vía para encender o apagar `exigeFactura`. Antes de encenderla ' +
      'conviene consultar GET categorias/:id/tickets-sin-factura: los tickets ya ' +
      'registrados sin respaldo no se corrigen solos.',
  })
  @ApiResponse({ status: 409, description: 'Ya existe otra categoría con ese nombre.' })
  actualizarCategoria(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: ActualizarCategoriaDto,
  ): Promise<CategoriaTicket> {
    return this.servicio.actualizarCategoria(id, datos);
  }

  @Get('categorias/:id/tickets-sin-factura')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Cuántos tickets de la categoría no tienen ninguna factura vinculada.',
    description:
      'Se consulta antes de exigir factura en una categoría: es el número de ' +
      'tickets que quedarían sin cumplir la regla nueva.',
  })
  async contarTicketsSinFactura(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<{ ticketsSinFactura: number }> {
    return { ticketsSinFactura: await this.servicio.contarTicketsSinFactura(id) };
  }

  @Get('politicas-sla')
  @ApiOperation({
    summary: 'Políticas de SLA vigentes, con los plazos por prioridad.',
  })
  listarPoliticas(): Promise<PoliticaSla[]> {
    return this.servicio.listarPoliticasVigentes();
  }
}
