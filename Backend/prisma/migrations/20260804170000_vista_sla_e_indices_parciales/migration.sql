-- ---------------------------------------------------------------------------
-- Objetos que el esquema declarativo de Prisma no puede expresar:
--   1. Indices unicos parciales (con clausula WHERE).
--   2. Una vista para los atributos derivados de SLA.
-- ---------------------------------------------------------------------------


-- ===========================================================================
-- 1. Indices unicos parciales
-- ===========================================================================

-- Un cliente no puede tener dos contactos principales activos a la vez.
-- Sin este indice la regla viviria solo en el servicio, y cualquier escritura
-- concurrente o un script directo podria dejar la ficha del cliente ambigua.
-- Es parcial porque `es_principal = false` puede repetirse sin limite.
CREATE UNIQUE INDEX "contactos_un_principal_por_cliente"
  ON "contactos" ("cliente_id")
  WHERE "es_principal" = true AND "activo" = true;

-- Solo puede existir una version vigente de la politica de SLA por prioridad.
-- Las versiones historicas (con vigente_hasta informado) no se limitan.
CREATE UNIQUE INDEX "politicas_sla_una_vigente_por_prioridad"
  ON "politicas_sla" ("prioridad")
  WHERE "vigente_hasta" IS NULL;


-- ===========================================================================
-- 2. Vista de atributos derivados de SLA
--
-- Los vencimientos y el incumplimiento NO se almacenan en `tickets`: son
-- consecuencia de `creado_en` y de la politica referenciada. Guardarlos seria
-- una dependencia transitiva (violacion de 3FN) y permitiria que el valor
-- almacenado se desincronizara del real.
--
-- La vista los calcula bajo demanda y es el unico lugar donde se define esa
-- aritmetica, de modo que la API y los reportes no pueden discrepar.
-- ===========================================================================

CREATE VIEW "vista_sla_ticket" AS
SELECT
  t."id" AS "ticket_id",

  -- Plazos derivados de la politica vigente al crear el ticket.
  t."creado_en" + (p."minutos_respuesta" * INTERVAL '1 minute')  AS "vencimiento_respuesta",
  t."creado_en" + (p."minutos_resolucion" * INTERVAL '1 minute') AS "vencimiento_resolucion",

  -- Minutos consumidos hasta la primera respuesta y hasta la resolucion.
  CASE
    WHEN t."primera_respuesta_en" IS NOT NULL
    THEN EXTRACT(EPOCH FROM (t."primera_respuesta_en" - t."creado_en")) / 60.0
  END AS "minutos_primera_respuesta",

  CASE
    WHEN t."resuelto_en" IS NOT NULL
    THEN EXTRACT(EPOCH FROM (t."resuelto_en" - t."creado_en")) / 60.0
  END AS "minutos_resolucion_real",

  -- Incumplimiento de la primera respuesta: si ya respondio, se compara contra
  -- el plazo; si no, se compara el plazo contra el momento actual.
  CASE
    WHEN t."primera_respuesta_en" IS NOT NULL
      THEN t."primera_respuesta_en" > t."creado_en" + (p."minutos_respuesta" * INTERVAL '1 minute')
    WHEN t."estado" IN ('RESUELTO', 'CERRADO', 'CANCELADO')
      -- Cerrado sin haber respondido nunca: el plazo se incumplio.
      THEN true
    ELSE NOW() > t."creado_en" + (p."minutos_respuesta" * INTERVAL '1 minute')
  END AS "respuesta_incumplida",

  -- Incumplimiento de la resolucion. Los cancelados no cuentan: no llegaron a
  -- requerir solucion y penalizarlos distorsionaria la metrica.
  CASE
    WHEN t."estado" = 'CANCELADO' THEN false
    WHEN t."resuelto_en" IS NOT NULL
      THEN t."resuelto_en" > t."creado_en" + (p."minutos_resolucion" * INTERVAL '1 minute')
    ELSE NOW() > t."creado_en" + (p."minutos_resolucion" * INTERVAL '1 minute')
  END AS "sla_incumplido",

  -- Minutos restantes para vencer el plazo de resolucion. Negativo si ya
  -- vencio. Nulo cuando el ticket ya no esta activo.
  CASE
    WHEN t."estado" IN ('ABIERTO', 'EN_PROGRESO', 'EN_ESPERA')
    THEN EXTRACT(
           EPOCH FROM (
             t."creado_en" + (p."minutos_resolucion" * INTERVAL '1 minute') - NOW()
           )
         ) / 60.0
  END AS "minutos_restantes",

  -- En riesgo: activo y a menos de 60 minutos de vencer (o ya vencido).
  CASE
    WHEN t."estado" IN ('ABIERTO', 'EN_PROGRESO', 'EN_ESPERA')
    THEN t."creado_en" + (p."minutos_resolucion" * INTERVAL '1 minute')
         <= NOW() + INTERVAL '60 minutes'
    ELSE false
  END AS "sla_en_riesgo"

FROM "tickets" t
INNER JOIN "politicas_sla" p ON p."id" = t."politica_sla_id";


COMMENT ON VIEW "vista_sla_ticket" IS
  'Atributos de SLA derivados de tickets y politicas_sla. No se almacenan en la tabla para no violar la 3FN con dependencias transitivas.';
