/**
 * Deja la operacion en cero, conservando cuentas y catalogos.
 *
 * Borra clientes, contactos, tickets, comentarios, historial, notificaciones,
 * alertas, sesiones y auditoria. NO toca las cuentas de acceso ni los catalogos
 * (ciudades, sucursales, categorias, politicas de SLA): sin ellos habria que
 * volver a configurarlo todo antes de poder registrar el primer ticket.
 *
 * Sirve para empezar las pruebas de limpio sin recrear la base ni volver a
 * aplicar las migraciones.
 *
 *   npm run limpiar
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function principal(): Promise<void> {
  console.log('Vaciando la operacion (se conservan cuentas y catalogos)...\n');

  const antes = {
    clientes: await prisma.cliente.count(),
    contactos: await prisma.contacto.count(),
    tickets: await prisma.ticket.count(),
  };

  // Todo en una transaccion: si algo falla, no queda a medias con tickets
  // borrados y clientes huerfanos.
  //
  // El orden importa aunque haya borrado en cascada, porque las claves foraneas
  // con `Restrict` (el autor de un ticket, el autor de un comentario) impiden
  // borrar el padre mientras exista el hijo. Se va de las hojas a la raiz.
  const resultado = await prisma.$transaction(async (tx) => {
    // Dependen de tickets; la cascada las cubriria, pero se borran de forma
    // explicita para poder informar cuantas eran.
    const alertas = await tx.alertaTicket.deleteMany();
    const notificaciones = await tx.notificacion.deleteMany();
    const comentarios = await tx.comentarioTicket.deleteMany();
    const historial = await tx.historialTicket.deleteMany();

    const tickets = await tx.ticket.deleteMany();
    const contactos = await tx.contacto.deleteMany();
    const clientes = await tx.cliente.deleteMany();

    // Rastro de la actividad de prueba.
    const auditoria = await tx.registroAuditoria.deleteMany();
    const sesiones = await tx.sesionUsuario.deleteMany();

    return {
      alertas: alertas.count,
      notificaciones: notificaciones.count,
      comentarios: comentarios.count,
      historial: historial.count,
      tickets: tickets.count,
      contactos: contactos.count,
      clientes: clientes.count,
      auditoria: auditoria.count,
      sesiones: sesiones.count,
    };
  });

  console.log('  Borrado:');
  for (const [tabla, cantidad] of Object.entries(resultado)) {
    if (cantidad > 0) console.log(`    ${tabla.padEnd(16)} ${cantidad}`);
  }
  if (Object.values(resultado).every((cantidad) => cantidad === 0)) {
    console.log('    nada, ya estaba en cero');
  }

  const conservado = {
    cuentas: await prisma.usuario.count(),
    ciudades: await prisma.ciudad.count(),
    sucursales: await prisma.sucursal.count(),
    categorias: await prisma.categoriaTicket.count(),
    politicasSla: await prisma.politicaSla.count(),
  };

  console.log('\n  Conservado:');
  for (const [tabla, cantidad] of Object.entries(conservado)) {
    console.log(`    ${tabla.padEnd(16)} ${cantidad}`);
  }

  console.log(
    `\nListo. Antes habia ${antes.clientes} cliente(s), ${antes.contactos} contacto(s) ` +
      `y ${antes.tickets} ticket(s).`,
  );
  console.log('Las sesiones se cerraron: hay que volver a iniciar sesion.');
}

principal()
  .catch((error) => {
    console.error('Fallo la limpieza:', error);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
