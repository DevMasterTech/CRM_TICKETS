import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Rol } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { Roles } from '../autenticacion/decoradores/roles.decorador';
import {
  AUDITORIA_REPOSITORIO,
  AuditoriaRepositorio,
  RegistroConUsuario,
} from './dominio/auditoria.repositorio';
import { FiltrarAuditoriaDto } from './dto/filtrar-auditoria.dto';

/**
 * Consulta de la bitacora de auditoria.
 *
 * Reservada al superadministrador. La auditoria registra tambien las acciones de
 * los administradores, asi que darles acceso a modificarla o siquiera a
 * revisarla en detalle debilitaria su proposito: quien es auditado no gobierna
 * la auditoria.
 *
 * Solo hay lectura. La bitacora no expone endpoints de escritura ni de borrado:
 * las filas las inserta el interceptor y nadie las modifica despues.
 */
@ApiTags('Auditoria')
@ApiBearerAuth()
@Roles(Rol.SUPERADMIN)
@Controller('auditoria')
export class AuditoriaControlador {
  constructor(
    @Inject(AUDITORIA_REPOSITORIO)
    private readonly repositorio: AuditoriaRepositorio,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Bitacora de operaciones que modificaron datos, de la mas reciente atras.',
  })
  listar(
    @Query() filtros: FiltrarAuditoriaDto,
  ): Promise<ResultadoPaginado<RegistroConUsuario>> {
    return this.repositorio.listar(filtros);
  }

  @Get('resumen')
  @ApiOperation({
    summary: 'Actividad agregada por entidad y por usuario en los últimos 30 días.',
  })
  resumen(@Query() filtros: FiltrarAuditoriaDto) {
    const hasta = filtros.hasta ?? new Date();
    const desde = filtros.desde ?? new Date(hasta.getTime() - 30 * 86_400_000);

    return this.repositorio.resumen(desde, hasta);
  }
}
