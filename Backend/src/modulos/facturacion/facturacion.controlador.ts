import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SucursalErp } from './dominio/erp.puerto';
import { FacturaDetalle, FacturaResumen } from './dominio/factura';
import { FacturacionServicio } from './facturacion.servicio';
import { FiltrarFacturasDto, RangoFacturaDto } from './dto/filtrar-facturas.dto';

/**
 * Consulta de facturas del ERP.
 *
 * Solo lectura: el CRM no emite ni modifica facturas, las consulta para saber
 * que se le vendio al cliente que reporta un problema.
 *
 * Sin restriccion de rol, como el resto de la consulta operativa: quien atiende
 * el ticket necesita ver la factura para identificar el equipo. La credencial
 * del ERP vive solo en el backend y nunca llega al navegador.
 */
@ApiTags('Facturas')
@ApiBearerAuth()
@Controller('facturas')
export class FacturacionControlador {
  constructor(private readonly servicio: FacturacionServicio) {}

  @Get('sucursales')
  @ApiOperation({
    summary: 'Establecimientos activos del ERP, para el filtro del listado.',
  })
  listarSucursales(): Promise<SucursalErp[]> {
    return this.servicio.listarSucursales();
  }

  @Get()
  @ApiOperation({
    summary: 'Facturas de un rango de fechas, con sus totales.',
    description:
      'El rango es obligatorio: el ERP solo admite filtrar por fechas. El resto de ' +
      'filtros (sucursal, numero, cliente, estado) se aplican en el CRM.',
  })
  @ApiResponse({ status: 422, description: 'El ERP no respondio o no esta configurado.' })
  listar(@Query() filtros: FiltrarFacturasDto): Promise<FacturaResumen[]> {
    return this.servicio.listar(filtros);
  }

  @Get(':numero')
  @ApiOperation({
    summary: 'Una factura con el detalle de sus items.',
    description:
      'Hace falta el rango de fechas porque el ERP no permite pedir un documento por ' +
      'su numero. El numero se acepta con o sin ceros a la izquierda.',
  })
  @ApiResponse({ status: 404, description: 'No hay ninguna factura con ese numero en el rango.' })
  obtener(
    @Param('numero') numero: string,
    @Query() rango: RangoFacturaDto,
  ): Promise<FacturaDetalle> {
    return this.servicio.obtener(numero, rango.desde, rango.hasta);
  }
}
