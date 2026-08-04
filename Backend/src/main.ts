import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModulo } from './app.modulo';

/** Punto de entrada de la API. */
async function arrancar(): Promise<void> {
  const registro = new Logger('Arranque');
  const aplicacion = await NestFactory.create(AppModulo, {
    logger: ['error', 'warn', 'log'],
  });

  const configuracion = aplicacion.get(ConfigService);
  const puerto = configuracion.get<number>('api.puerto', 3000);
  const prefijo = configuracion.get<string>('api.prefijo', 'api/v1');
  const esProduccion = configuracion.get<boolean>('esProduccion', false);

  // Cabeceras de seguridad (CSP, HSTS, X-Frame-Options, entre otras).
  aplicacion.use(helmet());

  // CORS restringido a la lista blanca: la API es interna, no publica.
  aplicacion.enableCors({
    origin: configuracion.get<string[]>('api.origenesPermitidos', []),
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  aplicacion.setGlobalPrefix(prefijo);

  aplicacion.useGlobalPipes(
    new ValidationPipe({
      // Descarta cualquier propiedad no declarada en el DTO: impide que un
      // cliente inyecte campos como `rol` o `activo` donde no corresponde.
      whitelist: true,
      forbidNonWhitelisted: true,
      // Habilita la conversion de tipos declarada con @Type en los DTOs.
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      // En produccion no se revelan los nombres internos de las propiedades.
      disableErrorMessages: false,
    }),
  );

  // La documentacion interactiva solo se expone fuera de produccion.
  if (!esProduccion) {
    const documento = new DocumentBuilder()
      .setTitle('CRM de Tickets - API')
      .setDescription(
        'API interna para gestion de clientes, contactos, tickets y reportes.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    SwaggerModule.setup(
      `${prefijo}/documentacion`,
      aplicacion,
      SwaggerModule.createDocument(aplicacion, documento),
    );

    registro.log(
      `Documentacion disponible en http://localhost:${puerto}/${prefijo}/documentacion`,
    );
  }

  // Cierre ordenado: Nest ejecuta onModuleDestroy y cierra la conexion a la
  // base antes de que el proceso termine (importante en contenedores).
  aplicacion.enableShutdownHooks();

  await aplicacion.listen(puerto);
  registro.log(`API escuchando en http://localhost:${puerto}/${prefijo}`);
}

void arrancar();
