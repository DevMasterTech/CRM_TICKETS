import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { ServicioHash } from '../dominio/servicio-hash';

/**
 * Implementacion de ServicioHash con bcrypt (adaptador).
 *
 * Se elige bcrypt por su factor de costo configurable: subir las rondas
 * encarece un ataque de fuerza bruta sin cambiar codigo.
 */
@Injectable()
export class BcryptHashServicio implements ServicioHash {
  private readonly rondas: number;

  constructor(configuracion: ConfigService) {
    this.rondas = configuracion.get<number>('autenticacion.bcryptRondas', 12);
  }

  async cifrar(textoPlano: string): Promise<string> {
    return bcrypt.hash(textoPlano, this.rondas);
  }

  async verificar(textoPlano: string, hash: string): Promise<boolean> {
    // bcrypt.compare es de tiempo constante: no filtra informacion por
    // diferencias de duracion entre un fallo temprano y uno tardio.
    return bcrypt.compare(textoPlano, hash);
  }
}
