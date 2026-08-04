import '@/componentes/animacion-ticket.css';
import imagenTicket from '@/recursos/ticket.png';

/**
 * Ticket quieto, para la pantalla de acceso.
 *
 * Sin animacion a proposito: en la pantalla de acceso el usuario viene a
 * escribir sus credenciales, y una imagen en movimiento a su lado le roba la
 * atencion del formulario. La animacion se reserva para el momento de entrar al
 * sistema, donde acompana a una transicion real.
 *
 * La imagen es la entregada por la empresa, con el fondo ya recortado, de modo
 * que se apoya sobre el fondo de la pagina sin recuadro alguno.
 */
export function TicketEstatico() {
  return (
    <div className="ticket-estatico" aria-hidden="true">
      <img src={imagenTicket} alt="" className="imagen-ticket" />
    </div>
  );
}
