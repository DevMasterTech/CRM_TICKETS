import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';

export class FiltrarAuditoriaDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'Filtra por autor de la operación.' })
  @IsOptional()
  @IsUUID('4')
  usuarioId?: string;

  @ApiPropertyOptional({
    description: 'Entidad afectada: tickets, clientes, usuarios, contactos...',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  entidad?: string;

  @ApiPropertyOptional({ description: 'Identificador del registro afectado.' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  entidadId?: string;

  @ApiPropertyOptional({ enum: ['POST', 'PATCH', 'PUT', 'DELETE'] })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(['POST', 'PATCH', 'PUT', 'DELETE'], {
    message: 'El metodo debe ser POST, PATCH, PUT o DELETE.',
  })
  metodo?: string;

  @ApiPropertyOptional({ description: 'Solo operaciones rechazadas (código >= 400).' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  soloFallidas?: boolean;

  @ApiPropertyOptional({ description: 'Fecha inicial (ISO 8601).' })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha "desde" no es válida.' })
  desde?: Date;

  @ApiPropertyOptional({ description: 'Fecha final (ISO 8601).' })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha "hasta" no es válida.' })
  hasta?: Date;
}
