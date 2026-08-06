# Requerimientos de API para Insoft

**Solicitante:** Recursos Tecnológicos Abiertos TECHRESOURCES Cía. Ltda. (empresa `102`)
**Para:** Insoft — Integración de Software
**Asunto:** Ampliaciones necesarias en la API `insoftApi` para el CRM de tickets de soporte
**Fecha:** 5 de agosto de 2026

---

## 1. Para qué se necesita

Estamos poniendo en marcha un CRM de tickets de soporte. Cuando un cliente
reporta una falla, el técnico necesita ver **qué se le facturó** para identificar
el equipo exacto, su precio y su fecha de venta, y así resolver si aplica
garantía.

El flujo es:

1. Buscar la factura (por número, por cliente o por sucursal).
2. Ver los ítems de esa factura.
3. Marcar uno o varios ítems como los que presentan el problema.
4. Abrir el ticket con esos ítems vinculados.

Ya integramos los endpoints actuales y **el flujo funciona**, pero con tres
limitaciones que obligan a trabajar de forma indirecta. Este documento las
detalla y propone la solución concreta.

---

## 2. Lo que ya funciona (no hace falta cambiar)

Se probó contra el servidor en producción con datos reales del 1 y 2 de junio de
2026. Resultados verificados:

| Endpoint | Comprobación |
|---|---|
| `api/transacciones` | 2.080 líneas → 804 documentos. 2.068 líneas de FACTURA y 12 de nota de crédito |
| `api/productos` | 6.067 productos. **436 de 436** códigos de las transacciones cruzan correctamente. Cero huérfanos |
| `api/sucursales` | 19 establecimientos con nombre y estado |
| `api/CxCcartera` | 1.788 documentos con saldo pendiente |
| `api/vendedor`, `api/formaPago` | Cruzan correctamente por código |

Los totales calculados sumando las líneas cuadran. Ejemplo de la factura
`004-200-19501`: 4 ítems, subtotal 56,83 + IVA 7,41 = **64,24**.

**Agradecemos que el detalle venga a nivel de línea de producto** — eso es
justamente lo que necesitamos.

---

## 3. Lo que necesitamos — en orden de prioridad

### 3.1 CRÍTICO — Estado de la factura

**Problema.** `api/transacciones` devuelve 41 campos y **ninguno indica el estado
de la factura**. Su propio ERP sí lo muestra: en la pantalla `VEN_0029` (Listado
de Facturas) hay las columnas **Estado** (`FACTURADO`) y **Estado Elect.**
(`Enviada Cliente`). Esa información no sale por la API.

**Por qué es crítico.** Hoy lo único que podemos hacer es *inferir* el estado
cruzando con `api/CxCcartera`: si la factura no tiene saldo pendiente, asumimos
que está pagada. Pero **una factura ANULADA tampoco tiene saldo pendiente**, así
que se ve exactamente igual que una pagada.

Eso significa que un técnico podría autorizar una garantía o un cambio de
producto sobre una **factura anulada** sin que el sistema lo advierta. Es un
riesgo económico real, no una molestia de interfaz.

**Lo que pedimos.** Agregar a cada línea de `api/transacciones`:

| Campo | Tipo | Descripción |
|---|---|---|
| `estadoDocumento` | string | Código del estado en el ERP |
| `nombreEstadoDocumento` | string | Estado legible: `FACTURADO`, `ANULADO`, `PENDIENTE`… |
| `estadoElectronico` | string | Estado del comprobante electrónico ante el SRI |
| `nombreEstadoElectronico` | string | Legible: `Enviada Cliente`, `Autorizada`, `Rechazada`… |
| `fechaAnulacion` | date \| null | Cuándo se anuló, si aplica |

Si es más sencillo, un endpoint aparte también nos sirve:

```
api/estadoDocumento?pautorizacion=…&pcod_empresa=102&pnumero_documento=001-200-000038323
```

**Lo mínimo aceptable:** un solo campo booleano `anulado` (`true`/`false`) en
`api/transacciones`. Con eso ya evitamos el riesgo principal.

---

### 3.2 IMPORTANTE — Filtrar por número de documento

**Problema.** `api/transacciones` solo acepta `pfecha_desde` y `pfecha_hasta`.
Probamos enviar `pnumero_documento=004-200-19494` y **devolvió el rango completo
igual**: el parámetro se ignora.

**Por qué importa.** El cliente llama y dice «tengo un problema con la factura
38323». No sabe la fecha. Para encontrarla hay que traer rangos amplios y filtrar
del lado del CRM. Dos días de datos ya son **2 MB**; un mes es del orden de 30 MB
por cada búsqueda de una sola factura.

**Lo que pedimos.** Que `api/transacciones` acepte estos parámetros opcionales:

| Parámetro | Ejemplo | Comportamiento |
|---|---|---|
| `pnumero_documento` | `001-200-000038323` | Devuelve solo las líneas de ese documento. **Sin necesidad de enviar fechas.** |
| `pcod_sucursal` | `001` | Filtra por establecimiento |
| `pidentificacion_cliente` | `1726621830` | Filtra por RUC o cédula del cliente |
| `pcod_producto` | `THC-B120-P` | Filtra por producto (útil para detectar un lote defectuoso) |

Que `pnumero_documento` funcione **sin fechas** es la parte importante: es lo que
convierte la búsqueda en una consulta puntual en lugar de un barrido.

---

### 3.3 IMPORTANTE — Unificar el formato del número de documento

**Problema.** El mismo documento llega con dos formatos distintos según el
endpoint:

| Endpoint | Formato devuelto |
|---|---|
| `api/transacciones` | `001-200-512` — secuencial **sin** ceros |
| `api/CxCcartera` | `001-200-000031955` — secuencial con **9 dígitos** |

Un cruce directo por texto entre ambos endpoints da **cero coincidencias**.
Tuvimos que escribir una función que normaliza el tercer segmento a entero;
normalizando, el cruce funciona (110 de 800 facturas del rango tenían saldo).

**Lo que pedimos.** Que **todos** los endpoints devuelvan el número en el mismo
formato. Sugerimos el de 9 dígitos con ceros (`001-200-000031955`), que es el que
usa el SRI y el que muestra su propia pantalla `VEN_0029`.

Alternativa igual de válida: devolver los tres segmentos por separado, que además
evita cualquier ambigüedad al parsear.

```json
{
  "establecimiento": "001",
  "puntoEmision": "200",
  "secuencial": 38323,
  "numeroDocumento": "001-200-000038323"
}
```

---

### 3.4 DESEABLE — Campos que faltan en las líneas de venta

Su ERP los muestra pero la API no los entrega:

| Campo | Dónde lo vemos en el ERP | Para qué lo necesitamos |
|---|---|---|
| `codigoBodega` / `nombreBodega` | Pantalla `VEN_0103_01`, columna **Bodega** | Saber de qué bodega salió el equipo con falla |
| `numeroSerie` / `lote` | — | **Es lo más valioso de esta lista.** Identifica la unidad exacta en garantía. Hoy, si el cliente compró 10 cámaras iguales, no podemos distinguir cuál falló |
| `nroProforma` | Pantalla `VEN_0103_01`, campo **Comprob. PROF** | Trazar la venta hasta su cotización |

---

### 3.5 DESEABLE — Campos del catálogo de productos

`api/productos` no incluye tres campos que sí aparecen en su pantalla `INV_0016`
(Listado de Ítems con Precio):

| Campo | Columna en `INV_0016` |
|---|---|
| `referenciaProducto` | **Referencia** |
| `codigoAnteriorProducto` | **Cod. Anterior** |
| `claseItemProducto` | **Clase Item** |

`Cod. Anterior` nos sirve especialmente: los clientes suelen dictar el código
viejo de un producto que se recodificó.

---

### 3.6 DESEABLE — Paginación

`api/productos` devuelve **5,4 MB** en una sola respuesta. Lo cacheamos una hora
para no pedirlo repetidamente, pero con paginación sería más sano para ambos
lados:

```
api/productos?pautorizacion=…&pcod_empresa=102&ppagina=1&plimite=500
```

Y para consultas incrementales, un filtro por fecha de modificación evitaría
traer el catálogo entero cada vez:

```
api/productos?…&pfecha_modificacion_desde=2026-08-01
```

---

## 4. Observaciones sobre la API actual

Detectadas al integrar. No son requerimientos, pero conviene revisarlas.

### 4.1 Campos que vienen siempre nulos

De los 41 campos de `api/transacciones`, **17 vienen nulos en el 100 % de los
2.080 registros** que analizamos:

```
codigoPromocion, costoProductoDolares, costoProducto, montoDolares, monto,
precioUnitarioDolares, cantidad, descuentoDolares, descuento,
porcentajeDescuento, ventaNetaDolares, ventaNeta, impuestoDolares, impuesto,
utilidadDolares, utilidad, tipoCambio
```

Estamos usando los equivalentes `*Origen`, que sí traen datos. **Consulta:** ¿los
campos sin sufijo y los `*Dolares` están previstos para multimoneda y hoy no se
pueblan? Si es así, conviene documentarlo; si no, quitarlos aclararía el
contrato.

Nota aparte: `porcentajeDescuento` viene nulo siempre, aunque `descuentoOrigen`
trae valor en el 95 % de las líneas.

### 4.2 Nombres de parámetro inconsistentes

`api/CxCcartera` usa nombres **sin** el prefijo `p` que emplean los demás:

```
api/transacciones?pautorizacion=…&pcod_empresa=102     ← con "p"
api/CxCcartera?autorizacion=…&empresa=102&fechaCorte=… ← sin "p"
```

Funciona, pero obliga a tratar ese endpoint como excepción. Unificarlo sería una
mejora sencilla.

### 4.3 Rutas sin `/api/`

En el documento que nos entregaron, dos endpoints omiten el segmento `/api/`:

```
insoftApi/trans_saldos_ccost       (endpoint 14)
insoftApi/pedidosImp/datosBackOrder (endpoint 16)
```

¿Es correcto o es un error de tipeo del documento? No los hemos probado.

### 4.4 Seguridad — HTTPS y credencial en la URL

Esto nos preocupa y lo planteamos con franqueza.

El servicio se publica por **HTTP sin cifrar** y la credencial viaja **en el query
string**:

```
http://65.21.134.52:7777/insoftApi/api/cliente?pautorizacion=0016630412971&…
```

Consecuencias concretas:

1. **Cualquiera en la red puede leer la credencial en claro**, incluido cualquier
   salto intermedio de internet.
2. Con esa credencial se accede a **la cartera completa de clientes, todas las
   ventas con sus costos y utilidades, y los estados financieros** de la empresa.
3. Las credenciales en el query string **quedan registradas** en los logs de
   acceso del servidor, en los proxys y en el historial de cualquier navegador
   que se use para probar.

Lo que pedimos, en orden de prioridad:

1. **Publicar el servicio por HTTPS.** Es lo más importante.
2. **Aceptar la credencial en una cabecera** (`Authorization: Bearer …`) en lugar
   del query string, para que no quede en los logs.
3. **Poder rotar la credencial** sin que implique un cambio coordinado.
4. Idealmente, **credenciales con alcance limitado**: para este CRM solo
   necesitamos lectura de facturas, productos y sucursales. No necesitamos —ni
   queremos— acceso a plan de cuentas ni a saldos contables.

Mientras siga en HTTP, nuestra credencial queda guardada solo en el servidor del
CRM y nunca se envía al navegador de los usuarios, pero eso no resuelve que viaje
en claro por la red.

---

## 5. Resumen

| # | Requerimiento | Prioridad | Sin esto… |
|---|---|:--:|---|
| 3.1 | Estado de la factura (`ANULADO`) | **Crítico** | Se puede autorizar una garantía sobre una factura anulada |
| 3.2 | Filtrar por número de documento | Alta | Cada búsqueda baja megabytes para encontrar una factura |
| 3.3 | Formato único de número | Alta | Los endpoints no se pueden cruzar sin normalizar a mano |
| 3.4 | Bodega y **número de serie** | Media | No se identifica la unidad concreta en garantía |
| 3.5 | Referencia y código anterior | Media | El cliente dicta un código que no encontramos |
| 3.6 | Paginación del catálogo | Baja | 5,4 MB por consulta |
| 4.4 | HTTPS y credencial en cabecera | **Crítico** | La credencial viaja en claro por internet |

**De todo lo anterior, dos puntos son los que de verdad pesan:** el **estado de
la factura** (3.1), porque hoy hay un riesgo económico concreto, y **HTTPS**
(4.4), por la exposición de la credencial.

---

## 6. Datos de contacto

Quedamos a disposición para aclarar cualquier punto o para probar las
ampliaciones en un entorno de pruebas antes de pasarlas a producción.

**Correo:** software@recursos-tecnologicos.com
