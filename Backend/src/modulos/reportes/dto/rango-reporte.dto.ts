import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

/** Rango y filtros comunes a todos los reportes. */
export class RangoReporteDto {
  @ApiPropertyOptional({
    description: 'Fecha inicial (ISO 8601). Por defecto, hace 30 dias.',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha "desde" no es valida.' })
  desde?: Date;

  @ApiPropertyOptional({ description: 'Fecha final (ISO 8601). Por defecto, ahora.' })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha "hasta" no es valida.' })
  hasta?: Date;

  @ApiPropertyOptional({
    description:
      'Limita las metricas a un agente. Un agente siempre ve unicamente las suyas.',
  })
  @IsOptional()
  @IsUUID('4')
  agenteId?: string;

  @ApiPropertyOptional({ default: 10, maximum: 50, description: 'Tope del top de clientes.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limite?: number;
}
