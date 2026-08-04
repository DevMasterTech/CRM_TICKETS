import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const aTextoONulo = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const limpio = value.trim();
  return limpio === '' ? null : limpio;
};

export class CrearContactoDto {
  @ApiProperty({ example: 'Juan Perez', maxLength: 150 })
  @IsString()
  @MinLength(3, { message: 'El nombre debe tener al menos 3 caracteres.' })
  @MaxLength(150)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nombreCompleto: string;

  @ApiProperty({ description: 'Cliente (empresa) al que pertenece el contacto.' })
  @IsUUID('4', { message: 'El cliente debe ser un UUID valido.' })
  clienteId: string;

  @ApiPropertyOptional({ example: 'Gerente de Compras' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(aTextoONulo)
  cargo?: string | null;

  @ApiPropertyOptional({ example: 'juan.perez@distribuidora.com' })
  @IsOptional()
  @IsEmail({}, { message: 'El correo no tiene un formato valido.' })
  @MaxLength(180)
  @Transform(({ value }) => {
    const limpio = aTextoONulo({ value });
    return typeof limpio === 'string' ? limpio.toLowerCase() : limpio;
  })
  correo?: string | null;

  @ApiPropertyOptional({ example: '+52 81 9876 5432' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^[+()\d\s-]+$/, {
    message: 'El telefono solo admite numeros, espacios y los signos + ( ) -',
  })
  @Transform(aTextoONulo)
  telefono?: string | null;

  @ApiPropertyOptional({
    default: false,
    description: 'Marca este contacto como principal y desmarca el anterior.',
  })
  @IsOptional()
  @IsBoolean()
  esPrincipal?: boolean;
}
