import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { configuracion } from './comun/configuracion/configuracion';
import { FiltroExcepcionesGlobal } from './comun/filtros/filtro-excepciones-global';
import { InterceptorRespuesta } from './comun/interceptores/interceptor-respuesta';
import { PrismaModulo } from './comun/prisma/prisma.modulo';
import { AutenticacionModulo } from './modulos/autenticacion/autenticacion.modulo';
import { JwtAuthGuardia } from './modulos/autenticacion/guardias/jwt-auth.guardia';
import { RolesGuardia } from './modulos/autenticacion/guardias/roles.guardia';
import { AuditoriaModulo } from './modulos/auditoria/auditoria.modulo';
import { InterceptorAuditoria } from './modulos/auditoria/interceptor-auditoria';
import { CatalogosModulo } from './modulos/catalogos/catalogos.modulo';
import { ClientesModulo } from './modulos/clientes/clientes.modulo';
import { ContactosModulo } from './modulos/contactos/contactos.modulo';
import { FacturacionModulo } from './modulos/facturacion/facturacion.modulo';
import { NotificacionesModulo } from './modulos/notificaciones/notificaciones.modulo';
import { ReportesModulo } from './modulos/reportes/reportes.modulo';
import { SaludModulo } from './modulos/salud/salud.modulo';
import { SeguimientoModulo } from './modulos/seguimiento/seguimiento.modulo';
import { SesionesModulo } from './modulos/sesiones/sesiones.modulo';
import { TicketsModulo } from './modulos/tickets/tickets.modulo';
import { UsuariosModulo } from './modulos/usuarios/usuarios.modulo';

/**
 * Modulo raiz: unico lugar donde se ensambla la aplicacion.
 *
 * Las politicas transversales (autenticacion, roles, limite de peticiones,
 * formato de respuesta y manejo de errores) se registran una sola vez aqui en
 * lugar de repetirse en cada controlador.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuracion],
      // El .env vive en la raiz del repositorio, compartido con docker-compose.
      envFilePath: ['../.env', '.env'],
      cache: true,
    }),

    // Limite general de peticiones. Los endpoints sensibles lo endurecen con
    // @Throttle (ver el de inicio de sesion).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),

    PrismaModulo,
    // Global: el interceptor de auditoria se registra aqui abajo y necesita
    // resolver el token del repositorio desde el modulo raiz.
    AuditoriaModulo,

    // Comprobacion de salud, consultada por el healthcheck del contenedor.
    SaludModulo,
    // Consulta publica de tickets: la unica ruta de negocio sin autenticacion.
    SeguimientoModulo,

    // Modulos de negocio.
    UsuariosModulo,
    SesionesModulo,
    AutenticacionModulo,
    CatalogosModulo,
    ClientesModulo,
    ContactosModulo,
    NotificacionesModulo,
    TicketsModulo,
    ReportesModulo,
    // Consulta de facturas del ERP, de solo lectura.
    FacturacionModulo,
  ],
  providers: [
    // El orden de declaracion es el orden de ejecucion de los guardias:
    // primero se limita el trafico, luego se autentica y al final se autoriza.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuardia },
    { provide: APP_GUARD, useClass: RolesGuardia },

    // La auditoria se registra antes que el interceptor de respuesta para que
    // vea el codigo de estado real y no el cuerpo ya envuelto.
    { provide: APP_INTERCEPTOR, useClass: InterceptorAuditoria },
    { provide: APP_INTERCEPTOR, useClass: InterceptorRespuesta },
    { provide: APP_FILTER, useClass: FiltroExcepcionesGlobal },
  ],
})
export class AppModulo {}
