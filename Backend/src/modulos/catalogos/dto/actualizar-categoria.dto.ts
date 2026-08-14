import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CrearCategoriaDto } from './crear-categoria.dto';

/**
 * Cambios sobre una categoria existente.
 *
 * Hereda de CrearCategoriaDto con todo opcional para no repetir las reglas de
 * validacion del nombre y la descripcion en dos sitios. Solo agrega `activa`,
 * que no se elige al crear (una categoria nueva nace activa).
 */
export class ActualizarCategoriaDto extends PartialType(CrearCategoriaDto) {
  @ApiPropertyOptional({
    description:
      'Con false la categoría deja de admitir tickets nuevos, pero los tickets ' +
      'que ya la usan la conservan. No se borra: el histórico la referencia.',
  })
  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}
