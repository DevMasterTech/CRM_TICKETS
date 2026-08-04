import { ApiProperty } from '@nestjs/swagger';
import { Rol } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * Datos de entrada para registrar un usuario.
 *
 * La validacion vive en el DTO y no en el controlador ni en el servicio: el
 * ValidationPipe global rechaza la peticion antes de llegar al negocio.
 */
export class CrearUsuarioDto {
  @ApiProperty({ example: 'Maria Lopez', maxLength: 150 })
  @IsString()
  @MinLength(3, { message: 'El nombre debe tener al menos 3 caracteres.' })
  @MaxLength(150, { message: 'El nombre no puede exceder 150 caracteres.' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nombreCompleto: string;

  @ApiProperty({
    example: 'MLOPEZ01',
    description:
      'Nombre de acceso corto. Sirve para entrar, igual que el correo. ' +
      'No admite espacios ni el signo @, para no confundirse con un correo.',
    maxLength: 60,
  })
  @IsString()
  @MinLength(3, { message: 'El usuario debe tener al menos 3 caracteres.' })
  @MaxLength(60, { message: 'El usuario no puede exceder 60 caracteres.' })
  @Matches(/^[A-Za-z0-9._-]+$/, {
    message: 'El usuario solo admite letras, numeros, puntos, guiones y guion bajo.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nombreUsuario: string;

  @ApiProperty({ example: 'maria.lopez@empresa.com' })
  @IsEmail({}, { message: 'El correo no tiene un formato valido.' })
  @MaxLength(180)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  correo: string;

  @ApiProperty({
    example: 'Clave.Segura2026',
    minLength: 10,
    description:
      'Minimo 10 caracteres, con al menos una minuscula, una mayuscula y un digito.',
  })
  @IsString()
  @MinLength(10, { message: 'La contrasena debe tener al menos 10 caracteres.' })
  // bcrypt trunca en 72 bytes: aceptar mas daria una falsa sensacion de fuerza.
  @MaxLength(72, { message: 'La contrasena no puede exceder 72 caracteres.' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'La contrasena debe incluir al menos una minuscula, una mayuscula y un digito.',
  })
  clave: string;

  @ApiProperty({ enum: Rol, example: Rol.AGENTE })
  @IsEnum(Rol, { message: 'El rol debe ser ADMINISTRADOR, SUPERVISOR o AGENTE.' })
  rol: Rol;
}
