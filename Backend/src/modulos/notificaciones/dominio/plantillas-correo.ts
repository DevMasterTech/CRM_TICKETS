import { EstadoTicket, PrioridadTicket } from '@prisma/client';

/** Datos del ticket que se incluyen en la alerta. */
export interface DatosTicketAlerta {
  folio: number;
  asunto: string;
  descripcion: string;
  estado: EstadoTicket;
  prioridad: PrioridadTicket;
  cliente: string;
  contacto: string | null;
  categoria: string | null;
  agenteAsignado: string | null;
  creadoEn: Date;
  /** Horas transcurridas desde la creacion. */
  horasAbierto: number;
  /** Plazo de resolucion derivado de la politica de SLA. */
  vencimientoResolucion: Date;
  slaIncumplido: boolean;
}

/** Contenido listo para enviar. */
export interface ContenidoCorreo {
  asunto: string;
  textoPlano: string;
  cuerpoHtml: string;
}

const FORMATO_FECHA = new Intl.DateTimeFormat('es', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** Convierte horas a "2 d 5 h", que se lee mejor que "53 horas". */
function duracionLegible(horas: number): string {
  const total = Math.round(horas);
  const dias = Math.floor(total / 24);
  const resto = total % 24;

  if (dias === 0) return `${resto} h`;
  if (resto === 0) return `${dias} d`;
  return `${dias} d ${resto} h`;
}

/** Escapa el texto que se interpola en HTML, para no romper el marcado. */
function escapar(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function folioLegible(folio: number): string {
  return `TCK-${String(folio).padStart(6, '0')}`;
}

/**
 * Plantillas de los correos de notificacion.
 *
 * Se generan aqui y no en el servicio de envio: el adaptador SMTP solo
 * transporta, no decide contenido. Asi cambiar de proveedor de correo no toca
 * las plantillas, y cambiar el texto no toca el transporte (SRP).
 *
 * El HTML usa estilos en linea y tablas porque los clientes de correo
 * (Outlook, Gmail) ignoran las hojas de estilo y el CSS moderno.
 */
export class PlantillasCorreo {
  /** Alerta de ticket que lleva demasiado tiempo sin cerrarse. */
  static ticketEstancado(
    ticket: DatosTicketAlerta,
    urlAplicacion: string,
    horasUmbral: number,
  ): ContenidoCorreo {
    const folio = folioLegible(ticket.folio);
    const tiempo = duracionLegible(ticket.horasAbierto);
    const enlace = `${urlAplicacion}/tickets/folio/${ticket.folio}`;

    const asunto = `[${folio}] Ticket abierto ${tiempo} - ${ticket.asunto}`;

    const filas: [string, string][] = [
      ['Folio', folio],
      ['Asunto', ticket.asunto],
      ['Tiempo abierto', tiempo],
      ['Estado', ticket.estado],
      ['Prioridad', ticket.prioridad],
      ['Cliente', ticket.cliente],
      ['Contacto', ticket.contacto ?? 'Sin contacto'],
      ['Categoria', ticket.categoria ?? 'Sin categoria'],
      ['Agente asignado', ticket.agenteAsignado ?? 'SIN ASIGNAR'],
      ['Creado', FORMATO_FECHA.format(ticket.creadoEn)],
      ['Plazo de resolucion', FORMATO_FECHA.format(ticket.vencimientoResolucion)],
      ['SLA', ticket.slaIncumplido ? 'VENCIDO' : 'En plazo'],
    ];

    const textoPlano = [
      `Alerta: el ticket ${folio} lleva ${tiempo} abierto`,
      `(umbral configurado: ${horasUmbral} h).`,
      '',
      ...filas.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`),
      '',
      'Descripcion:',
      ticket.descripcion,
      '',
      `Ver el ticket: ${enlace}`,
      '',
      '---',
      'CRM de Tickets. Este es un aviso automatico, no respondas a este correo.',
    ].join('\n');

    const colorAlerta = ticket.slaIncumplido ? '#b91c1c' : '#b45309';

    const cuerpoHtml = `<!doctype html>
<html lang="es">
<body style="margin:0;padding:24px;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#1a2433;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
    <tr>
      <td style="padding:18px 22px;border-bottom:3px solid ${colorAlerta};">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:${colorAlerta};font-weight:bold;">
          Ticket sin cerrar
        </div>
        <div style="font-size:19px;font-weight:bold;margin-top:5px;">
          ${escapar(folio)} lleva ${escapar(tiempo)} abierto
        </div>
        <div style="font-size:13px;color:#5b6b80;margin-top:3px;">
          Umbral configurado: ${horasUmbral} horas
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:18px 22px;">
        <div style="font-size:16px;font-weight:bold;margin-bottom:14px;">
          ${escapar(ticket.asunto)}
        </div>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="font-size:13px;">
          ${filas
            .map(
              ([etiqueta, valor]) => `<tr>
            <td style="padding:6px 10px 6px 0;color:#5b6b80;white-space:nowrap;vertical-align:top;">${escapar(etiqueta)}</td>
            <td style="padding:6px 0;font-weight:bold;">${escapar(valor)}</td>
          </tr>`,
            )
            .join('')}
        </table>

        <div style="margin-top:16px;padding:12px;background:#f8fafc;border-left:3px solid #cbd5e1;font-size:13px;white-space:pre-wrap;">${escapar(
          ticket.descripcion,
        )}</div>

        <div style="margin-top:20px;">
          <a href="${escapar(enlace)}"
             style="display:inline-block;padding:11px 20px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:5px;font-size:14px;font-weight:bold;">
            Abrir el ticket
          </a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 22px;border-top:1px solid #e2e8f0;font-size:11px;color:#8a99ab;">
        CRM de Tickets. Aviso automatico: no respondas a este correo.
      </td>
    </tr>
  </table>
</body>
</html>`;

    return { asunto, textoPlano, cuerpoHtml };
  }

  /** Texto breve para la notificacion dentro de la aplicacion. */
  static resumenTicketEstancado(ticket: DatosTicketAlerta): {
    titulo: string;
    cuerpo: string;
  } {
    const tiempo = duracionLegible(ticket.horasAbierto);

    return {
      titulo: `${folioLegible(ticket.folio)} lleva ${tiempo} abierto`,
      cuerpo:
        `${ticket.asunto}\n` +
        `Cliente: ${ticket.cliente} · Prioridad: ${ticket.prioridad} · ` +
        `Estado: ${ticket.estado}\n` +
        `Agente: ${ticket.agenteAsignado ?? 'SIN ASIGNAR'} · ` +
        `SLA: ${ticket.slaIncumplido ? 'vencido' : 'en plazo'}`,
    };
  }
}
