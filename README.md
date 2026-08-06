# CRM

Sistema interno de gestión de clientes, contactos, tickets de soporte y reportes.

**Stack completo en Docker**: PostgreSQL + API NestJS + interfaz React, comunicándose
entre sí. Base de datos ACID normalizada hasta la **tercera forma normal**, arquitectura
MVC en capas y principios **SOLID**.

---

## Puesta en marcha

Requisitos: **solo Docker Desktop**. No hace falta Node instalado.

### Un solo comando (Windows)

```powershell
.\levantar.ps1
```

Abre **<http://localhost:8080>** y entra con `ADM102` / `g102hjk`.

El script se encarga de todo lo que antes había que recordar:

1. Comprueba que Docker esté instalado **y corriendo** (no solo instalado: si el
   motor está apagado avisa en lugar de fallar con un error críptico).
2. Crea el `.env` a partir de `.env.example` la primera vez y le genera un
   **secreto JWT aleatorio real**. Dejar el de ejemplo sería tanto como no tener
   secreto: cualquiera que lea el repositorio podría firmar tokens válidos.
3. Construye y levanta los tres servicios.
4. Espera a que la aplicación **responda de verdad**, no solo a que los
   contenedores arranquen, y recién entonces imprime la dirección y las cuentas.

Otras opciones:

```powershell
.\levantar.ps1 -Reconstruir   # rehace las imágenes sin cache
.\levantar.ps1 -Detener       # detiene todo, los datos se conservan
.\levantar.ps1 -Borrar        # detiene y BORRA la base (pide confirmación)
```

### A mano (cualquier sistema)

```bash
cp .env.example .env
# Genera un secreto real y pégalo en JWT_SECRETO:
#   openssl rand -base64 48
# Si lo dejas vacío, docker compose se niega a arrancar.

docker compose up -d --build
```

No hace falta un tercer paso: la API **aplica sus migraciones y siembra las
cuentas al arrancar**.

### Por qué la semilla corre al arrancar

Antes había que ejecutar `npm run semilla` a mano después de levantar. Se
olvidaba, y el resultado era una base con el esquema perfecto y **ninguna cuenta
con la que entrar** — que se veía como "el login no funciona".

Ahora el contenedor hace tres cosas en orden antes de servir peticiones:

```sh
npx prisma migrate deploy                              # 1. esquema
node dist-scripts/prisma/semilla.js --solo-si-vacio     # 2. cuentas y catálogos
node dist/main.js                                      # 3. la API
```

El `--solo-si-vacio` es lo que hace que esto sea seguro. La semilla usa `upsert`,
que reescribe nombre, correo y rol de las tres cuentas base; sin esa guarda,
**reiniciar el contenedor desharía** cualquier cambio hecho después desde la
aplicación. Con ella, si ya hay cuentas no toca nada y lo dice en el registro.

Los scripts de mantenimiento se compilan a JavaScript en la imagen
(`dist-scripts/`) porque `ts-node` es dependencia de desarrollo y no llega a
producción.

### Credenciales

Se entra con el **nombre de usuario o el correo**, indistintamente y sin
distinguir mayúsculas.

| Usuario | Contraseña | Rol | Qué puede hacer |
|---|---|---|---|
| `ADM102` | `g102hjk` | SUPERADMIN | Todo: sesiones, auditoría, forzar cierres y reaperturas |
| `SGN102` | `sgn102` | ADMINISTRADOR | Ve todos los tickets y **recibe las alertas** en `software@recursos-tecnologicos.com` |
| `UYA102` | `uya102` | AGENTE (soporte) | Solo los tickets que tiene asignados. Cuenta de UYANA VALENCIA DIEGO ANDRES |

El **usuario** se acepta en cualquier caja (`SGN102`, `sgn102`, `Sgn102`); la
**contraseña distingue mayúsculas**. Son dos criterios distintos a propósito: el
usuario es un identificador y escribirlo en otra caja es un desliz de tecleo,
mientras que aceptar variantes de caja en la contraseña reduciría su fuerza sin
que el usuario lo sepa.

### La base arranca en cero

`npm run semilla` carga **solo lo imprescindible**: las tres cuentas y los
catálogos (ciudades, sucursales, categorías y políticas de SLA). Cero clientes,
cero contactos, cero tickets — lista para trabajar con datos reales.

Los catálogos sí se cargan porque sin ellos no se puede registrar un cliente ni
un ticket.

```bash
npm run semilla        # cuentas y catálogos, operación en cero
npm run semilla:demo   # además, clientes, contactos y tickets de ejemplo
npm run limpiar        # vacía la operación conservando cuentas y catálogos
```

Con `semilla:demo` se agregan también las cuentas `LMENDOZA` (administrador),
`CRUIZ` y `ATORRES` (soporte), con clave `Demo.Temporal2026`, para que los
reportes y las reasignaciones tengan con qué probarse.

Dentro de Docker, los mismos scripts se ejecutan así:

```bash
docker compose exec backend node dist-scripts/prisma/semilla.js
docker compose exec backend node dist-scripts/prisma/semilla.js --demo
docker compose exec backend node dist-scripts/prisma/limpiar.js
```

## Mensajes de error: qué ve el usuario cuando algo falla

Un panel interno se usa con la red de la oficina, y esa red se cae. La regla
aquí es que **ningún fallo llegue a la pantalla sin traducir**: `fetch` lanza un
`TypeError` seco cuando no alcanza el servidor, y mostrarlo tal cual pondría
"Failed to fetch" delante de alguien que solo quería guardar un cliente.

Todo pasa por un único punto (`Front/src/servicios/cliente-api.ts`), que
distingue los casos porque **la acción del usuario es distinta en cada uno**:

| Situación | Mensaje | Por qué se separa |
|---|---|---|
| Sin internet (`navigator.onLine` en false) | «Sin conexión a internet. Revisa tu red y vuelve a intentarlo.» | El problema es del lado del usuario: puede arreglarlo |
| API apagada o reiniciándose (502/503/504) | «El servidor no está respondiendo. Puede estar reiniciándose; espera un momento.» | No hay nada que el usuario pueda hacer salvo esperar |
| Sin respuesta en 20 s | «El servidor tardó demasiado en responder.» | Sin límite, el cargador giraría para siempre |
| Error interno (5xx) | «El servidor tuvo un problema… avisa al administrador.» | Es un fallo del sistema, hay que reportarlo |
| Validación (4xx) | El mensaje de la API, campo por campo | El usuario corrige el dato y sigue |

`navigator.onLine` solo se usa para **descartar**, nunca para afirmar que hay
red: en `false` el sistema operativo confirma que no hay conexión, pero en `true`
no garantiza salida a internet. De ahí que los dos casos convivan.

Cuando se pierde la red aparece además una **franja roja fija arriba** por
encima de todo, incluidos los modales. Sin ella, la única señal serían pantallas
fallando de una en una, y cada error parecería un problema distinto.

**Cerrar sesión funciona igual sin servidor**: se avisa a la API para que revoque
la sesión, pero si esa llamada falla el token local se borra de todas formas. El
usuario pidió salir y debe salir; quedar encerrado dentro por un fallo de red
sería peor que no revocar el token en el servidor.

Los mensajes del backend viajan en español con acentos correctos; los
identificadores del código y los campos de la API siguen sin tildes, que es lo
que espera el contrato JSON.

> **Aviso sobre las contraseñas.** Las tres contraseñas reales no cumplen la
> política que aplica la API al **crear o cambiar** credenciales (mínimo 10
> caracteres, con mayúscula, minúscula y dígito). Sirven para entrar porque el
> acceso solo comprueba que la contraseña coincida, no su fuerza —validarla al
> entrar impediría el acceso a cuentas creadas bajo una política anterior—, pero
> intentar reproducir cualquiera de estas cuentas desde `POST /usuarios` será
> rechazado. Conviene cambiarlas desde el sistema por otras que sí la cumplan.

### Login por usuario o por correo

`buscarPorIdentificador` resuelve ambos con una sola consulta: el formulario
tiene un único campo y el usuario no debería tener que declarar si lo que
escribió es un usuario o un correo. La unicidad de `nombreUsuario` se comprueba
sin distinguir mayúsculas, porque `SGN102` y `sgn102` servirían igual para
entrar y admitir ambos crearía dos cuentas alcanzables con el mismo dato.

---

## Portal público: el cliente consulta su ticket sin cuenta

En **<http://localhost:8080/seguimiento>** el cliente escribe un código y ve en
qué va su solicitud: el estado, la línea de tiempo del avance y los mensajes del
equipo. No necesita cuenta ni contraseña. Hay un enlace desde la pantalla de
acceso.

### Por qué no se consulta con el folio

El folio es una **secuencia**: 1, 2, 3… Si el portal aceptara `TCK-000042`,
cualquiera podría recorrer del 1 al 10.000 y leer los datos de todos los tickets:
razón social del cliente, descripción del problema, nombre del agente.

Por eso cada ticket lleva un **`codigoSeguimiento` aleatorio** de 8 caracteres,
sin relación con el folio ni con la fecha. Verificado: `/seguimiento/1`,
`/seguimiento/TCK-000001` y `/seguimiento` (listado) devuelven 404.

El alfabeto excluye los caracteres que se confunden al dictarlos por teléfono
—`0` y `O`, `1`, `I` y `L`—, y quedan 31 símbolos: 31⁸ ≈ 852.000 millones de
combinaciones. Se genera con `randomInt` de `node:crypto` y no con
`Math.random()`, cuya secuencia es predecible a partir de unas cuantas salidas.

### Las tres medidas que lo sostienen

1. **Código aleatorio**, no el folio.
2. **Límite de 20 consultas por minuto** por IP. Verificado con 25 intentos al
   azar: 0 aciertos y 12 bloqueados por el limitador.
3. **Lista blanca de campos** (`TicketPublico`), no lista negra. La consulta
   selecciona campo por campo, así que una columna sensible agregada en el futuro
   no aparece sola en la respuesta pública.

### Qué NO sale por el canal público

Verificado buscando cada término en la respuesta real:

| Fuera de la respuesta | Por qué |
|---|---|
| Notas internas (`esInterno = true`) | El filtro va en el `WHERE`: no salen de la base |
| Ficha e identificación fiscal del cliente | No es lo que vino a consultar |
| Identificadores internos (UUID de cliente, agente, política) | No le sirven y revelan la estructura |
| `slaIncumplido` | El **plazo comprometido sí** se muestra, porque es una promesa hecha al cliente; el incumplimiento es información de gestión interna |
| Ediciones de datos del historial | Solo se expone el avance del **estado**, que es lo que se pregunta |
| La marca `[FORZADO por superadministrador]` | Al cliente no le aporta saber que se saltó una validación |

El código se muestra en la ficha interna del ticket con un botón que **copia el
enlace completo**, listo para pegarlo en un correo o un mensaje.

---

## Imagen de marca y animación de entrada

Se usan las **imágenes entregadas por la empresa** (`Fotos/`), no reproducciones
dibujadas a mano: el ticket es la identidad de la marca y redibujarlo solo daría
una copia aproximada.

### Cómo se les quitó el fondo

Los originales son JPEG con fondo gris plano (`247,247,247`) y **sin
transparencia**, así que el ticket aparecía dentro de un recuadro claro que
cortaba contra el fondo de la página. Un script los convirtió a PNG recortados y
con fondo transparente (`Front/src/recursos/*.png`).

La clave está en **cómo se distingue el fondo del ticket**:

- El fondo y la sombra son **grises**: sus canales rojo, verde y azul son casi
  iguales.
- El talón del ticket es **crema** (`235,234,218`): su canal azul está 17 puntos
  por debajo del rojo.

Por eso el criterio es la **saturación** y no el brillo. Separar por brillo
confundiría el talón crema con la sombra clara y le abriría agujeros. Además el
relleno avanza **desde los bordes hacia dentro**, así que las zonas claras del
interior del ticket (el logotipo blanco) quedan intactas por construcción.

El umbral de brillo se fijó en 196 tras mirar el resultado: con un valor más alto
la sombra del original quedaba semitransparente pero seguía siendo *clara*, y
sobre el fondo oscuro se leía como un halo blanquecino alrededor del ticket.

### Pantalla de acceso: ticket quieto

El ticket aparece **estático**, sin animación. El usuario viene a escribir sus
credenciales y una imagen en movimiento al lado le roba la atención del
formulario. Verificado: 0 animaciones activas en esa pantalla.

Los campos **no llevan texto de ejemplo**. Un usuario real escrito ahí lo estaría
publicando a cualquiera que abra la pantalla de acceso.

### Al entrar al sistema: animación de 3,2 s, una sola vez

| Tramo | Qué ocurre |
|---|---|
| 0.00 – 0.85 s | El par de tickets entra desde abajo con rebote y una luz lo recorre |
| 0.85 – 1.60 s | Se desvanece mientras las partículas se dispersan |
| 1.60 – 2.55 s | Los cinco iconos se revelan de izquierda a derecha |
| 2.55 – 3.20 s | Los iconos se apagan y el ticket se rearma con un destello |

Aparece tras autenticarse y cede el paso al tablero por sí sola (~3,9 s en total,
medido). **No se repite** al volver a `/ingresar` estando ya dentro.

Decisiones detrás:

- **Se reproduce una vez, no en bucle.** Un bucle detrás de una transición daría
  a entender que la carga se quedó colgada. `animation-fill-mode: forwards`
  conserva el último fotograma; sin él el ticket desaparecería de golpe justo
  antes del tablero.
- **Cumple una función, no solo decora.** Marca el límite entre "estaba fuera" y
  "ya estoy dentro", y cubre el tiempo que el tablero tarda en pedir sus datos.
  La barra de avance comunica que el sistema está trabajando.
- **Solo `transform`, `opacity` y `clip-path`.** Son las propiedades que el
  navegador compone en la GPU sin recalcular el diseño. Animar `width` o `top`
  provocaría *reflows* y saltos en cada fotograma.
- **Los iconos se revelan con un barrido**, no trazo a trazo. Al ser mapas de
  bits no se puede trazar línea a línea como en un SVG; el barrido con
  `clip-path` da la misma lectura de "se están dibujando" y conserva intacto el
  original.
- **Mismo fondo que la pantalla de acceso.** Al llevar el fondo recortado, las
  imágenes se apoyan sobre el degradado sin recuadro alguno, y la transición se
  lee como continuación del acceso y no como otra pantalla.
- **`prefers-reduced-motion`.** Quien pidió menos movimiento ve el ticket ya
  armado y la transición avanza igual: nadie queda atascado esperando.

### Barra lateral fija

La barra lateral está fijada a la ventana y no acompaña al desplazamiento, así
que **«Cerrar sesión» queda siempre visible abajo a la izquierda**. Antes, en una
página larga, había que bajar hasta el final para encontrarlo. Verificado: tras
desplazar 3000 px el botón sigue a la vista.

### Comandos habituales

```bash
docker compose ps                    # Estado de los contenedores
docker compose logs -f backend       # Registros de la API
docker compose restart backend       # Reiniciar la API
docker compose down                  # Detener (los datos sobreviven)
docker compose down -v               # Detener y BORRAR los datos
```

---

## Cómo se comunican los tres servicios

```
                    Navegador
                        │
                        │ http://localhost:8080
                        ▼
        ┌───────────────────────────────┐
        │  frontend (nginx)             │   ← único puerto publicado
        │                               │
        │   /       → React compilado   │
        │   /api/   → proxy al backend  │
        └───────────────┬───────────────┘
                        │ red interna de Docker
                        ▼
        ┌───────────────────────────────┐
        │  backend (NestJS)  :3000      │   ← no expuesto al exterior
        └───────────────┬───────────────┘
                        │
                        ▼
        ┌───────────────────────────────┐
        │  base_datos (PostgreSQL 16)   │   ← no expuesto (salvo para inspección)
        └───────────────────────────────┘
```

Decisiones detrás de este diseño:

- **Un solo origen.** El navegador ve la interfaz en `/` y la API en `/api`, ambas en
  `localhost:8080`. No hay peticiones cruzadas, así que **no hay CORS que configurar**
  y el código del cliente usa rutas relativas idénticas en desarrollo y producción.
- **Backend y base de datos sin puertos publicados.** Nadie los alcanza desde fuera de
  la red de Docker. Menos superficie expuesta y una sola puerta que vigilar.
- **Arranque ordenado por salud, no por suerte.** `depends_on: condition: service_healthy`
  hace que la API espere a que PostgreSQL acepte conexiones, y nginx a que la API
  responda. Sin esto, las primeras peticiones darían 502 y la API fallaría al conectarse.
- **Migraciones al arrancar.** El backend ejecuta `prisma migrate deploy` antes de servir
  tráfico. Es idempotente: si ya están aplicadas, no hace nada.

---

## Roles y permisos

Tres roles jerárquicos: **SUPERADMIN > ADMINISTRADOR > AGENTE**. Cada uno hereda
los permisos de los inferiores.

En la interfaz, AGENTE se muestra como **«Soporte»**, que es el nombre con el que
se conoce el área dentro de la empresa. El valor interno del enum sigue siendo
`AGENTE`: renombrarlo en la base obligaría a una migración por un cambio que es
solo de etiqueta.

| Capacidad | Soporte (AGENTE) | ADMINISTRADOR | SUPERADMIN |
|---|:--:|:--:|:--:|
| **Crear clientes y contactos** | ✓ | ✓ | ✓ |
| **Crear tickets** | ✓ | ✓ | ✓ |
| Operar sus tickets asignados | ✓ | ✓ | ✓ |
| Ver **todos** los tickets | | ✓ | ✓ |
| Reasignar tickets a otras personas | | ✓ | ✓ |
| Editar y dar de baja clientes | | ✓ | ✓ |
| Reportes de rendimiento del equipo | | ✓ | ✓ |
| **Alertas de tickets estancados (correo)** | | ✓ | ✓ |
| **Alta y baja de usuarios** | | ✓ | ✓ |
| Editar los catálogos (ciudades y sucursales) | | ✓ | ✓ |
| **Ver y revocar sesiones** | | | ✓ |
| **Consultar la bitácora de auditoría** | | | ✓ |
| **Forzar transiciones de estado** | | | ✓ |
| **Editar un ticket ya cerrado** | | | ✓ |
| Disparar la vigilancia a mano | | | ✓ |

### Por qué se eliminó el cuarto rol

Había un SUPERVISOR entre AGENTE y ADMINISTRADOR que **no marcaba ninguna
frontera real**: en la práctica terminaba con el mismo acceso que el
administrador, así que era un nivel más que mantener en los guardias, en las
pruebas y en la cabeza de quien configura las cuentas, sin distinguir nada.

Los tres que quedan sí responden a funciones distintas: **quien atiende**, **quien
supervisa y recibe las alertas**, y **quien audita el sistema**.

### Por qué SUPERADMIN está separado de ADMINISTRADOR

El administrador **participa en la operación**: ve todos los tickets, recibe las
alertas y gestiona usuarios. El superadministrador **gobierna el sistema** y no
atiende tickets: por eso concentra las capacidades que auditan o corrigen el
trabajo de los demás.

La consecuencia práctica está en la auditoría: la bitácora registra también las
acciones de los administradores, así que darles acceso a revisarla debilitaría su
propósito. **Quien es auditado no gobierna la auditoría.**

Nótese que `puedeForzar()` comprueba el rol de forma **explícita** y no mediante
la jerarquía de niveles. Forzar una transición es una capacidad excepcional y debe
leerse como tal en el código, no deducirse de que SUPERADMIN "es más que"
ADMINISTRADOR.

---

## Notificaciones y vigilancia de tickets

### Alerta de tickets estancados

Un proceso programado revisa periódicamente los tickets **sin cerrar** cuya
antigüedad supera el umbral configurado y avisa a **ADMINISTRADOR y SUPERADMIN**
por dos canales:

1. **Dentro de la aplicación** — siempre. Aparecen en la campana de avisos.
2. **Por correo (Gmail)** — solo si `CORREO_HABILITADO=true`.

El correo incluye todas las especificaciones que pediste: folio, asunto,
**tiempo abierto**, estado, prioridad, cliente, contacto, categoría, agente
asignado (o `SIN ASIGNAR`), fecha de creación, plazo de resolución, si el SLA está
vencido, la descripción completa y un enlace directo al ticket.

```bash
# .env
HORAS_TICKET_ESTANCADO=24      # umbral en horas
MINUTOS_REVISION_TICKETS=15    # cada cuánto se revisa
URL_APLICACION=http://localhost:8080
```

**Interpretación del umbral:** "abierto por más de 24 horas" se implementó como
*cualquier ticket sin cerrar* (estados `ABIERTO`, `EN_PROGRESO`, `EN_ESPERA`) con
más de 24 h de antigüedad. Si lo que querías era solo los que nadie ha tomado
todavía (estado `ABIERTO`), se cambia la lista de estados en la consulta de
`buscarTicketsEstancadosSinAlertar`.

#### Se avisa una sola vez

Cada alerta emitida se anota en `alertas_ticket`, con una restricción única
`[ticketId, tipo]`. Ejecutar la vigilancia cada quince minutos **no** genera
correos repetidos. Verificado: primera ronda detecta 1 ticket y crea 2 avisos;
segunda y tercera ronda detectan 0.

La alerta se anota **antes** de enviar los correos. Si el envío falla o el proceso
muere a medias, se prefiere perder un correo (queda el aviso en la aplicación y el
error registrado en la notificación) antes que inundar la bandeja en la siguiente
ronda.

### Configurar Gmail

Gmail exige una **contraseña de aplicación**; la contraseña normal de la cuenta no
funciona con SMTP desde que Google retiró el acceso de "aplicaciones menos seguras".

1. Activa la verificación en dos pasos en la cuenta de Google.
2. Entra en <https://myaccount.google.com/apppasswords>
3. Genera una contraseña para "Correo" y pégala en `CORREO_CLAVE`.

```bash
CORREO_HABILITADO=true
CORREO_HOST=smtp.gmail.com
CORREO_PUERTO=587
CORREO_USUARIO=tu.cuenta@gmail.com
CORREO_CLAVE=contrasena_de_aplicacion_de_16_caracteres
CORREO_REMITENTE="CRM de Tickets <tu.cuenta@gmail.com>"
```

Gmail limita el envío a unos 500 correos al día. Para volúmenes mayores conviene
un servicio transaccional (Resend, SendGrid, Amazon SES): `ServicioCorreo` es una
interfaz, así que basta escribir otro adaptador y cambiar una línea en el módulo.

Si `CORREO_HABILITADO=true` pero faltan credenciales, el canal se desactiva con un
aviso en el arranque en lugar de fallar en cada envío. **Las notificaciones dentro
de la aplicación funcionan siempre**, con correo o sin él.

---

## Gobierno del sistema (SUPERADMIN)

### Sesiones y revocación real de tokens

Un JWT es autocontenido: el servidor no guarda estado, y por eso un token emitido
**no se puede invalidar** antes de que caduque. La solución aquí:

1. Cada inicio de sesión crea una fila en `sesiones_usuario`.
2. Su identificador viaja en el token como `jti`.
3. La estrategia JWT comprueba en **cada petición** que esa sesión siga vigente.

Así el superadministrador puede expulsar a alguien de inmediato. Verificado: se
revoca la sesión de un administrador y **el mismo token** pasa de 200 a 401 en la
petición siguiente, con el mensaje "Tu sesión fue cerrada".

El panel muestra usuario, rol, navegador, IP, última actividad y expiración. Se
puede revocar una sesión concreta o **todas las de un usuario** (para cuando se
sospecha que sus credenciales quedaron expuestas). No se permite revocar la sesión
con la que se está trabajando: dejaría al superadministrador fuera en mitad de la
tarea.

### Bitácora de auditoría

`historial_ticket` audita el ciclo de vida de un ticket. `registros_auditoria`
audita **el sistema entero**: quién creó un cliente, quién desactivó un usuario,
quién revocó una sesión. Son dos alcances distintos y mezclarlos obligaría a
consultar movimientos de clientes filtrando por una columna de ticket nula.

- Solo se auditan **POST, PATCH, PUT y DELETE**. Registrar las lecturas
  multiplicaría el volumen por veinte sin aportar nada.
- **También se registran los intentos rechazados** (403, 409), que es justamente
  lo que interesa revisar en una auditoría.
- Se conservan el **correo y el rol del momento**: si el usuario cambia de rol más
  tarde, el registro sigue reflejando con qué autoridad actuó.
- Solo admite inserción. No hay endpoints de escritura ni de borrado.

**Las credenciales se depuran antes de guardar.** Los campos cuyo nombre contiene
`clave`, `password`, `token`, `secreto` o `authorization` se sustituyen por
`[omitido]`. Sin esto, la bitácora guardaría en claro la contraseña de cada alta de
usuario y se convertiría en el mayor agujero de seguridad del sistema. Verificado:
tras crear un usuario, la carga registrada es
`{"rol":"AGENTE","clave":"[omitido]","correo":"...","nombreCompleto":"..."}`.

### Forzar transiciones

El superadministrador puede saltarse la máquina de estados con `forzar: true`:
reabrir un ticket cancelado, cerrar uno sin agente asignado, o editar uno ya
cerrado. Queda marcado en el historial como
`[FORZADO por superadministrador] <motivo>` — sin esa marca, el historial mostraría
una transición imposible sin explicación.

Verificado: un ADMINISTRADOR recibe 403 al intentar forzar y 409 al intentar la
transición inválida por la vía normal; el SUPERADMIN la ejecuta y el historial la
registra como forzada.

---

## Base de datos

### Por qué PostgreSQL

Se pidió una base estable, de consumo contenido y con garantías ACID reales.

- **ACID completo** vía WAL y MVCC. En `docker-compose.yml` se dejan `fsync=on`,
  `synchronous_commit=on` y `full_page_writes=on` de forma **explícita**: son
  precisamente los parámetros que se relajan para ganar velocidad a costa de la
  durabilidad, y aquí no se tocan.
- **Consumo acotado**: `shared_buffers=128MB`, `work_mem=4MB`, `max_connections=50`,
  con un límite de 512 MB en el contenedor.
- **MVCC**: los lectores no bloquean a los escritores, así que un reporte pesado no
  congela la operación de los agentes.

Alternativas descartadas:

- **SQLite** — es ACID y consume casi nada, pero serializa las escrituras. Con varios
  agentes trabajando a la vez aparece contención de bloqueos.
- **MongoDB** — los datos son netamente relacionales (cliente → contacto → ticket →
  historial) y sus transacciones multi-documento exigen *replica set*: más
  infraestructura para obtener menos garantías.

### Normalización hasta 3FN

**1FN — atomicidad.** Todo atributo contiene un único valor. Un cliente con varios
contactos usa la tabla `contactos`, no una columna con nombres separados por comas.

**2FN — sin dependencias parciales.** Toda clave primaria es un único atributo (UUID),
de modo que no puede existir una dependencia sobre parte de la clave.

**3FN — ningún atributo no clave depende de otro atributo no clave.** Se corrigieron
tres violaciones concretas:

| Violación | Problema | Solución |
|---|---|---|
| `clientes.ciudad` (texto libre) | "Guayaquil", "guayaquil" y "Guayaquíl" contaban como tres ciudades distintas en los reportes. | Tabla **`ciudades`**; el cliente referencia `ciudad_id`. |
| `tickets.categoria` (texto libre) | Renombrar una categoría exigía actualizar N filas (anomalía de actualización), y las variantes de escritura fragmentaban los reportes. | Tabla **`categorias_ticket`** con `categoria_id` como clave foránea. |
| `tickets.vencimiento_*` y `sla_incumplido` | Derivados de `creado_en` y de la política de SLA: `PK → prioridad → minutos → vencimiento` es una dependencia transitiva. Almacenarlos permitía que el valor guardado y el real difirieran. | **`politicas_sla` versionada** + `politica_sla_id` en el ticket. Los plazos **no se almacenan**: se calculan. |

#### Atributos derivados: se calculan, no se guardan

Los valores de SLA se obtienen de dos implementaciones que comparten las mismas reglas:

- **`vista_sla_ticket`** (vista SQL) — para filtrar, ordenar y agregar en reportes.
- **`CalculadorSla`** (clase de dominio pura) — al devolver un ticket concreto por la API.

Ambas parten de los mismos datos base, así que no pueden discrepar. Verificado: el
filtro `slaIncumplido=true` de la vista devuelve exactamente los mismos tickets que
marca el calculador en memoria.

#### Versionado de la política de SLA

Un ticket **referencia** la versión de política vigente cuando se creó, en lugar de
copiar sus plazos. Sin versionado habría que elegir entre duplicar los minutos en cada
ticket (redundancia) o falsear el histórico al cambiar la política. La clave foránea
resuelve ambos problemas: el ticket conserva las reglas con las que nació, sin duplicar
un solo dato.

#### Restricciones que el esquema declarativo no expresa

Van en una migración SQL propia, porque son garantías de la base y no del servicio:

```sql
-- Un cliente no puede tener dos contactos principales activos.
CREATE UNIQUE INDEX contactos_un_principal_por_cliente
  ON contactos (cliente_id) WHERE es_principal = true AND activo = true;

-- Solo una versión vigente de política de SLA por prioridad.
CREATE UNIQUE INDEX politicas_sla_una_vigente_por_prioridad
  ON politicas_sla (prioridad) WHERE vigente_hasta IS NULL;
```

Ambos verificados: un `INSERT` directo por SQL que intenta violarlos es rechazado por
PostgreSQL, no solo por la capa de servicio.

### Ubicación: ciudad y sucursal, no país

La empresa opera **solo en Ecuador**, así que no hay tabla de países: guardarlo en
cada ciudad sería repetir el mismo valor en todas las filas sin aportar nada.

**La sucursal es una tabla aparte y no un campo de la ciudad**, porque una ciudad
puede tener varias: Quito tiene `QUITO MATRIZ`, `CARAPUNGO` y `QUITO SUR`.
Modelarla como atributo obligaría a duplicar Quito tres veces.

El cliente guarda **ciudad y sucursal por separado**, y una no se deduce de la
otra: un cliente de Milagro puede ser atendido desde Guayaquil. En el formulario,
elegir la ciudad filtra las sucursales como ayuda, pero no impide escoger otra.

Las 15 sucursales cargadas son las reales, tomadas de la página pública de la
empresa. La dirección y el teléfono de cada una quedan vacíos —en la web se cargan
al pulsar el mapa y no están en el código de la página— y se completan desde el
sistema.

### Modelo de datos

```
ciudades ──< sucursales ──< clientes ──< contactos
     └───────────────────────┘
                            │            │
                            └──< tickets >┘
                                  │  │
              categorias_ticket ──┘  ├──< comentarios_ticket
                politicas_sla ───────┤──< historial_ticket    (solo inserción)
                                     ├──< notificaciones
                                     └──< alertas_ticket      (idempotencia)

  usuarios ─── asignado / creador / ejecutivo de cuenta
     │
     ├──< sesiones_usuario     (revocación de tokens vía jti)
     ├──< notificaciones
     └──< registros_auditoria  (solo inserción)

  vista_sla_ticket   (derivada: plazos, incumplimiento, riesgo)
```

### Transacciones ACID: dónde y por qué

`PrismaServicio.enTransaccion()` envuelve lo que debe ser atómico:

| Operación | Qué se agrupa | Riesgo si no fuera atómico |
|---|---|---|
| Crear ticket | Ticket + entrada `CREACION` | Un ticket sin registro de origen |
| Cambiar estado / prioridad / asignar | Ticket + entradas de historial | Auditoría incompleta: el cambio existe pero nadie sabe quién lo hizo |
| Agregar comentario | Comentario + sello de primera respuesta + historial | Métrica de SLA calculada sobre el comentario equivocado |
| Marcar contacto principal | Desmarcar el anterior + marcar el nuevo | Dos contactos principales a la vez |
| Listados paginados | `findMany` + `count` | Un total que no corresponde a las filas devueltas |

Integridad referencial declarada en el esquema:

- **`Restrict`** donde perder el padre corrompería el historial (autor de un ticket,
  autor de un comentario, política de SLA de un ticket).
- **`SetNull`** en las asignaciones: dar de baja a un agente deja sus tickets sin
  responsable, no los destruye.
- **`Cascade`** solo en lo que no tiene sentido sin su padre (comentarios e historial).

La API **no expone borrado físico**: usuarios, clientes y contactos se dan de baja
lógicamente (`activo` / `eliminado_en`) para que el histórico conserve su contexto.

---

## Arquitectura

```
Backend/src/
├── main.ts                    Arranque: CORS, helmet, ValidationPipe, Swagger
├── app.modulo.ts              Ensamblado y políticas transversales
│
├── comun/                     Infraestructura compartida
│   ├── configuracion/         Único lugar que lee process.env
│   ├── dto/                   PaginacionDto, ResultadoPaginado
│   ├── excepciones/           Errores de dominio, sin dependencia de HTTP
│   ├── filtros/               Traducción error → respuesta HTTP
│   ├── interceptores/         Formato uniforme de respuesta
│   └── prisma/                Único punto de contacto con la base
│
└── modulos/
    ├── salud/                 Healthcheck del contenedor
    ├── autenticacion/         JWT, guardias, decoradores
    ├── usuarios/
    ├── catalogos/             Países, ciudades, categorías, políticas de SLA
    ├── clientes/
    ├── contactos/
    ├── tickets/
    └── reportes/

Front/src/
├── main.tsx                   Punto de entrada
├── App.tsx                    Rutas y protección por rol
├── servicios/cliente-api.ts   Único módulo que llama a fetch
├── contexto/                  Estado de sesión
├── ganchos/                   usarConsulta: cargando/error/datos
├── componentes/               Presentación reutilizable
├── paginas/                   Login, tablero, tickets, clientes, equipo
├── tipos/api.ts               Contratos de la API, escritos a mano
└── utilidades/formato.ts      Formato y paleta de gráficas
```

Cada módulo de negocio del backend repite la misma estructura:

```
modulo/
├── dominio/            Contratos (puertos) y reglas puras
├── infraestructura/    Implementaciones concretas (adaptadores)
├── dto/                Entrada validada
├── modulo.controlador.ts   HTTP: recibe, delega, responde
├── modulo.servicio.ts      Reglas de negocio y orquestación
└── modulo.modulo.ts        Enlaza cada contrato con su implementación
```

### MVC en este proyecto

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| **Modelo** | `schema.prisma` + `dominio/` + `infraestructura/` | Datos y reglas |
| **Vista** | React (`Front/`) + respuestas JSON + Swagger | Presentación |
| **Controlador** | `*.controlador.ts` | Traducir HTTP ↔ casos de uso |

Se añade una **capa de servicio** entre controlador y modelo. Sin ella, la lógica de
negocio termina repartida entre controladores gordos y modelos anémicos.

---

## SOLID: dónde se aplica cada principio

**S — Responsabilidad única.** El controlador solo habla HTTP; el servicio contiene las
reglas; el repositorio solo persiste. Las reglas complejas viven en clases propias:
`MaquinaEstadosTicket` decide las transiciones válidas, `CalculadorSla` los plazos,
`PoliticaAccesoTicket` quién puede tocar cada registro. `FiltroExcepcionesGlobal` es el
único que convierte errores en códigos HTTP.

**O — Abierto/cerrado.** `ServicioHash` es una interfaz: migrar de bcrypt a argon2 es
escribir una clase nueva y cambiar una línea en el módulo. Las políticas de SLA se
versionan en base de datos, así que ajustar plazos no requiere desplegar código.

**L — Sustitución de Liskov.** Los repositorios Prisma y los dobles en memoria de las
pruebas cumplen el mismo contrato: `usuarios.servicio.spec.ts` intercambia uno por otro
sin que el servicio lo note.

**I — Segregación de interfaces.** No hay un `IRepositorio` genérico: cada puerto declara
solo lo que su dominio usa. Las consultas analíticas están en `ReportesRepositorio`,
separado de `TicketRepositorio`, porque leer para operar y leer para medir son
necesidades distintas.

**D — Inversión de dependencias.** Los servicios se inyectan con tokens
(`TICKET_REPOSITORIO`, `CATALOGOS_REPOSITORIO`, `SERVICIO_HASH`), nunca con clases
concretas. Cambiar de ORM implica escribir un adaptador nuevo y reemplazarlo en el
módulo; los servicios quedan intactos.

---

## Ciclo de vida del ticket

```
ABIERTO ──> EN_PROGRESO <──> EN_ESPERA
   │             │                │
   │             └──> RESUELTO ──> CERRADO
   │                     │            │
   │                     └── reapertura ──> EN_PROGRESO
   └──> CANCELADO  (terminal)
```

`CANCELADO` es terminal; un ticket cerrado se reabre hacia `EN_PROGRESO` y nunca vuelve
a `ABIERTO`, para no distorsionar las métricas.

**Plazos de SLA** (política inicial, editable en `politicas_sla`):

| Prioridad | Primera respuesta | Resolución |
|---|---|---|
| CRÍTICA | 30 min | 4 h |
| ALTA | 2 h | 8 h |
| MEDIA | 8 h | 24 h |
| BAJA | 24 h | 72 h |

El cálculo es de **horario continuo (24/7)**: `EN_ESPERA` no detiene el reloj. Para
pausarlo en horario laboral habría que extender `CalculadorSla` y la vista SQL.

---

## Seguridad

- **API cerrada por defecto**: `JwtAuthGuardia` es global y abrir una ruta exige el
  decorador `@Publico()`. Lo contrario —proteger endpoint por endpoint— deja agujeros al
  olvidar un decorador.
- **RBAC jerárquico**: SUPERADMIN > ADMINISTRADOR > AGENTE. Los guardias resuelven el
  acceso al endpoint; `PoliticaAccesoTicket` resuelve el acceso al registro concreto (un
  agente solo opera sus tickets y los libres).
- **La interfaz no autoriza, solo acomoda.** Ocultar un menú es comodidad visual; quien
  conozca la URL recibe un 403 del backend igualmente.
- **Contraseñas** con bcrypt, 12 rondas configurables. El hash nunca sale de la capa de
  servicio.
- **Sin enumeración de usuarios**: un correo inexistente se compara igual contra un hash
  ficticio, para que el tiempo de respuesta no delate qué correos existen.
- **Revocación inmediata**: la estrategia JWT relee el usuario en cada petición, así una
  baja o un cambio de rol surte efecto sin esperar a que expire el token.
- **Límite de peticiones**: 120/min general, 5/min en el inicio de sesión.
- **`whitelist` + `forbidNonWhitelisted`**: cualquier campo no declarado en el DTO hace
  fallar la petición, evitando que se inyecten campos como `rol` o `activo`.
- **helmet**, cabeceras de seguridad en nginx y CORS restringido a lista blanca.
- **Contenedores sin privilegios**: el backend corre como usuario `node`, no como root.

---

## Endpoints

Todos bajo `/api/v1`. Respuesta uniforme: `{ exito, datos, meta? }` en éxito y
`{ exito: false, codigo, mensaje, detalles?, ruta, marcaTiempo }` en error.

Documentación interactiva (Swagger) en `/api/v1/documentacion` cuando `ENTORNO=desarrollo`.

| Método | Ruta | Rol |
|---|---|---|
| GET | `/salud` | Público |
| POST | `/autenticacion/iniciar-sesion` | Público (acepta usuario o correo) |
| GET | `/autenticacion/perfil` | Autenticado |
| GET | `/seguimiento/:codigo` | **Público** (consulta del cliente) |
| GET | `/catalogos/ciudades`, `/catalogos/sucursales`, `/catalogos/categorias`, `/catalogos/politicas-sla` | Autenticado |
| POST | `/catalogos/ciudades`, `/catalogos/sucursales`, `/catalogos/categorias` | ADMINISTRADOR |
| POST · GET · PATCH · DELETE | `/usuarios` | ADMINISTRADOR+ |
| PATCH | `/usuarios/mi-clave` | Autenticado |
| GET | `/clientes`, `/clientes/:id` | Autenticado |
| POST | `/clientes` | Cualquier rol · PATCH: ADMINISTRADOR+ |
| DELETE | `/clientes/:id` | ADMINISTRADOR |
| POST · GET · PATCH | `/contactos` | Autenticado |
| PATCH | `/contactos/:id/principal` | Autenticado |
| DELETE | `/contactos/:id` | ADMINISTRADOR+ |
| POST · GET | `/tickets` | Autenticado |
| GET | `/tickets/:id`, `/tickets/folio/:folio` | Autenticado |
| PATCH | `/tickets/:id`, `/tickets/:id/estado`, `/tickets/:id/asignar` | Autenticado |
| POST · GET | `/tickets/:id/comentarios` | Autenticado |
| GET | `/tickets/:id/historial` | Autenticado |
| GET | `/reportes/tablero`, `/reportes/resumen` | Autenticado (el agente ve solo lo suyo) |
| GET | `/reportes/agentes`, `/reportes/clientes` | ADMINISTRADOR+ |
| POST | `/autenticacion/cerrar-sesion` | Autenticado (revoca el token) |
| GET | `/notificaciones`, `/notificaciones/sin-leer` | Autenticado (solo las propias) |
| PATCH | `/notificaciones/:id/leer`, `/notificaciones/leer-todas` | Autenticado |
| POST | `/notificaciones/vigilar` | **SUPERADMIN** (dispara la vigilancia) |
| GET | `/sesiones` | **SUPERADMIN** |
| DELETE | `/sesiones/:id`, `/sesiones/usuario/:usuarioId` | **SUPERADMIN** |
| POST | `/sesiones/purgar` | **SUPERADMIN** |
| GET | `/auditoria`, `/auditoria/resumen` | **SUPERADMIN** |

Filtros de `/tickets`: `busqueda`, `estado`, `prioridad`, `clienteId`, `categoriaId`,
`agenteAsignadoId`, `sinAsignar`, `slaIncumplido`, `desde`, `hasta`, más paginación y
ordenamiento.

Las agregaciones se resuelven en SQL (`GROUP BY`, `FILTER`, `generate_series`), nunca
trayendo filas a memoria para contarlas en JavaScript.

---

## Interfaz

- **Login** con sesión persistente y revalidación del token al arrancar.
- **Tablero** con indicadores de SLA, serie temporal de creados/resueltos y
  distribuciones por estado, prioridad y categoría.
- **Tickets**: listado con seis filtros, ficha con SLA derivado, comentarios (públicos
  e internos), historial de auditoría, cambio de estado limitado a las transiciones
  válidas y asignación según rol.
- **Clientes**: listado con filtro por país, ficha con contactos y tickets.
- **Equipo**: usuarios y rendimiento comparado de agentes.

Las gráficas usan una paleta **validada** contra la superficie de las tarjetas: banda de
luminosidad, piso de croma, separación para daltonismo (protan/deuterán/tritán) y
contraste. La prioridad usa una rampa de un solo tono claro→oscuro porque es una
dimensión **ordenada**; las series temporales usan dos tonos categóricos con ΔE 24.7 en
protanopía. Los conteos diarios se dibujan con líneas rectas y no curvas, para no sugerir
valores intermedios que no existen.

---

## Desarrollo sin Docker

```bash
# Solo la base de datos en contenedor
docker compose up -d base_datos

# Backend
cd Backend
npm install
npm approve-scripts bcrypt        # módulo nativo, debe compilarse
npm run prisma:migrar
npm run semilla
npm run desarrollo                # http://localhost:3000/api/v1

# Frontend (otra terminal)
cd Front
npm install
npm approve-scripts esbuild
npm run desarrollo                # http://localhost:5173
```

Vite hace de proxy hacia `localhost:3000`, igual que nginx en producción.

**Nota sobre el puerto de PostgreSQL:** el contenedor se publica en el **55432**, no en
el 5432. Es habitual tener una o varias instalaciones locales de PostgreSQL ocupando
5432 y 5433; en ese caso las conexiones desde el host llegarían al Postgres local y
fallaría la autenticación. Si el 55432 también estuviera ocupado, cambia
`POSTGRES_PUERTO` **y** el puerto de `DATABASE_URL` en `.env`.

### Comandos del backend

```bash
npm run desarrollo       # Modo desarrollo con recarga
npm run construir        # Compilar a dist/
npm run prueba           # 53 pruebas unitarias
npm run prisma:migrar    # Crear y aplicar una migración
npm run prisma:estudio   # Explorador visual de la base
npm run semilla          # Cuentas y catalogos, operacion en cero (idempotente)
npm run semilla:demo     # Ademas, clientes y tickets de ejemplo
npm run limpiar          # Vacia la operacion, conserva cuentas y catalogos
```

---

## Verificación realizada

- **83 pruebas unitarias** del dominio, sin base de datos ni framework: máquina de
  estados, cálculo de SLA, política de acceso, traducción error → código HTTP y
  servicio de usuarios con dobles en memoria.
- **Notificaciones y vigilancia**: detecta el ticket de 31 h y crea 2 avisos
  (administrador + superadministrador); las rondas segunda y tercera detectan 0,
  confirmando la idempotencia.
- **Revocación de sesiones**: el mismo token pasa de 200 a 401 tras revocarlo; no se
  permite revocar la sesión propia (409).
- **Auditoría**: las contraseñas se guardan como `[omitido]`; los rechazos quedan
  registrados con su código real (403, 409), no como 500.
- **Poderes de SUPERADMIN**: un administrador recibe 403 al forzar; el
  superadministrador reabre un ticket cerrado y el historial lo marca como forzado.
- **RBAC del nuevo rol**: un administrador recibe 403 en `/sesiones`, `/auditoria` y
  `/notificaciones/vigilar`.
- **API end-to-end** contra PostgreSQL real: SLA derivado, transiciones inválidas
  rechazadas con 409, RBAC (un agente recibe 403 al intentar escalar privilegios),
  primera respuesta sellada por el comentario público y no por la nota interna,
  consistencia ticket ↔ historial.
- **Restricciones de base**: los índices únicos parciales rechazan un `INSERT` directo
  por SQL, no solo las peticiones de la API.
- **Coherencia de los derivados**: la vista SQL y el calculador en memoria marcan
  exactamente los mismos tickets como vencidos.
- **Interfaz en el navegador**: recorrido completo por las seis vistas sin un solo error
  de consola, y ciclo de escritura verificado (crear ticket → comentar → cambiar estado →
  auditar en el historial) atravesando nginx, la API y la base.
