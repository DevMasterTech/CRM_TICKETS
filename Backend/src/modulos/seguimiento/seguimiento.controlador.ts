import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Publico } from '../autenticacion/decoradores/publico.decorador';
import { TicketPublico } from './dominio/vista-publica';
import { SeguimientoServicio } from './seguimiento.servicio';

/**
 * Consulta publica del estado de un ticket.
 *
 * Es el unico controlador sin autenticacion junto al de acceso y al de salud.
 * Las tres medidas que lo sostienen:
 *
 *  1. El codigo es aleatorio, no el folio. Un folio secuencial permitiria
 *     recorrer los tickets del 1 al 10.000.
 *  2. Limite estricto de peticiones: 20 por minuto por IP. Con 31^8 combinaciones
 *     posibles, probar codigos al azar a ese ritmo no es viable.
 *  3. La respuesta se arma con una lista blanca de campos (ver TicketPublico):
 *     las notas internas, la ficha del cliente y los identificadores internos no
 *     salen.
 *
 * No existe endpoint de listado ni busqueda por folio: cualquiera de los dos
 * anularia la primera medida.
 */
@ApiTags('Seguimiento publico')
@Publico()
@Controller('seguimiento')
export class SeguimientoControlador {
  constructor(private readonly servicio: SeguimientoServicio) {}

  @Get(':codigo')
  // Mas holgado que el inicio de sesion (5/min) porque aqui no hay contrasena
  // que proteger, pero suficientemente bajo para que la fuerza bruta no avance.
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiParam({
    name: 'codigo',
    example: 'A7K2-M9XQ',
    description:
      'Codigo de seguimiento del ticket. Se admite con o sin guion y en cualquier caja.',
  })
  @ApiOperation({
    summary: 'Consulta el estado de un ticket sin iniciar sesion.',
    description:
      'Devuelve el avance del ticket y los comentarios visibles para el cliente. ' +
      'Las notas internas del equipo no se incluyen.',
  })
  @ApiResponse({ status: 200, description: 'Estado del ticket.' })
  @ApiResponse({
    status: 404,
    description: 'No existe un ticket con ese codigo, o el codigo esta mal escrito.',
  })
  @ApiResponse({ status: 429, description: 'Demasiadas consultas. Espera un minuto.' })
  consultar(@Param('codigo') codigo: string): Promise<TicketPublico> {
    return this.servicio.consultar(codigo);
  }
}
