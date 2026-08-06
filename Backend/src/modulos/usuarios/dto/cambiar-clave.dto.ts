import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Cambio de contrasena por parte del propio usuario. */
export class CambiarClaveDto {
  @ApiProperty({ description: 'Contraseña actual, para confirmar identidad.' })
  @IsString()
  @MinLength(1, { message: 'Debes indicar tu contraseña actual.' })
  claveActual: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10, { message: 'La nueva contraseña debe tener al menos 10 caracteres.' })
  @MaxLength(72)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'La nueva contraseña debe incluir al menos una minúscula, una mayúscula y un digito.',
  })
  claveNueva: string;
}
