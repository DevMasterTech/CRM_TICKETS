import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Cambio de contrasena por parte del propio usuario. */
export class CambiarClaveDto {
  @ApiProperty({ description: 'Contrasena actual, para confirmar identidad.' })
  @IsString()
  @MinLength(1, { message: 'Debes indicar tu contrasena actual.' })
  claveActual: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10, { message: 'La nueva contrasena debe tener al menos 10 caracteres.' })
  @MaxLength(72)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'La nueva contrasena debe incluir al menos una minuscula, una mayuscula y un digito.',
  })
  claveNueva: string;
}
