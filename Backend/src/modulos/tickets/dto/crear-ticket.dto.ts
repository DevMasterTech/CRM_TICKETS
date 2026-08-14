import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CanalOrigen, PrioridadTicket } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { VincularItemsFacturaDto } from './vincular-items-factura.dto';

export class CrearTicketDto {
  @ApiProperty({ example: 'La impresora de facturacion no responde', maxLength: 200 })
  @IsString()
  @MinLength(5, { message: 'El asunto debe tener al menos 5 caracteres.' })
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  asunto: string;

  @ApiProperty({ description: 'Detalle del problema o solicitud.' })
  @IsString()
  @MinLength(10, { message: 'La descripción debe tener al menos 10 caracteres.' })
  @MaxLength(10_000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  descripcion: string;

  @ApiProperty({ description: 'Cliente que reporta.' })
  @IsUUID('4', { message: 'El cliente debe ser un UUID válido.' })
  clienteId: string;

  @ApiPropertyOptional({ description: 'Persona de contacto dentro del cliente.' })
  @IsOptional()
  @IsUUID('4')
  contactoId?: string | null;

  @ApiPropertyOptional({
    enum: PrioridadTicket,
    default: PrioridadTicket.MEDIA,
    description: 'Determina los plazos de SLA aplicados al crear el ticket.',
  })
  @IsOptional()
  @IsEnum(PrioridadTicket)
  prioridad?: PrioridadTicket;

  @ApiPropertyOptional({ enum: CanalOrigen, default: CanalOrigen.PORTAL_WEB })
  @IsOptional()
  @IsEnum(CanalOrigen)
  canal?: CanalOrigen;

  @ApiPropertyOptional({
    description:
      'Categoría tomada del catálogo (GET /catálogos/categorias), no texto libre.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'La categoría debe ser un UUID válido del catálogo.' })
  categoriaId?: string | null;

  @ApiPropertyOptional({
    description: 'Agente responsable. Si se omite, el ticket queda sin asignar.',
  })
  @IsOptional()
  @IsUUID('4')
  agenteAsignadoId?: string | null;

  @ApiPropertyOptional({
    example: '2026-08-06T17:00:00.000Z',
    description:
      'Plazo de primera respuesta fijado a mano. Si se omite, se usa el de la ' +
      'politica de SLA vigente para la prioridad elegida.',
  })
  @IsOptional()
  @IsDateString(
    {},
    { message: 'El plazo de respuesta debe ser una fecha y hora validas.' },
  )
  vencimientoRespuesta?: string | null;

  @ApiPropertyOptional({
    example: '2026-08-12T17:00:00.000Z',
    description:
      'Plazo de resolucion fijado a mano. Si se omite, se usa el de la politica ' +
      'de SLA vigente para la prioridad elegida.',
  })
  @IsOptional()
  @IsDateString(
    {},
    { message: 'El plazo de resolucion debe ser una fecha y hora validas.' },
  )
  vencimientoResolucion?: string | null;

  @ApiPropertyOptional({
    type: VincularItemsFacturaDto,
    description:
      'Factura del ERP y los artículos sobre los que se trabaja. Viaja en la ' +
      'MISMA petición que el ticket, no en una segunda: si la categoría exige ' +
      'factura, el ticket y sus ítems se guardan juntos o no se guarda ninguno. ' +
      'Es obligatorio cuando la categoría elegida tiene `exigeFactura`.',
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => VincularItemsFacturaDto)
  factura?: VincularItemsFacturaDto;
}
