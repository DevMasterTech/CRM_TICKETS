import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CanalOrigen, PrioridadTicket } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CrearTicketDto {
  @ApiProperty({ example: 'La impresora de facturacion no responde', maxLength: 200 })
  @IsString()
  @MinLength(5, { message: 'El asunto debe tener al menos 5 caracteres.' })
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  asunto: string;

  @ApiProperty({ description: 'Detalle del problema o solicitud.' })
  @IsString()
  @MinLength(10, { message: 'La descripcion debe tener al menos 10 caracteres.' })
  @MaxLength(10_000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  descripcion: string;

  @ApiProperty({ description: 'Cliente que reporta.' })
  @IsUUID('4', { message: 'El cliente debe ser un UUID valido.' })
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
      'Categoria tomada del catalogo (GET /catalogos/categorias), no texto libre.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'La categoria debe ser un UUID valido del catalogo.' })
  categoriaId?: string | null;

  @ApiPropertyOptional({
    description: 'Agente responsable. Si se omite, el ticket queda sin asignar.',
  })
  @IsOptional()
  @IsUUID('4')
  agenteAsignadoId?: string | null;
}
