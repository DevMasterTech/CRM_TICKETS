import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class IniciarSesionDto {
  @ApiProperty({
    example: 'ADM102',
    description:
      'Nombre de usuario o correo electrónico. Se acepta cualquiera de los dos, ' +
      'sin distinguir mayusculas.',
  })
  @IsString({ message: 'Indica tu usuario o correo.' })
  @MinLength(3, { message: 'El usuario o correo es demasiado corto.' })
  @MaxLength(180)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  identificador: string;

  @ApiProperty({ example: '••••••••' })
  @IsString()
  // Aqui no se valida la fuerza de la contrasena, solo que venga algo: la
  // politica se aplica al crearla o cambiarla, no al usarla. Validarla al
  // entrar impediria el acceso a cuentas creadas con una politica anterior.
  @MinLength(1, { message: 'La contraseña es obligatoria.' })
  @MaxLength(72)
  clave: string;
}
