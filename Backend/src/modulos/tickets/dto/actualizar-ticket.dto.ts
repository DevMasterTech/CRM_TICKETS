import { OmitType, PartialType } from '@nestjs/swagger';
import { CrearTicketDto } from './crear-ticket.dto';

/**
 * Actualizacion de los datos descriptivos del ticket.
 *
 * Se omiten a proposito:
 *  - `clienteId`: mover un ticket de cliente falsearia el historial.
 *  - `canal`: es un dato de origen, no cambia con el tiempo.
 *
 * El estado y la asignacion tampoco estan aqui: tienen endpoints propios
 * porque disparan validaciones y auditoria especificas (SRP a nivel de caso
 * de uso, en lugar de un PATCH generico que haga de todo).
 */
export class ActualizarTicketDto extends PartialType(
  OmitType(CrearTicketDto, ['clienteId', 'canal', 'agenteAsignadoId'] as const),
) {}
