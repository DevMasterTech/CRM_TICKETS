import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ERP_PUERTO, ErpPuerto } from './dominio/erp.puerto';
import { FacturacionControlador } from './facturacion.controlador';
import { FacturacionServicio } from './facturacion.servicio';
import { ErpSimuladoAdaptador } from './infraestructura/erp-simulado.adaptador';
import { InsoftAdaptador } from './infraestructura/insoft.adaptador';

/**
 * Integracion de solo lectura con el ERP.
 *
 * El servicio depende del puerto y no del adaptador: cambiar de ERP, o pasar a un
 * endpoint de facturas de verdad cuando Insoft lo entregue, es reescribir el
 * adaptador y cambiar la eleccion de aqui.
 *
 * Que adaptador se usa lo deciden ERP_URL y ERP_AUTORIZACION: con las dos
 * completas se consulta el ERP real, y si falta cualquiera se usa el simulado.
 * Esa es toda la ceremonia para pasar de uno a otro.
 *
 * Se eligio la propia configuracion como senal, en lugar de una variable aparte
 * tipo ERP_SIMULADO, porque asi no pueden contradecirse: con una segunda
 * variable seria posible dejar ERP_SIMULADO=true en produccion y mostrar
 * facturas inventadas mientras el ERP responde perfectamente.
 *
 * Se exigen AMBAS y no solo la URL porque es el caso real de hoy: la URL de
 * Insoft se conoce y la credencial todavia no. Con la URL puesta y sin
 * credencial, InsoftAdaptador falla en cada consulta; el simulado deja el flujo
 * en pie mientras llega.
 */
@Module({
  controllers: [FacturacionControlador],
  providers: [
    FacturacionServicio,
    InsoftAdaptador,
    ErpSimuladoAdaptador,
    {
      provide: ERP_PUERTO,
      inject: [ConfigService, InsoftAdaptador, ErpSimuladoAdaptador],
      useFactory: (
        configuracion: ConfigService,
        insoft: InsoftAdaptador,
        simulado: ErpSimuladoAdaptador,
      ): ErpPuerto => {
        const url = configuracion.get<string>('erp.url')?.trim();
        const autorizacion = configuracion.get<string>('erp.autorizacion')?.trim();

        if (url && autorizacion) return insoft;

        // Se avisa una sola vez y al arrancar: un sistema que muestra facturas
        // inventadas sin decirlo es peor que uno que no las muestra. Se nombra la
        // variable que falta para que el mensaje se pueda accionar.
        new Logger('Facturacion').warn(
          'ERP SIMULADO ACTIVO: las facturas que se muestren son inventadas. ' +
            `Falta ${!url ? 'ERP_URL' : 'ERP_AUTORIZACION'} para consultar el ERP real.`,
        );

        return simulado;
      },
    },
  ],
  // Tickets lo usa para validar la factura al vincularle items.
  exports: [FacturacionServicio],
})
export class FacturacionModulo {}
