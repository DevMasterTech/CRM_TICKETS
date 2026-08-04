import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CrearCiudadDto {
  @ApiProperty({ example: 'Guayaquil', maxLength: 100 })
  @IsString()
  @MinLength(2, { message: 'El nombre de la ciudad debe tener al menos 2 caracteres.' })
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nombre: string;
}
