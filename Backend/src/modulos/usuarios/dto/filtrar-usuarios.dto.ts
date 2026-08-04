import { ApiPropertyOptional } from '@nestjs/swagger';
import { Rol } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginacionDto } from '../../../comun/dto/paginacion.dto';

/** Filtros del listado de usuarios. Hereda paginacion y ordenamiento. */
export class FiltrarUsuariosDto extends PaginacionDto {
  @ApiPropertyOptional({ description: 'Busca por nombre o correo.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  busqueda?: string;

  @ApiPropertyOptional({ enum: Rol })
  @IsOptional()
  @IsEnum(Rol)
  rol?: Rol;

  @ApiPropertyOptional({ description: 'true | false' })
  @IsOptional()
  // Los parametros de query llegan como texto: se convierten a booleano real.
  @Transform(({ value }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return undefined;
  })
  activo?: boolean;
}
