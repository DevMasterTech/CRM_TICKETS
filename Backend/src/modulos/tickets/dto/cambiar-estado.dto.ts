import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EstadoTicket } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CambiarEstadoDto {
  @ApiProperty({
    enum: EstadoTicket,
    description:
      'Estado destino. La transición se válida contra la maquina de estados.',
  })
  @IsEnum(EstadoTicket, { message: 'El estado indicado no es válido.' })
  estado: EstadoTicket;

  @ApiPropertyOptional({
    description: 'Motivo del cambio. Queda registrado en el historial.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  motivo?: string;

  @ApiPropertyOptional({
    default: false,
    description:
      'Salta la validación de transiciones y las reglas del ciclo de vida. ' +
      'Exclusivo de SUPERADMIN; queda marcado como forzado en el historial.',
  })
  @IsOptional()
  @IsBoolean()
  forzar?: boolean;
}
