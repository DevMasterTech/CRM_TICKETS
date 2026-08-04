import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';

export class FiltrarClientesDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'Busca por razon social, identificacion o correo.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  busqueda?: string;

  @ApiPropertyOptional({ description: 'Filtra por ciudad del catalogo.' })
  @IsOptional()
  @IsUUID('4')
  ciudadId?: string;

  @ApiPropertyOptional({ description: 'Filtra por la sucursal que lo atiende.' })
  @IsOptional()
  @IsUUID('4')
  sucursalId?: string;

  @ApiPropertyOptional({ description: 'Filtra por ejecutivo de cuenta.' })
  @IsOptional()
  @IsUUID('4')
  ejecutivoCuentaId?: string;

  @ApiPropertyOptional({ description: 'Por defecto solo devuelve activos.' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return undefined;
  })
  activo?: boolean;
}
