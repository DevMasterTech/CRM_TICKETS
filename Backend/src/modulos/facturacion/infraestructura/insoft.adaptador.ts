import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorReglaNegocio } from '../../../comun/excepciones/errores-dominio';
import { normalizarNumero } from '../dominio/factura';
import {
  CarteraErp,
  ErpPuerto,
  FormaPagoErp,
  LineaTransaccionErp,
  ProductoErp,
  SucursalErp,
  VendedorErp,
} from '../dominio/erp.puerto';

/**
 * Adaptador del ERP Insoft.
 *
 * Aqui vive TODO lo que sabemos del ERP y nada de la logica del CRM: los nombres
 * de sus campos, sus rarezas y sus limitaciones quedan encerrados en este
 * archivo. Notas de campo, comprobadas contra el servidor:
 *
 *  1. `transacciones` devuelve una linea por producto, no una factura, y mezcla
 *     facturas con notas de credito. Se filtran aqui por tipo de documento.
 *  2. De los 41 campos, 17 vienen SIEMPRE nulos (`monto`, `cantidad`,
 *     `ventaNeta`, `descuento`, `porcentajeDescuento`, todos los `*Dolares`...).
 *     Los que traen datos son los `*Origen`. Se leen esos y se exponen con
 *     nombres limpios.
 *  3. No acepta filtrar por numero de documento: se le envio
 *     `pnumero_documento` y devolvio el rango completo igual.
 *  4. El endpoint de cartera usa OTROS nombres de parametro, sin el prefijo `p`
 *     (`autorizacion`, `empresa`, `fechaCorte`).
 *  5. El catalogo de productos pesa ~5 MB. Se cachea en memoria.
 */
@Injectable()
export class InsoftAdaptador implements ErpPuerto {
  private readonly registro = new Logger(InsoftAdaptador.name);

  /** Tipos de documento que son una venta. El resto (notas de credito) se
   *  descarta: sumarlas infla las ventas, porque restan en lugar de sumar. */
  private static readonly TIPOS_VENTA = new Set(['18']);

  /**
   * Cache de los catalogos, que cambian poco y pesan mucho.
   *
   * Se guarda la promesa y no el resultado: si llegan dos peticiones a la vez
   * con la cache vacia, ambas esperan la MISMA descarga en lugar de disparar dos
   * de 5 MB.
   */
  private cacheProductos: { datos: Promise<Map<string, ProductoErp>>; expira: number } | null =
    null;

  private cacheSucursales: { datos: Promise<Map<string, SucursalErp>>; expira: number } | null =
    null;

  private cacheVendedores: { datos: Promise<Map<string, VendedorErp>>; expira: number } | null =
    null;

  private cacheFormasPago: {
    datos: Promise<Map<string, FormaPagoErp>>;
    expira: number;
  } | null = null;

  constructor(private readonly configuracion: ConfigService) {}

  // -------------------------------------------------------------------------
  // Configuracion
  // -------------------------------------------------------------------------

  private get base(): string {
    const url = this.configuracion.get<string>('erp.url');

    if (!url) {
      throw new ErrorReglaNegocio(
        'La integracion con el ERP no esta configurada. Define ERP_URL y ERP_AUTORIZACION en el entorno.',
      );
    }

    return url.replace(/\/+$/, '');
  }

  private get autorizacion(): string {
    const valor = this.configuracion.get<string>('erp.autorizacion');

    if (!valor) {
      throw new ErrorReglaNegocio(
        'Falta ERP_AUTORIZACION: sin la credencial no se puede consultar el ERP.',
      );
    }

    return valor;
  }

  private get empresa(): string {
    return this.configuracion.get<string>('erp.empresa', '102');
  }

  private get milisegundosCache(): number {
    return this.configuracion.get<number>('erp.minutosCache', 60) * 60_000;
  }

  private get milisegundosEspera(): number {
    return this.configuracion.get<number>('erp.segundosEspera', 60) * 1_000;
  }

  // -------------------------------------------------------------------------
  // Peticion
  // -------------------------------------------------------------------------

  /**
   * Pide un recurso al ERP y devuelve el JSON.
   *
   * El ERP no responde rapido (el catalogo de productos son 5 MB), asi que el
   * limite de espera es holgado y configurable. Sin limite, una consulta contra
   * un ERP caido dejaria colgada la peticion del usuario para siempre.
   */
  private async pedir<T>(
    ruta: string,
    parametros: Record<string, string>,
  ): Promise<T> {
    const url = new URL(`${this.base}/${ruta}`);
    for (const [clave, valor] of Object.entries(parametros)) {
      url.searchParams.set(clave, valor);
    }

    const inicio = Date.now();

    let respuesta: Response;
    try {
      respuesta = await fetch(url.toString(), {
        signal: AbortSignal.timeout(this.milisegundosEspera),
      });
    } catch (fallo) {
      const esTiempo = fallo instanceof Error && fallo.name === 'TimeoutError';

      // La URL NO se registra: lleva la credencial en el query string.
      this.registro.error(
        `Fallo la consulta al ERP (${ruta}): ${
          esTiempo ? 'se agoto la espera' : 'no se pudo conectar'
        }.`,
      );

      throw new ErrorReglaNegocio(
        esTiempo
          ? 'El ERP tardo demasiado en responder. Intenta con un rango de fechas mas corto.'
          : 'No se pudo conectar con el ERP. Verifica que este disponible.',
      );
    }

    if (!respuesta.ok) {
      this.registro.error(`El ERP respondio ${respuesta.status} en ${ruta}.`);
      throw new ErrorReglaNegocio(
        `El ERP rechazo la consulta (codigo ${respuesta.status}).`,
      );
    }

    const datos = (await respuesta.json()) as T;

    this.registro.log(`ERP ${ruta}: ${Date.now() - inicio} ms.`);

    return datos;
  }

  /** Parametros comunes, con el prefijo `p` que usa la mayoria de endpoints. */
  private get parametrosBase(): Record<string, string> {
    return { pautorizacion: this.autorizacion, pcod_empresa: this.empresa };
  }

  /** Lee un numero que el ERP puede enviar como null. */
  private static numero(valor: unknown): number {
    const n = Number(valor);
    return Number.isFinite(n) ? n : 0;
  }

  private static texto(valor: unknown): string | null {
    if (valor === null || valor === undefined) return null;
    const limpio = String(valor).trim();
    return limpio === '' ? null : limpio;
  }

  /** Devuelve el valor cacheado si sigue vigente, o lo vuelve a pedir. */
  private conCache<T>(
    entrada: { datos: Promise<T>; expira: number } | null,
    cargar: () => Promise<T>,
    guardar: (nueva: { datos: Promise<T>; expira: number }) => void,
  ): Promise<T> {
    if (entrada && entrada.expira > Date.now()) return entrada.datos;

    const nueva = { datos: cargar(), expira: Date.now() + this.milisegundosCache };

    // Si la descarga falla no se deja la promesa rechazada en la cache: el
    // siguiente intento debe poder reintentar en lugar de heredar el fallo.
    nueva.datos.catch(() => guardar(null as never));

    guardar(nueva);
    return nueva.datos;
  }

  // -------------------------------------------------------------------------
  // Lineas de venta
  // -------------------------------------------------------------------------

  async listarLineasVenta(
    desde: string,
    hasta: string,
  ): Promise<LineaTransaccionErp[]> {
    const filas = await this.pedir<Record<string, unknown>[]>('api/transacciones', {
      ...this.parametrosBase,
      pfecha_desde: desde,
      pfecha_hasta: hasta,
    });

    return filas
      .filter((fila) =>
        InsoftAdaptador.TIPOS_VENTA.has(String(fila.codigoTipoDocumento)),
      )
      .map((fila) => ({
        numeroDocumento: String(fila.numeroDocumento),
        codigoTipoDocumento: String(fila.codigoTipoDocumento),
        tipoDocumento: String(fila.tipoDocumento ?? ''),
        // El ERP la envia como 'YYYY-MM-DD'; se deja tal cual, sin convertir a
        // Date, para no arrastrar problemas de zona horaria en una fecha sin hora.
        fechaTransaccion: String(fila.fechaTransaccion ?? '').slice(0, 10),

        codigoCliente: (fila.codigoCliente as number | string) ?? '',
        identificacionCliente: String(fila.identificacionCliente ?? ''),

        codigoSucursal: String(fila.codigoSucursal ?? ''),
        codigoVendedor: (fila.codigoVendedor as number | string | null) ?? null,
        codigoFormaPago: InsoftAdaptador.texto(fila.codigoFormaPago),
        tipoVenta: InsoftAdaptador.texto(fila.tipoVenta),
        tipoPrecio: InsoftAdaptador.texto(fila.tipoPrecio),

        codigoProducto: String(fila.codigoProducto ?? ''),
        // Se leen los `*Origen`: los equivalentes sin sufijo vienen nulos.
        cantidad: InsoftAdaptador.numero(fila.cantidadOrigen),
        precioUnitario: InsoftAdaptador.numero(fila.precioUnitarioOrigen),
        descuento: InsoftAdaptador.numero(fila.descuentoOrigen),
        ventaNeta: InsoftAdaptador.numero(fila.ventaNetaOrigen),
        impuesto: InsoftAdaptador.numero(fila.impuestoOrigen),
      }));
  }

  // -------------------------------------------------------------------------
  // Catalogos
  // -------------------------------------------------------------------------

  obtenerProductos(): Promise<Map<string, ProductoErp>> {
    return this.conCache(
      this.cacheProductos,
      async () => {
        const filas = await this.pedir<Record<string, unknown>[]>('api/productos', {
          ...this.parametrosBase,
        });

        const mapa = new Map<string, ProductoErp>();
        for (const fila of filas) {
          const codigo = String(fila.codigoProducto ?? '');
          if (!codigo) continue;

          mapa.set(codigo, {
            codigo,
            nombre: String(fila.nombreProducto ?? codigo),
            marca: InsoftAdaptador.texto(fila.nombreMarcaProducto),
            unidadMedida: InsoftAdaptador.texto(fila.nombreMedidaProducto),
          });
        }

        this.registro.log(`Catalogo de productos en cache: ${mapa.size} items.`);
        return mapa;
      },
      (nueva) => {
        this.cacheProductos = nueva;
      },
    );
  }

  obtenerSucursales(): Promise<Map<string, SucursalErp>> {
    return this.conCache(
      this.cacheSucursales,
      async () => {
        const filas = await this.pedir<Record<string, unknown>[]>('api/sucursales', {
          ...this.parametrosBase,
        });

        const mapa = new Map<string, SucursalErp>();
        for (const fila of filas) {
          const codigo = String(fila.codigoSucursal ?? '');
          if (!codigo) continue;

          mapa.set(codigo, {
            codigo,
            nombre: String(fila.nombreSucursal ?? codigo),
            activa: Number(fila.estadoSucursal) === 1,
          });
        }

        return mapa;
      },
      (nueva) => {
        this.cacheSucursales = nueva;
      },
    );
  }

  obtenerVendedores(): Promise<Map<string, VendedorErp>> {
    return this.conCache(
      this.cacheVendedores,
      async () => {
        const filas = await this.pedir<Record<string, unknown>[]>('api/vendedor', {
          ...this.parametrosBase,
        });

        const mapa = new Map<string, VendedorErp>();
        for (const fila of filas) {
          const codigo = String(fila.codigoVendedor ?? '');
          if (!codigo) continue;

          mapa.set(codigo, {
            codigo,
            nombre: String(fila.nombreVendedor ?? codigo),
          });
        }

        return mapa;
      },
      (nueva) => {
        this.cacheVendedores = nueva;
      },
    );
  }

  obtenerFormasPago(): Promise<Map<string, FormaPagoErp>> {
    return this.conCache(
      this.cacheFormasPago,
      async () => {
        const filas = await this.pedir<Record<string, unknown>[]>('api/formaPago', {
          ...this.parametrosBase,
        });

        const mapa = new Map<string, FormaPagoErp>();
        for (const fila of filas) {
          const codigo = String(fila.codigoFormaPago ?? '');
          if (!codigo) continue;

          mapa.set(codigo, {
            codigo,
            nombre: String(fila.nombreFormaPago ?? codigo),
          });
        }

        return mapa;
      },
      (nueva) => {
        this.cacheFormasPago = nueva;
      },
    );
  }

  // -------------------------------------------------------------------------
  // Cartera
  // -------------------------------------------------------------------------

  async obtenerCartera(fechaCorte: string): Promise<Map<string, CarteraErp>> {
    // Este endpoint usa otros nombres de parametro: sin el prefijo `p`.
    const carga = await this.pedir<
      { cartera?: Record<string, unknown>[] } | Record<string, unknown>[]
    >('api/CxCcartera', {
      autorizacion: this.autorizacion,
      empresa: this.empresa,
      fechaCorte,
    });

    const filas = Array.isArray(carga) ? carga : (carga.cartera ?? []);

    const mapa = new Map<string, CarteraErp>();
    for (const fila of filas) {
      const numero = String(fila.numeroDocumento ?? '');
      if (!numero) continue;

      // La clave va normalizada: la cartera rellena el secuencial con ceros y
      // transacciones no, asi que sin esto el cruce no encuentra nada.
      const clave = normalizarNumero(numero);
      const saldo = InsoftAdaptador.numero(fila.saldo);

      // Un documento puede tener varias cuotas: se acumulan.
      const previo = mapa.get(clave);
      mapa.set(clave, {
        numeroDocumento: numero,
        nombreCliente: String(fila.nombreCliente ?? previo?.nombreCliente ?? ''),
        saldo: (previo?.saldo ?? 0) + saldo,
      });
    }

    return mapa;
  }
}
