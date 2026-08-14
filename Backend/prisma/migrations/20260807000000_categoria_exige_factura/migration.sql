-- ---------------------------------------------------------------------------
-- La categoria decide si el ticket exige partir de una factura del ERP.
--
-- Un mantenimiento o una garantia se hacen sobre algo que se vendio: sin la
-- factura no se sabe que equipo es ni si sigue cubierto. Una consulta o una
-- capacitacion no nacen de una venta.
--
-- Se crea con DEFAULT false para que las categorias ya existentes conserven el
-- comportamiento actual: activar la exigencia es una decision explicita de
-- operacion, no un efecto de desplegar esta migracion.
-- ---------------------------------------------------------------------------

ALTER TABLE "categorias_ticket"
  ADD COLUMN "exige_factura" BOOLEAN NOT NULL DEFAULT false;
