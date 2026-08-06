import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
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

export class CrearClienteDto {
  @ApiProperty({ example: 'Distribuidora del Norte S.A.', maxLength: 200 })
  @IsString()
  @MinLength(2, { message: 'La razón social debe tener al menos 2 caracteres.' })
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  razonSocial: string;

  @ApiProperty({
    example: '1792146739001',
    description: 'Cédula (10 dígitos) o RUC (13 dígitos) de Ecuador.',
  })
  @IsNotEmpty({ message: 'La identificación es obligatoria.' })
  @IsString()
  @Matches(/^\d{10}$|^\d{13}$/, {
    message: 'La identificación debe ser una cédula (10 dígitos) o un RUC (13 dígitos).',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  identificacion: string;

  @ApiProperty({ example: 'contacto@distribuidora.com' })
  @IsNotEmpty({ message: 'El correo es obligatorio.' })
  @IsEmail({}, { message: 'El correo no tiene un formato válido.' })
  @MaxLength(180)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  correo: string;

  @ApiProperty({ example: '0991234567', description: 'Solo números, sin espacios ni signos.' })
  @IsNotEmpty({ message: 'El teléfono es obligatorio.' })
  @IsString()
  @MinLength(7, { message: 'El teléfono debe tener al menos 7 dígitos.' })
  @MaxLength(15, { message: 'El teléfono admite máximo 15 dígitos.' })
  @Matches(/^\d+$/, { message: 'El teléfono solo admite números.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  telefono: string;

  @ApiProperty({ maxLength: 300 })
  @IsNotEmpty({ message: 'La dirección es obligatoria.' })
  @IsString()
  @MaxLength(300)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  direccion: string;

  @ApiProperty({
    description: 'Ciudad del cliente, tomada del catálogo (GET /catálogos/ciudades).',
  })
  @IsNotEmpty({ message: 'La ciudad es obligatoria.' })
  @IsUUID('4', { message: 'La ciudad debe ser un UUID válido del catálogo.' })
  ciudadId: string;

  @ApiProperty({
    description:
      'Sucursal que atiende al cliente (GET /catálogos/sucursales). Se elige aparte ' +
      'de la ciudad: Quito tiene tres sucursales y un cliente puede ser atendido ' +
      'desde otra ciudad.',
  })
  @IsNotEmpty({ message: 'La sucursal es obligatoria.' })
  @IsUUID('4', { message: 'La sucursal debe ser un UUID válido del catálogo.' })
  sucursalId: string;

  @ApiPropertyOptional({ description: 'Observaciones internas sobre la cuenta.' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  @Transform(aTextoONulo)
  notas?: string | null;

  @ApiPropertyOptional({ description: 'Usuario responsable de la cuenta.' })
  @IsOptional()
  @IsUUID('4', { message: 'El ejecutivo de cuenta debe ser un UUID válido.' })
  ejecutivoCuentaId?: string | null;
}
