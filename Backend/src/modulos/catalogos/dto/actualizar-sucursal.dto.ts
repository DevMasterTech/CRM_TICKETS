import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CrearSucursalDto } from './crear-sucursal.dto';

/**
 * Actualizacion parcial de una sucursal.
 *
 * PartialType reutiliza las validaciones del alta: si manana cambia el formato
 * del telefono, se corrige en un solo sitio.
 */
export class ActualizarSucursalDto extends PartialType(CrearSucursalDto) {
  @ApiPropertyOptional({
    description:
      'Reactiva una sucursal cerrada. Para cerrarla se usa DELETE, que valida ' +
      'que no tenga clientes asignados.',
  })
  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}
