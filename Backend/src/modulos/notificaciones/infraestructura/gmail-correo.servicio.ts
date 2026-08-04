import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import {
  MensajeCorreo,
  ResultadoEnvio,
  ServicioCorreo,
} from '../dominio/servicio-correo';

/**
 * Envio de correo por SMTP (adaptador).
 *
 * Configurado por defecto para Gmail, que exige una contrasena de aplicacion:
 * la contrasena normal de la cuenta no funciona con SMTP desde que Google
 * retiro el acceso de "aplicaciones menos seguras".
 */
@Injectable()
export class GmailCorreoServicio implements ServicioCorreo, OnModuleDestroy {
  private readonly registro = new Logger(GmailCorreoServicio.name);

  private transporte: Transporter | null = null;
  private readonly habilitado: boolean;
  private readonly remitente: string;

  constructor(private readonly configuracion: ConfigService) {
    const host = this.configuracion.get<string>('correo.host', '');
    const usuario = this.configuracion.get<string>('correo.usuario', '');
    const clave = this.configuracion.get<string>('correo.clave', '');
    const puerto = this.configuracion.get<number>('correo.puerto', 587);

    this.remitente = this.configuracion.get<string>('correo.remitente', '');

    // Se exige la configuracion completa: habilitar el correo sin credenciales
    // produciria un fallo en cada envio, y es mejor detectarlo al arrancar.
    const configurado = Boolean(host && usuario && clave);
    this.habilitado =
      this.configuracion.get<boolean>('correo.habilitado', false) && configurado;

    if (this.configuracion.get<boolean>('correo.habilitado', false) && !configurado) {
      this.registro.warn(
        'CORREO_HABILITADO=true pero faltan CORREO_HOST, CORREO_USUARIO o ' +
          'CORREO_CLAVE. El canal de correo queda desactivado; las ' +
          'notificaciones dentro de la aplicacion siguen funcionando.',
      );
      return;
    }

    if (!this.habilitado) {
      this.registro.log(
        'Canal de correo desactivado (CORREO_HABILITADO=false). Las ' +
          'notificaciones solo se entregaran dentro de la aplicacion.',
      );
      return;
    }

    this.transporte = nodemailer.createTransport({
      host,
      port: puerto,
      // 465 usa TLS desde el inicio; 587 negocia STARTTLS.
      secure: puerto === 465,
      auth: { user: usuario, pass: clave },
      // Reutiliza la conexion entre envios: al alertar de varios tickets se
      // evita renegociar TLS en cada mensaje.
      pool: true,
      maxConnections: 3,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });

    this.registro.log(`Canal de correo activo via ${host}:${puerto}.`);
  }

  estaHabilitado(): boolean {
    return this.habilitado && this.transporte !== null;
  }

  async enviar(mensaje: MensajeCorreo): Promise<ResultadoEnvio> {
    if (!this.estaHabilitado() || !this.transporte) {
      return { enviado: false, error: 'El canal de correo esta desactivado.' };
    }

    try {
      await this.transporte.sendMail({
        from: this.remitente,
        to: mensaje.destinatario,
        subject: mensaje.asunto,
        text: mensaje.textoPlano,
        html: mensaje.cuerpoHtml,
      });

      return { enviado: true };
    } catch (fallo) {
      const error = fallo instanceof Error ? fallo.message : String(fallo);

      // Se devuelve el fallo en lugar de propagarlo: que no salga un correo no
      // debe abortar la operacion de negocio que lo origino.
      this.registro.error(
        `No se pudo enviar el correo a ${mensaje.destinatario}: ${error}`,
      );

      return { enviado: false, error: error.slice(0, 500) };
    }
  }

  async onModuleDestroy(): Promise<void> {
    // Cierra las conexiones del pool para que el proceso pueda terminar.
    this.transporte?.close();
  }
}
