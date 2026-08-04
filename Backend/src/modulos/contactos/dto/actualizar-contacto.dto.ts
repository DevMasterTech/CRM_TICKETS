import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CrearContactoDto } from './crear-contacto.dto';

/**
 * Se omite `clienteId`: mover un contacto de empresa invalidaria el historial
 * de los tickets que lo referencian. Si hace falta, se crea otro contacto.
 */
export class ActualizarContactoDto extends PartialType(
  OmitType(CrearContactoDto, ['clienteId'] as const),
) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
