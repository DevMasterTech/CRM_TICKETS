import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PrismaServicio } from '../../comun/prisma/prisma.servicio';
import { Publico } from '../autenticacion/decoradores/publico.decorador';

interface EstadoSalud {
  estado: 'operativo' | 'degradado';
  baseDatos: 'conectada' | 'sin conexion';
  marcaTiempo: string;
}

/**
 * Comprobacion de salud del servicio.
 *
 * La consulta el healthcheck de Docker para decidir si el contenedor esta listo
 * para recibir trafico. Verifica la base de datos y no solo que el proceso
 * responda: una API que arranca pero no alcanza PostgreSQL no sirve de nada.
 */
@ApiTags('Salud')
@Controller('salud')
export class SaludControlador {
  constructor(private readonly prisma: PrismaServicio) {}

  @Publico()
  // Limite alto: lo consulta el orquestador con frecuencia y no debe verse
  // frenado por el limitador general.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get()
  @ApiOperation({ summary: 'Estado del servicio y de su conexion a la base.' })
  async comprobar(): Promise<EstadoSalud> {
    let baseDatos: EstadoSalud['baseDatos'] = 'sin conexion';

    try {
      // Consulta minima: confirma que la conexion vive sin costo apreciable.
      await this.prisma.$queryRaw`SELECT 1`;
      baseDatos = 'conectada';
    } catch {
      // Se informa el estado degradado en lugar de propagar el error: el
      // healthcheck necesita una respuesta, no una excepcion.
    }

    return {
      estado: baseDatos === 'conectada' ? 'operativo' : 'degradado',
      baseDatos,
      marcaTiempo: new Date().toISOString(),
    };
  }
}
