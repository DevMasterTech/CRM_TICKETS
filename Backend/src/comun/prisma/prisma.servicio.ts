import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Unico punto de contacto con PostgreSQL.
 *
 * Solo los repositorios lo inyectan; los servicios de negocio dependen de
 * interfaces de repositorio, nunca de esta clase (DIP). Eso permite cambiar
 * de ORM tocando unicamente la capa de infraestructura.
 */
@Injectable()
export class PrismaServicio
  extends PrismaClient<Prisma.PrismaClientOptions, 'warn' | 'error'>
  implements OnModuleInit, OnModuleDestroy
{
  private readonly registro = new Logger(PrismaServicio.name);

  constructor() {
    super({
      log: [
        { emit: 'event', level: 'warn' },
        { emit: 'event', level: 'error' },
      ],
      // Los errores se formatean cortos: la traza va al log, no a la respuesta.
      errorFormat: 'minimal',
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.registro.log('Conexión con PostgreSQL establecida.');

    this.$on('warn', (evento) => this.registro.warn(evento.message));
    this.$on('error', (evento) => this.registro.error(evento.message));
  }

  async onModuleDestroy(): Promise<void> {
    // Cierre ordenado: evita conexiones colgadas al reiniciar el proceso.
    await this.$disconnect();
    this.registro.log('Conexión con PostgreSQL cerrada.');
  }

  /**
   * Ejecuta varias operaciones en una sola transaccion ACID.
   *
   * Se usa cuando un caso de uso escribe en mas de una tabla y ambas
   * escrituras deben confirmarse o revertirse juntas: por ejemplo cambiar el
   * estado de un ticket y registrar el movimiento en el historial. Sin esto,
   * un fallo intermedio dejaria auditoria inconsistente.
   */
  async enTransaccion<T>(
    operacion: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(operacion, {
      // ReadCommitted es el nivel por defecto de Postgres y basta para
      // nuestros casos: no hacemos lecturas-luego-escrituras dependientes
      // sobre el mismo registro fuera de la transaccion.
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      maxWait: 5_000,
      timeout: 15_000,
    });
  }
}
