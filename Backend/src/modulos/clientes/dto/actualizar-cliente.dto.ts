import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CrearClienteDto } from './crear-cliente.dto';

/**
 * Actualizacion parcial. PartialType reutiliza todas las validaciones del DTO
 * de creacion: si manana cambia el formato del telefono, se corrige una vez.
 */
export class ActualizarClienteDto extends PartialType(CrearClienteDto) {
  @ApiPropertyOptional({ description: 'Reactiva un cliente dado de baja.' })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
