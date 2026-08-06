-- ---------------------------------------------------------------------------
-- Plazos de SLA fijados a mano.
--
-- Hasta ahora los vencimientos se derivaban siempre de la politica de SLA
-- vigente segun la prioridad. Ahora quien registra el ticket puede fijarlos, y
-- cuando lo hace su valor MANDA sobre el calculo.
--
-- Esto no contradice la regla de no almacenar atributos derivados: un plazo
-- escrito por una persona no se deriva de nada, es un hecho decidido, igual que
-- `resuelto_en` es un hecho observado. Lo que sigue sin almacenarse es el
-- RESULTADO del calculo (si vencio, cuanto falta), que se deriva en la vista.
--
-- Nulo significa "usar el plazo de la politica", que es el comportamiento
-- anterior. Por eso las columnas son nullable y no hace falta rellenar el
-- historico.
-- ---------------------------------------------------------------------------

ALTER TABLE "tickets"
  ADD COLUMN "vencimiento_respuesta_manual"  TIMESTAMPTZ(3),
  ADD COLUMN "vencimiento_resolucion_manual" TIMESTAMPTZ(3);

-- Se rehace la vista para que respete el plazo manual cuando exista.
-- COALESCE elige el manual y, si es nulo, cae al derivado de la politica.
DROP VIEW IF EXISTS "vista_sla_ticket";

CREATE VIEW "vista_sla_ticket" AS
WITH plazos AS (
  SELECT
    t."id",
    t."estado",
    t."creado_en",
    t."primera_respuesta_en",
    t."resuelto_en",
    -- El plazo efectivo: el manual si lo hay, si no el de la politica.
    COALESCE(
      t."vencimiento_respuesta_manual",
      t."creado_en" + (p."minutos_respuesta" * INTERVAL '1 minute')
    ) AS "vencimiento_respuesta",
    COALESCE(
      t."vencimiento_resolucion_manual",
      t."creado_en" + (p."minutos_resolucion" * INTERVAL '1 minute')
    ) AS "vencimiento_resolucion",
    -- Se expone si el plazo lo fijo una persona: la interfaz lo indica para que
    -- no se confunda con el calculado.
    (t."vencimiento_respuesta_manual" IS NOT NULL
      OR t."vencimiento_resolucion_manual" IS NOT NULL) AS "plazo_manual"
  FROM "tickets" t
  INNER JOIN "politicas_sla" p ON p."id" = t."politica_sla_id"
)
SELECT
  "id" AS "ticket_id",

  "vencimiento_respuesta",
  "vencimiento_resolucion",
  "plazo_manual",

  -- Minutos consumidos hasta la primera respuesta y hasta la resolucion.
  CASE
    WHEN "primera_respuesta_en" IS NOT NULL
    THEN EXTRACT(EPOCH FROM ("primera_respuesta_en" - "creado_en")) / 60.0
  END AS "minutos_primera_respuesta",

  CASE
    WHEN "resuelto_en" IS NOT NULL
    THEN EXTRACT(EPOCH FROM ("resuelto_en" - "creado_en")) / 60.0
  END AS "minutos_resolucion_real",

  -- Incumplimiento de la primera respuesta: si ya respondio, se compara contra
  -- el plazo; si no, se compara el plazo contra el momento actual.
  CASE
    WHEN "primera_respuesta_en" IS NOT NULL
      THEN "primera_respuesta_en" > "vencimiento_respuesta"
    WHEN "estado" IN ('RESUELTO', 'CERRADO', 'CANCELADO')
      -- Cerrado sin haber respondido nunca: el plazo se incumplio.
      THEN true
    ELSE NOW() > "vencimiento_respuesta"
  END AS "respuesta_incumplida",

  -- Incumplimiento de la resolucion. Los cancelados no cuentan: no llegaron a
  -- requerir solucion y penalizarlos distorsionaria la metrica.
  CASE
    WHEN "estado" = 'CANCELADO' THEN false
    WHEN "resuelto_en" IS NOT NULL
      THEN "resuelto_en" > "vencimiento_resolucion"
    ELSE NOW() > "vencimiento_resolucion"
  END AS "sla_incumplido",

  -- Minutos restantes para vencer la resolucion. Negativo si ya vencio. Nulo
  -- cuando el ticket ya no esta activo.
  CASE
    WHEN "estado" IN ('ABIERTO', 'EN_PROGRESO', 'EN_ESPERA')
    THEN EXTRACT(EPOCH FROM ("vencimiento_resolucion" - NOW())) / 60.0
  END AS "minutos_restantes",

  -- En riesgo: activo y a menos de 60 minutos de vencer (o ya vencido).
  CASE
    WHEN "estado" IN ('ABIERTO', 'EN_PROGRESO', 'EN_ESPERA')
    THEN "vencimiento_resolucion" <= NOW() + INTERVAL '60 minutes'
    ELSE false
  END AS "sla_en_riesgo"

FROM plazos;

COMMENT ON VIEW "vista_sla_ticket" IS
  'Atributos de SLA derivados de tickets y politicas_sla. El plazo manual del ticket manda sobre el de la politica. No se almacenan para no violar la 3FN con dependencias transitivas.';
