import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AsignarTicketDto {
  @ApiProperty({ description: 'Agente que quedara como responsable del ticket.' })
  @IsUUID('4', { message: 'El agente debe ser un UUID válido.' })
  agenteAsignadoId: string;
}
