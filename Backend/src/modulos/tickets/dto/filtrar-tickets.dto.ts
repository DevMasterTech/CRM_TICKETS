import { ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoTicket, PrioridadTicket } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';

/** Convierte "A,B" o "A" en un arreglo, tal como llegan los query params. */
const aArreglo = ({ value }: { value: unknown }): unknown[] | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((elemento) => elemento.trim())
      .filter(Boolean);
  }
  return [value];
};

const aBooleano = ({ value }: { value: unknown }): boolean | undefined => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return undefined;
};

export class FiltrarTicketsDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'Busca por folio, asunto, descripción o cliente.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  busqueda?: string;

  @ApiPropertyOptional({
    enum: EstadoTicket,
    isArray: true,
    description: 'Uno o varios estados separados por coma. Ej: ABIERTO,EN_PROGRESO',
  })
  @IsOptional()
  @Transform(aArreglo)
  @IsArray()
  @IsEnum(EstadoTicket, { each: true, message: 'Alguno de los estados no es válido.' })
  estado?: EstadoTicket[];

  @ApiPropertyOptional({ enum: PrioridadTicket, isArray: true })
  @IsOptional()
  @Transform(aArreglo)
  @IsArray()
  @IsEnum(PrioridadTicket, {
    each: true,
    message: 'Alguna de las prioridades no es válida.',
  })
  prioridad?: PrioridadTicket[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  clienteId?: string;

  @ApiPropertyOptional({ description: 'Filtra por categoría del catálogo.' })
  @IsOptional()
  @IsUUID('4')
  categoriaId?: string;

  @ApiPropertyOptional({ description: 'Filtra por agente responsable.' })
  @IsOptional()
  @IsUUID('4')
  agenteAsignadoId?: string;

  @ApiPropertyOptional({
    description: 'Solo tickets sin agente. Tiene precedencia sobre agenteAsignadoId.',
  })
  @IsOptional()
  @Transform(aBooleano)
  sinAsignar?: boolean;

  @ApiPropertyOptional({
    description:
      'Solo tickets con SLA de resolución vencido. Se resuelve contra la vista derivada.',
  })
  @IsOptional()
  @Transform(aBooleano)
  slaIncumplido?: boolean;

  @ApiPropertyOptional({ description: 'Fecha inicial de creación (ISO 8601).' })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha "desde" no es válida.' })
  desde?: Date;

  @ApiPropertyOptional({ description: 'Fecha final de creación (ISO 8601).' })
  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha "hasta" no es válida.' })
  hasta?: Date;
}
