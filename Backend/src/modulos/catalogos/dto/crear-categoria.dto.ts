import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CrearCategoriaDto {
  @ApiProperty({ example: 'Redes', maxLength: 100 })
  @IsString()
  @MinLength(2, { message: 'El nombre de la categoría debe tener al menos 2 caracteres.' })
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nombre: string;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const limpio = value.trim();
    return limpio === '' ? null : limpio;
  })
  descripcion?: string | null;

  @ApiPropertyOptional({
    default: false,
    description:
      'Si los tickets de esta categoría obligan a partir de una factura del ERP ' +
      'con al menos un ítem seleccionado. Actívalo en mantenimiento y garantía; ' +
      'déjalo apagado en consultas o capacitación, que no nacen de una venta.',
  })
  @IsOptional()
  @IsBoolean()
  exigeFactura?: boolean;
}
