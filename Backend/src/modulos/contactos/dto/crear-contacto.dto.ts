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
  @IsUUID('4', { message: 'El cliente debe ser un UUID válido.' })
  clienteId: string;

  @ApiPropertyOptional({ example: 'Gerente de Compras' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(aTextoONulo)
  cargo?: string | null;

  @ApiPropertyOptional({ example: 'juan.perez@distribuidora.com' })
  @IsOptional()
  @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
  @MaxLength(180)
  @Transform(({ value }) => {
    const limpio = aTextoONulo({ value });
    return typeof limpio === 'string' ? limpio.toLowerCase() : limpio;
  })
  correo?: string | null;

  @ApiPropertyOptional({
    example: '0991234567',
    description:
      'Solo números. Suele arrancar con el teléfono del cliente y ajustarse a la ' +
      'extensión o celular de la persona.',
  })
  @IsOptional()
  @IsString()
  @MinLength(7, { message: 'El teléfono debe tener al menos 7 dígitos.' })
  @MaxLength(15, { message: 'El teléfono admite máximo 15 dígitos.' })
  @Matches(/^\d+$/, { message: 'El teléfono solo admite números.' })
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
