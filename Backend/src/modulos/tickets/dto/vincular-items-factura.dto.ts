import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** Un item de la factura que presenta el problema. */
export class ItemFacturaDto {
  @ApiProperty({ example: 'THC-B120-P', description: 'Codigo del producto en el ERP.' })
  @IsString()
  @MaxLength(60)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  codigoProducto: string;

  @ApiProperty({
    example: 'CAMARA TUBO 1080P 20M LENTE 2.8MM HILOOK',
    description:
      'Descripcion al momento de la venta. Se guarda copiada, no referenciada: ' +
      'el catalogo del ERP cambia y el ticket debe conservar lo que se facturo.',
  })
  @IsString()
  @MaxLength(300)
  descripcionProducto: string;

  @ApiProperty({ example: 3, description: 'Cantidad facturada de esta linea.' })
  @IsNumber()
  @IsPositive({ message: 'La cantidad facturada debe ser mayor que cero.' })
  cantidad: number;

  @ApiProperty({ example: 10.44, description: 'Precio unitario al momento de la venta.' })
  @IsNumber()
  @Type(() => Number)
  precioUnitario: number;

  @ApiProperty({
    example: 1,
    description:
      'Unidades con problema. Puede ser menos que la cantidad facturada: de diez ' +
      'camaras pueden fallar dos.',
  })
  @IsNumber()
  @IsPositive({ message: 'La cantidad afectada debe ser mayor que cero.' })
  cantidadAfectada: number;

  @ApiPropertyOptional({
    example: 'No enciende el led infrarrojo.',
    description: 'Falla concreta de ESTE item.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const limpio = value.trim();
    return limpio === '' ? null : limpio;
  })
  detalleProblema?: string | null;
}

export class VincularItemsFacturaDto {
  @ApiProperty({ example: '004-200-19501' })
  @IsString()
  @MaxLength(40)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  numeroFactura: string;

  @ApiProperty({
    example: '2026-06-02',
    description:
      'Fecha de emision. Se guarda para poder volver a pedir la factura al ERP, ' +
      'que solo admite consultas por rango de fechas y nunca por numero.',
  })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha de la factura debe tener el formato AAAA-MM-DD.',
  })
  fechaFactura: string;

  @ApiProperty({ type: [ItemFacturaDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Selecciona al menos un item de la factura.' })
  // Un tope alto pero real: evita que una peticion malintencionada intente
  // insertar miles de filas de una vez.
  @ArrayMaxSize(200, { message: 'No se pueden vincular mas de 200 items a la vez.' })
  @ValidateNested({ each: true })
  @Type(() => ItemFacturaDto)
  items: ItemFacturaDto[];
}
