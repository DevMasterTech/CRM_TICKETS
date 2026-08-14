/**
 * Datos iniciales del sistema.
 *
 * Es idempotente: se puede ejecutar varias veces sin duplicar registros, para
 * poder correrla tras cada migracion sin miedo.
 *
 * Orden de carga: primero los catalogos (ciudades, sucursales, categorias,
 * politicas de SLA) porque el resto los referencia por clave foranea.
 *
 * Ejecutar con:  npm run semilla
 */
import {
  AccionHistorial,
  CanalOrigen,
  CategoriaTicket,
  Ciudad,
  Cliente,
  Contacto,
  EstadoTicket,
  PoliticaSla,
  PrioridadTicket,
  PrismaClient,
  Rol,
  Sucursal,
  Usuario,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { CodigoSeguimiento } from '../src/modulos/tickets/dominio/codigo-seguimiento';

const prisma = new PrismaClient();

/**
 * Correo al que llegan las notificaciones del sistema.
 * Se asigna al ADMINISTRADOR, que es el rol que recibe las alertas.
 */
const CORREO_OPERATIVO = 'software@recursos-tecnologicos.com';

/** Dominio para los correos de las demas cuentas. */
const DOMINIO = 'recursos-tecnologicos.com';

/**
 * Cuentas iniciales del sistema.
 *
 * Las contrasenas van aqui en claro porque es una semilla de arranque; se
 * cifran con bcrypt antes de persistirse y nunca se guardan en texto plano.
 *
 * AVISO: estas contrasenas NO cumplen la politica que aplica la API al crear o
 * cambiar credenciales (minimo 10 caracteres, con mayuscula, minuscula y
 * digito). Funcionan para entrar porque el acceso solo comprueba que la
 * contrasena coincida, no su fuerza: validarla al entrar impediria el acceso a
 * cuentas creadas bajo una politica anterior. Pero si se intenta reproducir
 * cualquiera de estas cuentas desde POST /usuarios, la peticion sera rechazada.
 * Conviene cambiarlas por contrasenas que cumplan la politica.
 */
const CUENTAS: {
  nombreUsuario: string;
  clave: string;
  correo: string;
  nombreCompleto: string;
  rol: Rol;
}[] = [
  {
    nombreUsuario: 'ADM102',
    clave: 'g102hjk',
    correo: `adm102@${DOMINIO}`,
    nombreCompleto: 'Superadministrador',
    rol: Rol.SUPERADMIN,
  },
  {
    nombreUsuario: 'SGN102',
    clave: 'sgn102',
    // Es quien recibe las alertas de tickets estancados, por eso lleva el
    // correo operativo.
    correo: CORREO_OPERATIVO,
    nombreCompleto: 'Administrador del Sistema',
    rol: Rol.ADMINISTRADOR,
  },
  {
    nombreUsuario: 'UYA102',
    clave: 'uya102',
    correo: `uya102@${DOMINIO}`,
    nombreCompleto: 'UYANA VALENCIA DIEGO ANDRES',
    // Soporte corresponde al rol operativo: atiende los tickets que tiene
    // asignados y no ve los del resto del equipo.
    rol: Rol.AGENTE,
  },
];

/** Clave de las cuentas de demostracion. */
const CLAVE_DEMOSTRACION = 'Demo.Temporal2026';

/**
 * Si se cargan tambien clientes, contactos y tickets de ejemplo.
 *
 * Por defecto NO: la siembra normal deja la operacion en cero y solo prepara lo
 * imprescindible (catalogos y cuentas de acceso). Los datos de ejemplo son utiles
 * para revisar los reportes, pero estorban al empezar a trabajar de verdad.
 *
 *   npm run semilla        cuentas y catalogos, operacion en cero
 *   npm run semilla:demo   ademas, clientes, contactos y tickets de ejemplo
 */
const CON_DEMOSTRACION = process.argv.includes('--demo');

/**
 * Si se debe salir sin hacer nada cuando ya existan cuentas.
 *
 * Lo usa el arranque en Docker, que ejecuta la semilla en cada inicio del
 * contenedor. La semilla es idempotente, pero su `upsert` reescribe el nombre,
 * el correo y el rol de las cuentas base: sin esta guarda, reiniciar el
 * contenedor desharia cualquier cambio hecho despues desde la aplicacion.
 *
 *   node dist-scripts/prisma/semilla.js --solo-si-vacio
 */
const SOLO_SI_VACIO = process.argv.includes('--solo-si-vacio');

// ---------------------------------------------------------------------------
// Catalogos
// ---------------------------------------------------------------------------

/**
 * Ciudades y sucursales reales de la empresa.
 *
 * Tomadas de la pagina publica de sucursales. Nótese que **una ciudad puede
 * tener varias sucursales**: Quito tiene Matriz, Carapungo y Quito Sur. Por eso
 * la sucursal es una tabla aparte y no un campo de la ciudad.
 *
 * La direccion y el telefono de cada sucursal quedan sin rellenar: en la web se
 * cargan al pulsar el mapa y no estan en el codigo de la pagina. Se completan
 * desde el propio sistema.
 */
const SUCURSALES: { ciudad: string; sucursales: string[] }[] = [
  { ciudad: 'Quito', sucursales: ['QUITO MATRIZ', 'CARAPUNGO', 'QUITO SUR'] },
  { ciudad: 'Guayaquil', sucursales: ['GUAYAQUIL'] },
  { ciudad: 'Cuenca', sucursales: ['CUENCA'] },
  { ciudad: 'Ambato', sucursales: ['AMBATO'] },
  { ciudad: 'Sangolqui', sucursales: ['SANGOLQUI'] },
  { ciudad: 'Ibarra', sucursales: ['IBARRA'] },
  { ciudad: 'Loja', sucursales: ['LOJA'] },
  { ciudad: 'Manta', sucursales: ['MANTA'] },
  { ciudad: 'Portoviejo', sucursales: ['PORTOVIEJO'] },
  { ciudad: 'Machala', sucursales: ['MACHALA'] },
  { ciudad: 'Milagro', sucursales: ['MILAGRO'] },
  { ciudad: 'Quevedo', sucursales: ['QUEVEDO'] },
  { ciudad: 'Santo Domingo', sucursales: ['STO. DOMINGO'] },
];

/** Ciudades y sucursales, indexadas por nombre para usarlas mas abajo. */
interface CatalogoUbicaciones {
  ciudades: Map<string, Ciudad>;
  sucursales: Map<string, Sucursal>;
}

async function sembrarUbicaciones(): Promise<CatalogoUbicaciones> {
  const ciudades = new Map<string, Ciudad>();
  const sucursales = new Map<string, Sucursal>();

  for (const grupo of SUCURSALES) {
    const ciudad = await prisma.ciudad.upsert({
      where: { nombre: grupo.ciudad },
      update: {},
      create: { nombre: grupo.ciudad },
    });

    ciudades.set(ciudad.nombre, ciudad);

    for (const nombreSucursal of grupo.sucursales) {
      const sucursal = await prisma.sucursal.upsert({
        where: { nombre: nombreSucursal },
        update: { ciudadId: ciudad.id },
        create: { nombre: nombreSucursal, ciudadId: ciudad.id },
      });

      sucursales.set(sucursal.nombre, sucursal);
    }
  }

  console.log(`  Ciudades: ${ciudades.size}`);
  console.log(`  Sucursales: ${sucursales.size}`);
  return { ciudades, sucursales };
}

/**
 * Categorias de ticket.
 *
 * `exigeFactura` divide el catalogo en dos grupos, y la division no es
 * decorativa: con la marca encendida el ticket NO se puede crear sin una factura
 * del ERP y sus articulos seleccionados.
 *
 *  - Encendida en el trabajo que se hace SOBRE algo vendido (mantenimiento,
 *    garantia, instalacion): sin la factura no se sabe que equipo es, que se le
 *    cobro ni si sigue cubierto.
 *  - Apagada en lo que no nace de una venta (accesos, capacitacion, una consulta
 *    de red): exigirles factura los volveria imposibles de registrar.
 */
async function sembrarCategorias(): Promise<Map<string, CategoriaTicket>> {
  const definiciones = [
    {
      nombre: 'Mantenimiento',
      descripcion: 'Mantenimiento de equipos facturados. Exige la factura de venta.',
      exigeFactura: true,
    },
    {
      nombre: 'Garantia',
      descripcion: 'Reclamo por falla de un equipo en garantia. Exige la factura.',
      exigeFactura: true,
    },
    {
      nombre: 'Instalacion',
      descripcion: 'Instalacion y puesta en marcha de lo vendido. Exige la factura.',
      exigeFactura: true,
    },
    {
      nombre: 'Hardware',
      descripcion: 'Equipos, impresoras y perifericos.',
      exigeFactura: false,
    },
    {
      nombre: 'Software',
      descripcion: 'Errores y comportamiento de las aplicaciones.',
      exigeFactura: false,
    },
    { nombre: 'Redes', descripcion: 'Conectividad, VPN y enlaces.', exigeFactura: false },
    {
      nombre: 'Accesos',
      descripcion: 'Altas, bajas y permisos de usuarios.',
      exigeFactura: false,
    },
    {
      nombre: 'Facturacion',
      descripcion: 'Emision de comprobantes y cobranza.',
      exigeFactura: false,
    },
    {
      nombre: 'Capacitacion',
      descripcion: 'Sesiones de formacion y material.',
      exigeFactura: false,
    },
    {
      nombre: 'Infraestructura',
      descripcion: 'Servidores, respaldos y servicios base.',
      exigeFactura: false,
    },
  ];

  const indice = new Map<string, CategoriaTicket>();

  for (const definicion of definiciones) {
    const categoria = await prisma.categoriaTicket.upsert({
      where: { nombre: definicion.nombre },
      // `exigeFactura` se reafirma en cada siembra: es parte de la definicion del
      // catalogo, no una preferencia que se ajuste a mano y haya que respetar.
      update: {
        descripcion: definicion.descripcion,
        exigeFactura: definicion.exigeFactura,
      },
      create: definicion,
    });

    indice.set(categoria.nombre, categoria);
  }

  console.log(`  Categorias: ${indice.size}`);
  return indice;
}

async function sembrarPoliticasSla(): Promise<Map<PrioridadTicket, PoliticaSla>> {
  const definiciones: {
    prioridad: PrioridadTicket;
    minutosRespuesta: number;
    minutosResolucion: number;
  }[] = [
    { prioridad: PrioridadTicket.CRITICA, minutosRespuesta: 30, minutosResolucion: 240 },
    { prioridad: PrioridadTicket.ALTA, minutosRespuesta: 120, minutosResolucion: 480 },
    { prioridad: PrioridadTicket.MEDIA, minutosRespuesta: 480, minutosResolucion: 1_440 },
    { prioridad: PrioridadTicket.BAJA, minutosRespuesta: 1_440, minutosResolucion: 4_320 },
  ];

  const indice = new Map<PrioridadTicket, PoliticaSla>();

  for (const definicion of definiciones) {
    // La version vigente es la que tiene vigenteHasta en null; un indice unico
    // parcial garantiza que solo exista una por prioridad.
    const vigente = await prisma.politicaSla.findFirst({
      where: { prioridad: definicion.prioridad, vigenteHasta: null },
    });

    indice.set(
      definicion.prioridad,
      vigente ?? (await prisma.politicaSla.create({ data: definicion })),
    );
  }

  console.log(`  Politicas de SLA vigentes: ${indice.size}`);
  return indice;
}

// ---------------------------------------------------------------------------
// Usuarios, clientes y contactos
// ---------------------------------------------------------------------------

async function sembrarUsuarios(): Promise<Usuario[]> {
  const usuarios: Usuario[] = [];

  for (const cuenta of CUENTAS) {
    const { clave, ...datos } = cuenta;

    usuarios.push(
      await prisma.usuario.upsert({
        where: { nombreUsuario: datos.nombreUsuario },
        // No se sobrescribe la clave si la cuenta ya existe: seria un reinicio
        // silencioso de credenciales.
        update: {
          nombreCompleto: datos.nombreCompleto,
          correo: datos.correo,
          rol: datos.rol,
        },
        create: { ...datos, claveHash: await bcrypt.hash(clave, 12) },
      }),
    );
  }

  console.log(`  Cuentas: ${usuarios.length}`);
  return usuarios;
}

/**
 * Cuentas adicionales para probar los reportes y las reasignaciones.
 * Solo se crean con `npm run semilla:demo`.
 */
async function sembrarUsuariosDemostracion(): Promise<Usuario[]> {
  const claveHash = await bcrypt.hash(CLAVE_DEMOSTRACION, 12);

  const definiciones = [
    {
      nombreUsuario: 'LMENDOZA',
      correo: `laura.mendoza@${DOMINIO}`,
      nombreCompleto: 'Laura Mendoza',
      rol: Rol.ADMINISTRADOR,
    },
    {
      nombreUsuario: 'CRUIZ',
      correo: `carlos.ruiz@${DOMINIO}`,
      nombreCompleto: 'Carlos Ruiz',
      rol: Rol.AGENTE,
    },
    {
      nombreUsuario: 'ATORRES',
      correo: `ana.torres@${DOMINIO}`,
      nombreCompleto: 'Ana Torres',
      rol: Rol.AGENTE,
    },
  ];

  const usuarios: Usuario[] = [];
  for (const definicion of definiciones) {
    usuarios.push(
      await prisma.usuario.upsert({
        where: { nombreUsuario: definicion.nombreUsuario },
        update: { nombreCompleto: definicion.nombreCompleto, rol: definicion.rol },
        create: { ...definicion, claveHash },
      }),
    );
  }

  console.log(`  Cuentas de demostracion: ${usuarios.length}`);
  return usuarios;
}

async function sembrarClientes(
  ejecutivoId: string,
  ubicaciones: CatalogoUbicaciones,
): Promise<Cliente[]> {
  // Clientes de ejemplo, con cedula o RUC ecuatoriano de 13 digitos.
  const definiciones = [
    {
      razonSocial: 'Comercial Andina Cia. Ltda.',
      identificacion: '1791234567001',
      correo: 'sistemas@comercialandina.ec',
      telefono: '02 245 6789',
      ciudad: 'Quito',
      sucursal: 'QUITO MATRIZ',
    },
    {
      razonSocial: 'Distribuidora del Litoral S.A.',
      identificacion: '0991234567001',
      correo: 'contacto@dellitoral.ec',
      telefono: '04 213 4567',
      ciudad: 'Guayaquil',
      sucursal: 'GUAYAQUIL',
    },
    {
      razonSocial: 'Textiles del Austro',
      identificacion: '0191234567001',
      correo: 'soporte@textilesaustro.ec',
      telefono: '07 284 1234',
      ciudad: 'Cuenca',
      sucursal: 'CUENCA',
    },
    {
      // Cliente de Milagro atendido desde Guayaquil: por eso ciudad y sucursal
      // se guardan por separado y no se deduce una de la otra.
      razonSocial: 'Agroindustrial Milagro S.A.',
      identificacion: '0991876543001',
      correo: 'ti@agromilagro.ec',
      telefono: '04 297 3456',
      ciudad: 'Milagro',
      sucursal: 'GUAYAQUIL',
    },
  ];

  const clientes: Cliente[] = [];
  for (const definicion of definiciones) {
    const { ciudad, sucursal, ...datos } = definicion;

    clientes.push(
      await prisma.cliente.upsert({
        where: { identificacion: datos.identificacion },
        update: {},
        create: {
          ...datos,
          ciudadId: ubicaciones.ciudades.get(ciudad)!.id,
          sucursalId: ubicaciones.sucursales.get(sucursal)!.id,
          ejecutivoCuentaId: ejecutivoId,
        },
      }),
    );
  }

  console.log(`  Clientes: ${clientes.length}`);
  return clientes;
}

async function sembrarContactos(clienteIds: string[]): Promise<Contacto[]> {
  const definiciones = [
    {
      clienteId: clienteIds[0],
      nombreCompleto: 'Juan Perez',
      cargo: 'Gerente de Sistemas',
      correo: 'juan.perez@distnorte.com',
      esPrincipal: true,
    },
    {
      clienteId: clienteIds[0],
      nombreCompleto: 'Marta Silva',
      cargo: 'Analista de Compras',
      correo: 'marta.silva@distnorte.com',
      esPrincipal: false,
    },
    {
      clienteId: clienteIds[1],
      nombreCompleto: 'Ricardo Gomez',
      cargo: 'Jefe de TI',
      correo: 'ricardo.gomez@andina.com',
      esPrincipal: true,
    },
    {
      clienteId: clienteIds[2],
      nombreCompleto: 'Elena Vargas',
      cargo: 'Coordinadora de Operaciones',
      correo: 'elena.vargas@textilpacifico.com',
      esPrincipal: true,
    },
    {
      clienteId: clienteIds[3],
      nombreCompleto: 'Diego Fernandez',
      cargo: 'Responsable de Deposito',
      correo: 'diego.fernandez@rioplatense.com',
      esPrincipal: true,
    },
  ];

  const contactos: Contacto[] = [];
  for (const definicion of definiciones) {
    // Sin restriccion unica natural, se busca por nombre dentro del cliente.
    const existente = await prisma.contacto.findFirst({
      where: {
        clienteId: definicion.clienteId,
        nombreCompleto: definicion.nombreCompleto,
      },
    });

    contactos.push(existente ?? (await prisma.contacto.create({ data: definicion })));
  }

  console.log(`  Contactos: ${contactos.length}`);
  return contactos;
}

// ---------------------------------------------------------------------------
// Tickets
// ---------------------------------------------------------------------------

async function sembrarTickets(
  clientes: Cliente[],
  contactos: Contacto[],
  categorias: Map<string, CategoriaTicket>,
  politicas: Map<PrioridadTicket, PoliticaSla>,
  adminId: string,
  agenteIds: string[],
): Promise<void> {
  // Si ya hay tickets no se agregan de nuevo: los folios son autoincrementales
  // y volver a sembrar solo generaria ruido.
  const existentes = await prisma.ticket.count();
  if (existentes > 0) {
    console.log(`  Tickets: ${existentes} ya existentes, se omite la carga.`);
    return;
  }

  const ahora = Date.now();
  const hace = (horas: number) => new Date(ahora - horas * 3_600_000);

  const definiciones = [
    {
      asunto: 'El sistema de facturacion no genera comprobantes',
      descripcion:
        'Desde esta manana al intentar emitir una factura el sistema muestra un error y no genera el comprobante. Afecta a toda el area de ventas.',
      clienteId: clientes[0].id,
      contactoId: contactos[0].id,
      agenteAsignadoId: agenteIds[0],
      prioridad: PrioridadTicket.CRITICA,
      canal: CanalOrigen.TELEFONO,
      categoria: 'Facturacion',
      estado: EstadoTicket.EN_PROGRESO,
      creadoEn: hace(3),
      primeraRespuestaEn: hace(2.6),
    },
    {
      asunto: 'Solicitud de alta de usuario para nuevo empleado',
      descripcion:
        'Necesitamos crear una cuenta de acceso para un nuevo integrante del area de compras, con permisos de consulta.',
      clienteId: clientes[0].id,
      contactoId: contactos[1].id,
      agenteAsignadoId: agenteIds[1],
      prioridad: PrioridadTicket.BAJA,
      canal: CanalOrigen.CORREO,
      categoria: 'Accesos',
      estado: EstadoTicket.RESUELTO,
      creadoEn: hace(50),
      primeraRespuestaEn: hace(48),
      resueltoEn: hace(30),
    },
    {
      asunto: 'La impresora de planta no responde',
      descripcion:
        'La impresora de etiquetas del area de produccion dejo de responder tras el corte de energia de ayer.',
      clienteId: clientes[1].id,
      contactoId: contactos[2].id,
      agenteAsignadoId: agenteIds[0],
      prioridad: PrioridadTicket.ALTA,
      canal: CanalOrigen.PORTAL_WEB,
      categoria: 'Hardware',
      estado: EstadoTicket.EN_ESPERA,
      creadoEn: hace(20),
      primeraRespuestaEn: hace(19),
    },
    {
      asunto: 'Capacitacion sobre el modulo de reportes',
      descripcion:
        'Solicitamos una sesion de capacitacion para el equipo administrativo sobre el uso del modulo de reportes.',
      clienteId: clientes[2].id,
      contactoId: contactos[3].id,
      agenteAsignadoId: null,
      prioridad: PrioridadTicket.MEDIA,
      canal: CanalOrigen.CORREO,
      categoria: 'Capacitacion',
      estado: EstadoTicket.ABIERTO,
      creadoEn: hace(6),
    },
    {
      asunto: 'Error intermitente al consultar el inventario',
      descripcion:
        'Al filtrar el inventario por bodega, la consulta falla de forma intermitente y hay que recargar la pagina.',
      clienteId: clientes[1].id,
      contactoId: contactos[2].id,
      agenteAsignadoId: agenteIds[1],
      prioridad: PrioridadTicket.ALTA,
      canal: CanalOrigen.CHAT,
      categoria: 'Software',
      // Resuelto muy fuera de plazo: la vista lo marcara como incumplido sin
      // que haya que almacenar ninguna bandera.
      estado: EstadoTicket.CERRADO,
      creadoEn: hace(120),
      primeraRespuestaEn: hace(100),
      resueltoEn: hace(70),
      cerradoEn: hace(60),
    },
    {
      asunto: 'La VPN se desconecta cada pocos minutos',
      descripcion:
        'El personal en teletrabajo reporta que la conexion VPN se corta cada cinco o diez minutos desde el lunes.',
      clienteId: clientes[3].id,
      contactoId: contactos[4].id,
      agenteAsignadoId: agenteIds[0],
      prioridad: PrioridadTicket.ALTA,
      canal: CanalOrigen.CHAT,
      categoria: 'Redes',
      estado: EstadoTicket.EN_PROGRESO,
      creadoEn: hace(9),
      primeraRespuestaEn: hace(8.5),
    },
    {
      asunto: 'Respaldo nocturno fallido en el servidor de archivos',
      descripcion:
        'El trabajo de respaldo programado a las 02:00 termina con error desde hace tres noches consecutivas.',
      clienteId: clientes[3].id,
      contactoId: contactos[4].id,
      agenteAsignadoId: null,
      prioridad: PrioridadTicket.CRITICA,
      canal: CanalOrigen.CORREO,
      categoria: 'Infraestructura',
      // Sin asignar y ya vencido: aparecera en el filtro de SLA incumplido.
      estado: EstadoTicket.ABIERTO,
      creadoEn: hace(30),
    },
  ];

  for (const definicion of definiciones) {
    const { categoria, ...datos } = definicion;

    await prisma.ticket.create({
      data: {
        ...datos,
        categoriaId: categorias.get(categoria)!.id,
        // Se referencia la politica vigente; los plazos se derivan de ella y no
        // se copian al ticket.
        politicaSlaId: politicas.get(definicion.prioridad)!.id,
        // Codigo con el que el cliente consulta el ticket sin iniciar sesion.
        codigoSeguimiento: CodigoSeguimiento.generar(),
        creadoPorId: adminId,
        historial: {
          create: {
            accion: AccionHistorial.CREACION,
            usuarioId: adminId,
            descripcion: `Ticket creado con prioridad ${definicion.prioridad}.`,
            creadoEn: definicion.creadoEn,
          },
        },
      },
    });
  }

  console.log(`  Tickets: ${definiciones.length}`);
}

// ---------------------------------------------------------------------------

async function principal(): Promise<void> {
  if (SOLO_SI_VACIO) {
    const cuentas = await prisma.usuario.count();

    if (cuentas > 0) {
      console.log(
        `La base ya tiene ${cuentas} cuenta(s): no se siembra nada. ` +
          'Ejecuta la semilla sin --solo-si-vacio para reescribir los catalogos.',
      );
      return;
    }

    console.log('Base sin cuentas: se siembra por primera vez.\n');
  }

  console.log('Sembrando datos iniciales...');
  console.log(' Catalogos:');

  const ubicaciones = await sembrarUbicaciones();
  const categorias = await sembrarCategorias();
  const politicas = await sembrarPoliticasSla();

  console.log(' Cuentas:');
  const usuarios = await sembrarUsuarios();

  // Los datos de demostracion solo se crean si se piden de forma explicita. Por
  // defecto el sistema queda EN CERO: cero clientes, cero contactos, cero
  // tickets, listo para trabajar con datos reales.
  if (CON_DEMOSTRACION) {
    console.log(' Datos de demostracion:');

    const usuariosDemo = await sembrarUsuariosDemostracion();
    const todos = [...usuarios, ...usuariosDemo];

    const admin = todos.find((usuario) => usuario.nombreUsuario === 'SGN102')!;
    // Ejecutivo de cuenta de los clientes de demostracion: la cuenta demo con
    // rol ADMINISTRADOR, no la real, para no mezclar datos de prueba con ella.
    const ejecutivoDemo = todos.find((usuario) => usuario.nombreUsuario === 'LMENDOZA')!;
    const agentes = todos.filter((usuario) => usuario.rol === Rol.AGENTE);

    const clientes = await sembrarClientes(ejecutivoDemo.id, ubicaciones);
    const contactos = await sembrarContactos(clientes.map((cliente) => cliente.id));

    await sembrarTickets(
      clientes,
      contactos,
      categorias,
      politicas,
      admin.id,
      agentes.map((agente) => agente.id),
    );
  }

  console.log('\n' + '='.repeat(62));
  console.log('CUENTAS DE ACCESO');
  console.log('='.repeat(62));
  console.log('Se entra con el nombre de usuario o con el correo.\n');

  for (const cuenta of CUENTAS) {
    console.log(`  ${cuenta.rol}`);
    console.log(`    usuario:    ${cuenta.nombreUsuario}`);
    console.log(`    contrasena: ${cuenta.clave}`);
    console.log(`    correo:     ${cuenta.correo}`);
    console.log('');
  }

  console.log('-'.repeat(62));
  console.log(`Las alertas de tickets estancados llegan a: ${CORREO_OPERATIVO}`);

  if (CON_DEMOSTRACION) {
    console.log('');
    console.log('Cuentas de demostracion:');
    console.log(`  LMENDOZA / CRUIZ / ATORRES  ->  clave: ${CLAVE_DEMOSTRACION}`);
  } else {
    const [clientes, tickets] = await Promise.all([
      prisma.cliente.count(),
      prisma.ticket.count(),
    ]);

    console.log('');
    console.log(`Operacion en cero: ${clientes} cliente(s), ${tickets} ticket(s).`);
    console.log('Los catalogos si estan cargados (ciudades, sucursales, categorias,');
    console.log('politicas de SLA), porque hacen falta para registrar clientes y tickets.');
    console.log('');
    console.log('Para cargar datos de ejemplo:  npm run semilla:demo');
  }

  console.log('');
  console.log('AVISO: las tres contrasenas no cumplen la politica que exige la API');
  console.log('al crear o cambiar credenciales (10+ caracteres con mayuscula,');
  console.log('minuscula y digito). Sirven para entrar, pero conviene cambiarlas');
  console.log('desde el sistema por otras que si la cumplan.');
  console.log('='.repeat(62));
}

principal()
  .catch((error) => {
    console.error('Fallo la siembra de datos:', error);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
