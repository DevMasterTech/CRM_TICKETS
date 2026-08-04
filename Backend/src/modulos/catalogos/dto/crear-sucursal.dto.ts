import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Convierte cadenas vacias en null para no guardar "" en columnas opcionales. */
const aTextoONulo = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const limpio = value.trim();
  return limpio === '' ? null : limpio;
};

export class CrearSucursalDto {
  @ApiProperty({
    example: 'QUITO MATRIZ',
    description:
      'Nombre de la sucursal. Debe ser unico en todo el pais: una ciudad puede ' +
      'tener varias (Quito tiene Matriz, Carapungo y Quito Sur).',
    maxLength: 120,
  })
  @IsString()
  @MinLength(2, { message: 'El nombre de la sucursal debe tener al menos 2 caracteres.' })
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nombre: string;

  @ApiProperty({ description: 'Ciudad en la que esta la sucursal.' })
  @IsUUID('4', { message: 'La ciudad debe ser un UUID valido del catalogo.' })
  ciudadId: string;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Transform(aTextoONulo)
  direccion?: string | null;

  @ApiPropertyOptional({ example: '04 123 4567' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^[+()\d\s-]+$/, {
    message: 'El telefono solo admite numeros, espacios y los signos + ( ) -',
  })
  @Transform(aTextoONulo)
  telefono?: string | null;
}
