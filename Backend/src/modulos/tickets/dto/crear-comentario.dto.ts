import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CrearComentarioDto {
  @ApiProperty({ description: 'Contenido del comentario.' })
  @IsString()
  @MinLength(1, { message: 'El comentario no puede estar vacio.' })
  @MaxLength(10_000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  cuerpo: string;

  @ApiPropertyOptional({
    default: false,
    description:
      'Nota interna: visible solo para el equipo. No cuenta como primera respuesta al cliente.',
  })
  @IsOptional()
  @IsBoolean()
  esInterno?: boolean;
}
