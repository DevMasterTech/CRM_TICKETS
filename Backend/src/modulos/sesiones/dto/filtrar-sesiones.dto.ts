import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';

export class FiltrarSesionesDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'Limita el listado a un usuario.' })
  @IsOptional()
  @IsUUID('4')
  usuarioId?: string;

  @ApiPropertyOptional({
    description: 'true devuelve solo las sesiones vigentes (ni revocadas ni vencidas).',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  soloActivas?: boolean;
}
