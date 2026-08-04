import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

/**
 * Parametros de paginacion y ordenamiento reutilizables.
 *
 * DRY + OCP: cada listado extiende esta clase y solo agrega sus filtros
 * propios, sin volver a declarar pagina/limite/orden.
 */
export class PaginacionDto {
  @ApiPropertyOptional({ description: 'Numero de pagina (base 1)', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La pagina debe ser un numero entero.' })
  @Min(1, { message: 'La pagina minima es 1.' })
  pagina: number = 1;

  @ApiPropertyOptional({
    description: 'Registros por pagina',
    default: 20,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El limite debe ser un numero entero.' })
  @Min(1, { message: 'El limite minimo es 1.' })
  // Tope duro: evita que un cliente pida 1.000.000 de filas y tumbe la base.
  @Max(100, { message: 'El limite maximo es 100 registros por pagina.' })
  limite: number = 20;

  @ApiPropertyOptional({ description: 'Campo por el cual ordenar' })
  @IsOptional()
  @IsString()
  ordenarPor?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'La direccion debe ser "asc" o "desc".' })
  direccion: 'asc' | 'desc' = 'desc';

  /** Desplazamiento calculado para la consulta SQL. */
  get saltar(): number {
    return (this.pagina - 1) * this.limite;
  }
}
