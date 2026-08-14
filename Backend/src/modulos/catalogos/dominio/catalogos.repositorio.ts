import {
  CategoriaTicket,
  Ciudad,
  PoliticaSla,
  PrioridadTicket,
  Sucursal,
} from '@prisma/client';

/** Ciudad con el numero de sucursales que tiene. */
export type CiudadConSucursales = Ciudad & {
  _count: { sucursales: number };
};

/** Sucursal con su ciudad resuelta, tal como la consume el frontend. */
export type SucursalConCiudad = Sucursal & { ciudad: Ciudad };

export interface DatosCiudad {
  nombre: string;
}

export interface DatosSucursal {
  nombre: string;
  ciudadId: string;
  direccion?: string | null;
  telefono?: string | null;
}

export interface DatosCategoria {
  nombre: string;
  descripcion?: string | null;
  /** Si los tickets de esta categoria obligan a partir de una factura del ERP. */
  exigeFactura?: boolean;
}

/**
 * Contrato de acceso a los catalogos (puerto).
 *
 * Los catalogos se leen mucho y se escriben poco, por eso el contrato es
 * asimetrico: lectura completa sin paginar (son decenas de filas, no miles) y
 * escritura limitada a lo que la administracion necesita.
 */
export interface CatalogosRepositorio {
  listarCiudades(): Promise<CiudadConSucursales[]>;
  buscarCiudadPorId(id: string): Promise<Ciudad | null>;
  crearCiudad(datos: DatosCiudad): Promise<Ciudad>;
  existeCiudad(nombre: string): Promise<boolean>;

  /** Sucursales, opcionalmente filtradas por ciudad. */
  listarSucursales(ciudadId?: string): Promise<SucursalConCiudad[]>;
  buscarSucursalPorId(id: string): Promise<SucursalConCiudad | null>;
  crearSucursal(datos: DatosSucursal): Promise<SucursalConCiudad>;
  existeSucursal(nombre: string): Promise<boolean>;
  /** Cambia el nombre, la direccion, el telefono o el estado de una sucursal. */
  actualizarSucursal(
    id: string,
    datos: Partial<DatosSucursal> & { activa?: boolean },
  ): Promise<SucursalConCiudad>;
  /** Cuantos clientes tiene asignada esta sucursal. */
  contarClientesDeSucursal(id: string): Promise<number>;

  listarCategorias(soloActivas: boolean): Promise<CategoriaTicket[]>;
  buscarCategoriaPorId(id: string): Promise<CategoriaTicket | null>;
  crearCategoria(datos: DatosCategoria): Promise<CategoriaTicket>;
  existeCategoria(nombre: string): Promise<boolean>;
  /** Cambia el nombre, la descripcion, el estado o la exigencia de factura. */
  actualizarCategoria(
    id: string,
    datos: Partial<DatosCategoria> & { activa?: boolean },
  ): Promise<CategoriaTicket>;
  /** Cuantos tickets de esta categoria no tienen ningun item de factura. */
  contarTicketsSinFactura(categoriaId: string): Promise<number>;

  /** Politica vigente para una prioridad. Es la que se asocia a los tickets nuevos. */
  buscarPoliticaVigente(prioridad: PrioridadTicket): Promise<PoliticaSla | null>;
  listarPoliticasVigentes(): Promise<PoliticaSla[]>;
}

export const CATALOGOS_REPOSITORIO = Symbol('CatalogosRepositorio');
