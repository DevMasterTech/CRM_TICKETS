/**
 * Errores de dominio, independientes del transporte HTTP.
 *
 * DIP: la capa de negocio lanza estos errores sin conocer Nest ni HTTP. El
 * filtro global (FiltroExcepcionesGlobal) es el unico que los traduce a
 * codigos de estado. Asi el mismo servicio puede reutilizarse desde una tarea
 * programada o un consumidor de cola sin arrastrar dependencias web.
 */

/** Raiz de la jerarquia. Permite un `catch` unico para errores esperados. */
export abstract class ErrorDominio extends Error {
  /** Codigo estable para que el frontend reaccione sin parsear textos. */
  abstract readonly codigo: string;

  constructor(mensaje: string) {
    super(mensaje);
    this.name = new.target.name;
    // Necesario al extender Error compilando a ES5/ES2015.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** No existe el recurso solicitado. Se traduce a 404. */
export class ErrorRecursoNoEncontrado extends ErrorDominio {
  readonly codigo = 'RECURSO_NO_ENCONTRADO';

  constructor(recurso: string, identificador?: string) {
    super(
      identificador
        ? `No se encontro ${recurso} con identificador "${identificador}".`
        : `No se encontro ${recurso}.`,
    );
  }
}

/** Se viola una regla de negocio. Se traduce a 409. */
export class ErrorReglaNegocio extends ErrorDominio {
  readonly codigo = 'REGLA_NEGOCIO_VIOLADA';
}

/** El recurso ya existe (unicidad). Se traduce a 409. */
export class ErrorRecursoDuplicado extends ErrorDominio {
  readonly codigo = 'RECURSO_DUPLICADO';

  constructor(recurso: string, campo: string, valor: string) {
    super(`Ya existe ${recurso} con ${campo} "${valor}".`);
  }
}

/** Transicion de estado no permitida. Se traduce a 409. */
export class ErrorTransicionInvalida extends ErrorDominio {
  readonly codigo = 'TRANSICION_INVALIDA';

  constructor(estadoActual: string, estadoDestino: string) {
    super(
      `No se permite pasar del estado "${estadoActual}" a "${estadoDestino}".`,
    );
  }
}

/** El usuario esta autenticado pero no tiene permiso. Se traduce a 403. */
export class ErrorAccesoDenegado extends ErrorDominio {
  readonly codigo = 'ACCESO_DENEGADO';

  constructor(mensaje = 'No cuentas con permisos para realizar esta acción.') {
    super(mensaje);
  }
}

/** Credenciales invalidas. Se traduce a 401. */
export class ErrorCredencialesInvalidas extends ErrorDominio {
  readonly codigo = 'CREDENCIALES_INVALIDAS';

  constructor() {
    // Mensaje deliberadamente ambiguo: identico si la cuenta no existe y si la
    // contrasena es incorrecta, para no permitir averiguar que usuarios estan
    // registrados.
    super('El usuario o la contraseña son incorrectos.');
  }
}
