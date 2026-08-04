import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { SesionesModulo } from '../sesiones/sesiones.modulo';
import { UsuariosModulo } from '../usuarios/usuarios.modulo';
import { AutenticacionControlador } from './autenticacion.controlador';
import { AutenticacionServicio } from './autenticacion.servicio';
import { JwtEstrategia } from './estrategias/jwt.estrategia';

@Module({
  imports: [
    PassportModule,
    // Aporta el repositorio y el servicio de hash ya enlazados a sus tokens.
    UsuariosModulo,
    // Las sesiones sostienen la revocacion de tokens.
    SesionesModulo,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configuracion: ConfigService) => ({
        secret: configuracion.getOrThrow<string>('autenticacion.jwtSecreto'),
        signOptions: {
          expiresIn: configuracion.get<string>('autenticacion.jwtExpiracion', '8h'),
        },
      }),
    }),
  ],
  controllers: [AutenticacionControlador],
  providers: [AutenticacionServicio, JwtEstrategia],
})
export class AutenticacionModulo {}
