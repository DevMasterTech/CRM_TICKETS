import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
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
  @MinLength(2, { message: 'La razon social debe tener al menos 2 caracteres.' })
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  razonSocial: string;

  @ApiPropertyOptional({
    example: 'RTE900101ABC',
    description: 'Identificador fiscal (RFC, NIT, CUIT). Debe ser unico.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^[A-Za-z0-9.-]+$/, {
    message: 'La identificacion solo admite letras, numeros, puntos y guiones.',
  })
  @Transform(({ value }) => {
    const limpio = aTextoONulo({ value });
    return typeof limpio === 'string' ? limpio.toUpperCase() : limpio;
  })
  identificacion?: string | null;

  @ApiPropertyOptional({ example: 'contacto@distribuidora.com' })
  @IsOptional()
  @IsEmail({}, { message: 'El correo no tiene un formato valido.' })
  @MaxLength(180)
  @Transform(({ value }) => {
    const limpio = aTextoONulo({ value });
    return typeof limpio === 'string' ? limpio.toLowerCase() : limpio;
  })
  correo?: string | null;

  @ApiPropertyOptional({ example: '+52 55 1234 5678' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^[+()\d\s-]+$/, {
    message: 'El telefono solo admite numeros, espacios y los signos + ( ) -',
  })
  @Transform(aTextoONulo)
  telefono?: string | null;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Transform(aTextoONulo)
  direccion?: string | null;

  @ApiPropertyOptional({
    description: 'Ciudad del cliente, tomada del catalogo (GET /catalogos/ciudades).',
  })
  @IsOptional()
  @IsUUID('4', { message: 'La ciudad debe ser un UUID valido del catalogo.' })
  ciudadId?: string | null;

  @ApiPropertyOptional({
    description:
      'Sucursal que atiende al cliente (GET /catalogos/sucursales). Se elige aparte ' +
      'de la ciudad: Quito tiene tres sucursales y un cliente puede ser atendido ' +
      'desde otra ciudad.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'La sucursal debe ser un UUID valido del catalogo.' })
  sucursalId?: string | null;

  @ApiPropertyOptional({ description: 'Observaciones internas sobre la cuenta.' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  @Transform(aTextoONulo)
  notas?: string | null;

  @ApiPropertyOptional({ description: 'Usuario responsable de la cuenta.' })
  @IsOptional()
  @IsUUID('4', { message: 'El ejecutivo de cuenta debe ser un UUID valido.' })
  ejecutivoCuentaId?: string | null;
}
