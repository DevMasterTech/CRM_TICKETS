-- ---------------------------------------------------------------------------
-- Items de factura reportados en un ticket.
--
-- Une el ticket con lo que se le facturo al cliente en el ERP. No se copia la
-- factura completa: el ERP es la fuente de verdad. Solo se guarda lo necesario
-- para saber sobre que producto se reclama, y ademas la descripcion, cantidad y
-- precio DEL MOMENTO de la venta.
--
-- Esos tres se copian a proposito, no se leen del ERP al mostrar el ticket:
--   * El precio y la descripcion del catalogo cambian; un ticket de hace meses
--     debe seguir mostrando lo que se facturo entonces.
--   * Si el ERP no responde, el ticket se sigue viendo completo.
--
-- No hay clave foranea hacia el ERP porque no puede haberla: la referencia la
-- sostiene el numero de factura, que es inmutable.
-- ---------------------------------------------------------------------------

CREATE TABLE "items_factura_ticket" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "numero_factura" VARCHAR(40) NOT NULL,
    "numero_factura_normalizado" VARCHAR(40) NOT NULL,
    "fecha_factura" DATE NOT NULL,
    "codigo_producto" VARCHAR(60) NOT NULL,
    "descripcion_producto" VARCHAR(300) NOT NULL,
    "cantidad" DECIMAL(14,4) NOT NULL,
    "precio_unitario" DECIMAL(14,4) NOT NULL,
    "cantidad_afectada" DECIMAL(14,4) NOT NULL,
    "detalle_problema" VARCHAR(1000),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "items_factura_ticket_pkey" PRIMARY KEY ("id")
);

-- Borrar el ticket se lleva sus items reportados: sin el ticket no significan
-- nada. La factura en el ERP no se toca, por supuesto.
ALTER TABLE "items_factura_ticket"
  ADD CONSTRAINT "items_factura_ticket_ticket_id_fkey"
  FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Un mismo producto de una misma factura no se reporta dos veces en el mismo
-- ticket: si fallan mas unidades se ajusta `cantidad_afectada`. La restriccion
-- usa el numero NORMALIZADO porque el ERP entrega el mismo documento con dos
-- formatos (001-200-512 y 001-200-000000512) segun el endpoint, y sin esto la
-- misma linea entraria dos veces.
CREATE UNIQUE INDEX "items_factura_ticket_ticket_id_numero_factura_normalizado_codigo_producto_key"
  ON "items_factura_ticket" ("ticket_id", "numero_factura_normalizado", "codigo_producto");

CREATE INDEX "items_factura_ticket_ticket_id_idx"
  ON "items_factura_ticket" ("ticket_id");

-- Sostiene la consulta "que tickets hay sobre esta factura".
CREATE INDEX "items_factura_ticket_numero_factura_normalizado_idx"
  ON "items_factura_ticket" ("numero_factura_normalizado");

-- Sostiene "que tickets hay sobre este producto", util para detectar un lote
-- defectuoso: el mismo codigo repitiendose en varios clientes.
CREATE INDEX "items_factura_ticket_codigo_producto_idx"
  ON "items_factura_ticket" ("codigo_producto");
