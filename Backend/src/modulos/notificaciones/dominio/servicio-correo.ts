/** Mensaje a enviar por correo. */
export interface MensajeCorreo {
  destinatario: string;
  asunto: string;
  /** Cuerpo en texto plano, para clientes que no interpretan HTML. */
  textoPlano: string;
  cuerpoHtml: string;
}

/** Resultado del envio. No lanza: el llamador decide como reaccionar. */
export interface ResultadoEnvio {
  enviado: boolean;
  error?: string;
}

/**
 * Contrato de envio de correo (puerto).
 *
 * DIP + OCP: hoy hay dos implementaciones, Gmail por SMTP y una que solo
 * registra en el log cuando el correo esta desactivado. Cambiar a Resend,
 * SendGrid o Amazon SES es escribir un tercer adaptador y cambiar el proveedor
 * en el modulo; ni el vigilante de tickets ni el servicio de notificaciones se
 * modifican.
 */
export interface ServicioCorreo {
  enviar(mensaje: MensajeCorreo): Promise<ResultadoEnvio>;
  /** Indica si el canal esta operativo, para no intentar envios en vano. */
  estaHabilitado(): boolean;
}

export const SERVICIO_CORREO = Symbol('ServicioCorreo');
