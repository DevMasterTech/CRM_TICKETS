import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Rol } from '@prisma/client';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import { UsuarioActual } from '../autenticacion/decoradores/usuario-actual.decorador';
import { UsuarioAutenticado } from '../autenticacion/dominio/carga-jwt';
import {
  RendimientoAgente,
  ResumenTablero,
  TicketsPorCliente,
} from './dominio/reportes.repositorio';
import { RangoReporteDto } from './dto/rango-reporte.dto';
import { ReportesServicio, Tablero } from './reportes.servicio';

@ApiTags('Reportes')
@ApiBearerAuth()
@Controller('reportes')
export class ReportesControlador {
  constructor(private readonly servicio: ReportesServicio) {}

  @Get('tablero')
  @ApiOperation({
    summary:
      'Tablero completo: indicadores, distribuciones, serie diaria y top de clientes.',
  })
  obtenerTablero(
    @Query() parametros: RangoReporteDto,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<Tablero> {
    return this.servicio.obtenerTablero(parametros, solicitante);
  }

  @Get('resumen')
  @ApiOperation({
    summary: 'Solo los indicadores principales, para widgets ligeros.',
  })
  obtenerResumen(
    @Query() parametros: RangoReporteDto,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<ResumenTablero> {
    return this.servicio.obtenerResumen(parametros, solicitante);
  }

  @Get('agentes')
  // Comparar el desempeno entre personas es informacion de gestion: un agente
  // no accede al rendimiento de sus companeros.
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Rendimiento comparado de los agentes activos.' })
  obtenerRendimientoAgentes(
    @Query() parametros: RangoReporteDto,
  ): Promise<RendimientoAgente[]> {
    return this.servicio.obtenerRendimientoAgentes(parametros);
  }

  @Get('clientes')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({ summary: 'Clientes con mayor volumen de tickets en el rango.' })
  obtenerTopClientes(@Query() parametros: RangoReporteDto): Promise<TicketsPorCliente[]> {
    return this.servicio.obtenerTopClientes(parametros);
  }
}
