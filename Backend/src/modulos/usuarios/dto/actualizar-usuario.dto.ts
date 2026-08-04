import { ApiPropertyOptional } from '@nestjs/swagger';
import { OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CrearUsuarioDto } from './crear-usuario.dto';

/**
 * Actualizacion parcial de un usuario.
 *
 * Se omite `clave` a proposito: cambiar la contrasena es un caso de uso
 * aparte (con verificacion de la clave actual), no un campo mas del PATCH.
 * Reutilizar el DTO de creacion evita que las reglas de validacion se
 * desincronicen entre crear y editar.
 */
export class ActualizarUsuarioDto extends PartialType(
  OmitType(CrearUsuarioDto, ['clave'] as const),
) {
  @ApiPropertyOptional({ description: 'Habilita o deshabilita el acceso.' })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
