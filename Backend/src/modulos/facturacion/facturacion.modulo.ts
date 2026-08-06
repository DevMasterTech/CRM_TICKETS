import { Module } from '@nestjs/common';
import { ERP_PUERTO } from './dominio/erp.puerto';
import { FacturacionControlador } from './facturacion.controlador';
import { FacturacionServicio } from './facturacion.servicio';
import { InsoftAdaptador } from './infraestructura/insoft.adaptador';

/**
 * Integracion de solo lectura con el ERP.
 *
 * El servicio depende del puerto y no del adaptador de Insoft: cambiar de ERP,
 * o pasar a un endpoint de facturas de verdad cuando Insoft lo entregue, es
 * reescribir el adaptador y cambiar esta linea.
 */
@Module({
  controllers: [FacturacionControlador],
  providers: [
    FacturacionServicio,
    { provide: ERP_PUERTO, useClass: InsoftAdaptador },
  ],
  // Tickets lo usa para validar la factura al vincularle items.
  exports: [FacturacionServicio],
})
export class FacturacionModulo {}
