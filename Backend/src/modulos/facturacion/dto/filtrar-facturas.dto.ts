import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** Formato de fecha que acepta el ERP. */
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class FiltrarFacturasDto {
  @ApiProperty({
    example: '2026-06-01',
    description:
      'Inicio del rango. Es obligatorio porque el ERP solo permite consultar por fechas.',
  })
  @Matches(FECHA, { message: 'La fecha desde debe tener el formato AAAA-MM-DD.' })
  desde: string;

  @ApiProperty({ example: '2026-06-05' })
  @Matches(FECHA, { message: 'La fecha hasta debe tener el formato AAAA-MM-DD.' })
  hasta: string;

  @ApiPropertyOptional({
    example: '001',
    description: 'Codigo de establecimiento del ERP (GET /facturas/sucursales).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  codigoSucursal?: string;

  @ApiPropertyOptional({
    example: '38323',
    description:
      'Numero de factura, completo o solo el secuencial. Se filtra en el CRM: el ERP ' +
      'no admite buscar por numero de documento.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  numero?: string;

  @ApiPropertyOptional({ example: '1726621830' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  identificacionCliente?: string;

  @ApiPropertyOptional({
    enum: ['PENDIENTE', 'SIN_SALDO', 'DESCONOCIDO'],
    description:
      'Estado inferido de la cartera, NO el estado real del ERP. Una factura anulada ' +
      'aparece como SIN_SALDO porque tampoco tiene saldo pendiente.',
  })
  @IsOptional()
  @IsIn(['PENDIENTE', 'SIN_SALDO', 'DESCONOCIDO'])
  estado?: 'PENDIENTE' | 'SIN_SALDO' | 'DESCONOCIDO';
}

/** Rango necesario para localizar una factura concreta. */
export class RangoFacturaDto {
  @ApiProperty({ example: '2026-06-01' })
  @Matches(FECHA, { message: 'La fecha desde debe tener el formato AAAA-MM-DD.' })
  desde: string;

  @ApiProperty({ example: '2026-06-05' })
  @Matches(FECHA, { message: 'La fecha hasta debe tener el formato AAAA-MM-DD.' })
  hasta: string;
}
