/**
 * Contrato de cifrado de contrasenas (puerto).
 *
 * DIP + OCP: si manana se migra de bcrypt a argon2, se agrega una nueva
 * implementacion y se cambia el proveedor en el modulo. Ni el servicio de
 * usuarios ni el de autenticacion se modifican.
 */
export interface ServicioHash {
  /** Cifra una contrasena en claro. */
  cifrar(textoPlano: string): Promise<string>;
  /** Compara una contrasena en claro contra su hash almacenado. */
  verificar(textoPlano: string, hash: string): Promise<boolean>;
}

export const SERVICIO_HASH = Symbol('ServicioHash');
