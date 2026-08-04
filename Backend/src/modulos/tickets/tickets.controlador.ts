import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ComentarioTicket, HistorialTicket, Ticket } from '@prisma/client';
import { ResultadoPaginado } from '../../comun/dto/resultado-paginado';
import { UsuarioActual } from '../autenticacion/decoradores/usuario-actual.decorador';
import { UsuarioAutenticado } from '../autenticacion/dominio/carga-jwt';
import { TicketConRelaciones } from './dominio/ticket.repositorio';
import { ActualizarTicketDto } from './dto/actualizar-ticket.dto';
import { AsignarTicketDto } from './dto/asignar-ticket.dto';
import { CambiarEstadoDto } from './dto/cambiar-estado.dto';
import { CrearComentarioDto } from './dto/crear-comentario.dto';
import { CrearTicketDto } from './dto/crear-ticket.dto';
import { FiltrarTicketsDto } from './dto/filtrar-tickets.dto';
import { TicketDetallado, TicketsServicio } from './tickets.servicio';

/**
 * Controlador de tickets.
 *
 * No lleva decoradores @Roles: los tres roles operan tickets. Quien puede
 * tocar cada registro concreto lo decide PoliticaAccesoTicket dentro del
 * servicio, que es donde se conocen los datos del ticket.
 */
@ApiTags('Tickets')
@ApiBearerAuth()
@Controller('tickets')
export class TicketsControlador {
  constructor(private readonly servicio: TicketsServicio) {}

  @Post()
  @ApiOperation({
    summary: 'Registra un ticket y calcula sus plazos de SLA segun la prioridad.',
  })
  @ApiResponse({ status: 201, description: 'Ticket creado con folio asignado.' })
  @ApiResponse({ status: 404, description: 'El cliente o el contacto no existen.' })
  crear(
    @Body() datos: CrearTicketDto,
    @UsuarioActual() autor: UsuarioAutenticado,
  ): Promise<Ticket> {
    return this.servicio.crear(datos, autor);
  }

  @Get()
  @ApiOperation({
    summary:
      'Lista tickets. Un agente solo ve los propios; supervisor y administrador ven todo.',
  })
  listar(
    @Query() filtros: FiltrarTicketsDto,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<ResultadoPaginado<TicketConRelaciones>> {
    return this.servicio.listar(filtros, solicitante);
  }

  // Declarada antes de :id para que la ruta no se confunda con un UUID.
  @Get('folio/:folio')
  @ApiOperation({ summary: 'Busca un ticket por su folio visible (numero).' })
  obtenerPorFolio(
    @Param('folio', ParseIntPipe) folio: number,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<TicketDetallado> {
    return this.servicio.obtenerPorFolio(folio, solicitante);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Ficha del ticket, con las transiciones disponibles y el indicador de SLA en riesgo.',
  })
  @ApiResponse({ status: 403, description: 'El ticket no esta a tu cargo.' })
  obtener(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<TicketDetallado> {
    return this.servicio.obtenerPorId(id, solicitante);
  }

  @Patch(':id')
  @ApiOperation({
    summary:
      'Actualiza asunto, descripcion, categoria, contacto o prioridad (recalcula el SLA).',
  })
  @ApiResponse({ status: 409, description: 'El ticket esta en un estado no editable.' })
  actualizar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: ActualizarTicketDto,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<Ticket> {
    return this.servicio.actualizar(id, datos, solicitante);
  }

  @Patch(':id/estado')
  @ApiOperation({
    summary: 'Cambia el estado del ticket validando la transicion permitida.',
  })
  @ApiResponse({ status: 409, description: 'La transicion de estado no es valida.' })
  cambiarEstado(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: CambiarEstadoDto,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<Ticket> {
    return this.servicio.cambiarEstado(id, datos, solicitante);
  }

  @Patch(':id/asignar')
  @ApiOperation({
    summary:
      'Asigna el ticket a un agente. Un agente solo puede tomarlo para si mismo.',
  })
  @ApiResponse({ status: 403, description: 'No puedes asignar tickets a otras personas.' })
  asignar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: AsignarTicketDto,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<Ticket> {
    return this.servicio.asignar(id, datos, solicitante);
  }

  @Post(':id/comentarios')
  @ApiOperation({
    summary:
      'Agrega un comentario. El primero visible para el cliente sella la primera respuesta.',
  })
  comentar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() datos: CrearComentarioDto,
    @UsuarioActual() autor: UsuarioAutenticado,
  ): Promise<ComentarioTicket> {
    return this.servicio.comentar(id, datos, autor);
  }

  @Get(':id/comentarios')
  @ApiOperation({ summary: 'Lista los comentarios del ticket en orden cronologico.' })
  listarComentarios(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<ComentarioTicket[]> {
    return this.servicio.listarComentarios(id, solicitante);
  }

  @Get(':id/historial')
  @ApiOperation({
    summary: 'Bitacora de auditoria del ticket, de lo mas reciente a lo mas antiguo.',
  })
  listarHistorial(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() solicitante: UsuarioAutenticado,
  ): Promise<HistorialTicket[]> {
    return this.servicio.listarHistorial(id, solicitante);
  }
}
