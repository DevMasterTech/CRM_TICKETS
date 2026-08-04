import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional } from 'class-validator';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';

export class FiltrarNotificacionesDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'true devuelve solo las no leidas.' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  soloNoLeidas?: boolean;
}
