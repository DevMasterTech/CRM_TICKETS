import { SetMetadata } from '@nestjs/common';

export const CLAVE_RUTA_PUBLICA = 'esRutaPublica';

/**
 * Marca un endpoint como accesible sin token.
 *
 * La API es cerrada por defecto (el guardia JWT se registra global), asi que
 * abrir una ruta es un acto explicito y auditable. Lo contrario -proteger una
 * por una- hace que olvidar un decorador deje un endpoint expuesto.
 */
export const Publico = () => SetMetadata(CLAVE_RUTA_PUBLICA, true);
