-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('AGENTE', 'SUPERVISOR', 'ADMINISTRADOR', 'SUPERADMIN');

-- CreateEnum
CREATE TYPE "TipoNotificacion" AS ENUM ('TICKET_ESTANCADO', 'SLA_VENCIDO', 'TICKET_ASIGNADO', 'SISTEMA');

-- CreateEnum
CREATE TYPE "CanalNotificacion" AS ENUM ('APLICACION', 'CORREO');

-- CreateEnum
CREATE TYPE "EstadoTicket" AS ENUM ('ABIERTO', 'EN_PROGRESO', 'EN_ESPERA', 'RESUELTO', 'CERRADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "PrioridadTicket" AS ENUM ('BAJA', 'MEDIA', 'ALTA', 'CRITICA');

-- CreateEnum
CREATE TYPE "CanalOrigen" AS ENUM ('CORREO', 'TELEFONO', 'PRESENCIAL', 'PORTAL_WEB', 'CHAT');

-- CreateEnum
CREATE TYPE "AccionHistorial" AS ENUM ('CREACION', 'CAMBIO_ESTADO', 'CAMBIO_PRIORIDAD', 'REASIGNACION', 'COMENTARIO', 'ACTUALIZACION_DATOS', 'CIERRE', 'REAPERTURA');

-- CreateTable
CREATE TABLE "ciudades" (
    "id" UUID NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ciudades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sucursales" (
    "id" UUID NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "ciudad_id" UUID NOT NULL,
    "direccion" VARCHAR(300),
    "telefono" VARCHAR(30),
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sucursales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias_ticket" (
    "id" UUID NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "descripcion" VARCHAR(300),
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categorias_ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "politicas_sla" (
    "id" UUID NOT NULL,
    "prioridad" "PrioridadTicket" NOT NULL,
    "minutos_respuesta" INTEGER NOT NULL,
    "minutos_resolucion" INTEGER NOT NULL,
    "vigente_desde" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vigente_hasta" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "politicas_sla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "nombre_completo" VARCHAR(150) NOT NULL,
    "nombre_usuario" VARCHAR(60) NOT NULL,
    "correo" VARCHAR(180) NOT NULL,
    "clave_hash" VARCHAR(72) NOT NULL,
    "rol" "Rol" NOT NULL DEFAULT 'AGENTE',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ultimo_acceso" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones_usuario" (
    "id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "direccion_ip" VARCHAR(45),
    "agente_usuario" VARCHAR(300),
    "expira_en" TIMESTAMPTZ(3) NOT NULL,
    "revocada_en" TIMESTAMPTZ(3),
    "revocada_por_id" UUID,
    "ultima_actividad" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesiones_usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificaciones" (
    "id" UUID NOT NULL,
    "tipo" "TipoNotificacion" NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "usuario_id" UUID NOT NULL,
    "ticket_id" UUID,
    "leida_en" TIMESTAMPTZ(3),
    "correo_enviado_en" TIMESTAMPTZ(3),
    "correo_error" VARCHAR(500),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas_ticket" (
    "id" UUID NOT NULL,
    "tipo" "TipoNotificacion" NOT NULL,
    "ticket_id" UUID NOT NULL,
    "horas_al_emitir" INTEGER NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alertas_ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registros_auditoria" (
    "id" UUID NOT NULL,
    "metodo" VARCHAR(10) NOT NULL,
    "ruta" VARCHAR(300) NOT NULL,
    "entidad" VARCHAR(60) NOT NULL,
    "entidad_id" VARCHAR(60),
    "codigo_estado" INTEGER NOT NULL,
    "usuario_id" UUID,
    "correo_usuario" VARCHAR(180),
    "rol_usuario" "Rol",
    "direccion_ip" VARCHAR(45),
    "carga_util" JSONB,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clientes" (
    "id" UUID NOT NULL,
    "razon_social" VARCHAR(200) NOT NULL,
    "identificacion" VARCHAR(30),
    "correo" VARCHAR(180),
    "telefono" VARCHAR(30),
    "direccion" VARCHAR(300),
    "notas" TEXT,
    "ciudad_id" UUID,
    "sucursal_id" UUID,
    "ejecutivo_cuenta_id" UUID,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contactos" (
    "id" UUID NOT NULL,
    "nombre_completo" VARCHAR(150) NOT NULL,
    "cargo" VARCHAR(120),
    "correo" VARCHAR(180),
    "telefono" VARCHAR(30),
    "es_principal" BOOLEAN NOT NULL DEFAULT false,
    "cliente_id" UUID NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "contactos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" UUID NOT NULL,
    "folio" SERIAL NOT NULL,
    "codigo_seguimiento" VARCHAR(20) NOT NULL,
    "asunto" VARCHAR(200) NOT NULL,
    "descripcion" TEXT NOT NULL,
    "estado" "EstadoTicket" NOT NULL DEFAULT 'ABIERTO',
    "prioridad" "PrioridadTicket" NOT NULL DEFAULT 'MEDIA',
    "canal" "CanalOrigen" NOT NULL DEFAULT 'PORTAL_WEB',
    "categoria_id" UUID,
    "politica_sla_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "contacto_id" UUID,
    "agente_asignado_id" UUID,
    "creado_por_id" UUID NOT NULL,
    "primera_respuesta_en" TIMESTAMPTZ(3),
    "resuelto_en" TIMESTAMPTZ(3),
    "cerrado_en" TIMESTAMPTZ(3),
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comentarios_ticket" (
    "id" UUID NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "es_interno" BOOLEAN NOT NULL DEFAULT false,
    "ticket_id" UUID NOT NULL,
    "autor_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "comentarios_ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historial_ticket" (
    "id" UUID NOT NULL,
    "accion" "AccionHistorial" NOT NULL,
    "campo" VARCHAR(60),
    "valor_anterior" VARCHAR(255),
    "valor_nuevo" VARCHAR(255),
    "descripcion" VARCHAR(500),
    "ticket_id" UUID NOT NULL,
    "usuario_id" UUID,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historial_ticket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ciudades_nombre_key" ON "ciudades"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "sucursales_nombre_key" ON "sucursales"("nombre");

-- CreateIndex
CREATE INDEX "sucursales_ciudad_id_activa_idx" ON "sucursales"("ciudad_id", "activa");

-- CreateIndex
CREATE UNIQUE INDEX "categorias_ticket_nombre_key" ON "categorias_ticket"("nombre");

-- CreateIndex
CREATE INDEX "politicas_sla_prioridad_vigente_hasta_idx" ON "politicas_sla"("prioridad", "vigente_hasta");

-- CreateIndex
CREATE UNIQUE INDEX "politicas_sla_prioridad_vigente_desde_key" ON "politicas_sla"("prioridad", "vigente_desde");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_nombre_usuario_key" ON "usuarios"("nombre_usuario");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_correo_key" ON "usuarios"("correo");

-- CreateIndex
CREATE INDEX "usuarios_rol_activo_idx" ON "usuarios"("rol", "activo");

-- CreateIndex
CREATE INDEX "sesiones_usuario_usuario_id_revocada_en_idx" ON "sesiones_usuario"("usuario_id", "revocada_en");

-- CreateIndex
CREATE INDEX "sesiones_usuario_expira_en_idx" ON "sesiones_usuario"("expira_en");

-- CreateIndex
CREATE INDEX "notificaciones_usuario_id_leida_en_creado_en_idx" ON "notificaciones"("usuario_id", "leida_en", "creado_en");

-- CreateIndex
CREATE INDEX "notificaciones_ticket_id_idx" ON "notificaciones"("ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "alertas_ticket_ticket_id_tipo_key" ON "alertas_ticket"("ticket_id", "tipo");

-- CreateIndex
CREATE INDEX "registros_auditoria_creado_en_idx" ON "registros_auditoria"("creado_en");

-- CreateIndex
CREATE INDEX "registros_auditoria_usuario_id_creado_en_idx" ON "registros_auditoria"("usuario_id", "creado_en");

-- CreateIndex
CREATE INDEX "registros_auditoria_entidad_entidad_id_idx" ON "registros_auditoria"("entidad", "entidad_id");

-- CreateIndex
CREATE UNIQUE INDEX "clientes_identificacion_key" ON "clientes"("identificacion");

-- CreateIndex
CREATE INDEX "clientes_activo_razon_social_idx" ON "clientes"("activo", "razon_social");

-- CreateIndex
CREATE INDEX "clientes_ejecutivo_cuenta_id_idx" ON "clientes"("ejecutivo_cuenta_id");

-- CreateIndex
CREATE INDEX "clientes_ciudad_id_idx" ON "clientes"("ciudad_id");

-- CreateIndex
CREATE INDEX "clientes_sucursal_id_idx" ON "clientes"("sucursal_id");

-- CreateIndex
CREATE INDEX "contactos_cliente_id_activo_idx" ON "contactos"("cliente_id", "activo");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_folio_key" ON "tickets"("folio");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_codigo_seguimiento_key" ON "tickets"("codigo_seguimiento");

-- CreateIndex
CREATE INDEX "tickets_estado_prioridad_idx" ON "tickets"("estado", "prioridad");

-- CreateIndex
CREATE INDEX "tickets_agente_asignado_id_estado_idx" ON "tickets"("agente_asignado_id", "estado");

-- CreateIndex
CREATE INDEX "tickets_cliente_id_creado_en_idx" ON "tickets"("cliente_id", "creado_en");

-- CreateIndex
CREATE INDEX "tickets_creado_en_idx" ON "tickets"("creado_en");

-- CreateIndex
CREATE INDEX "tickets_categoria_id_idx" ON "tickets"("categoria_id");

-- CreateIndex
CREATE INDEX "tickets_politica_sla_id_idx" ON "tickets"("politica_sla_id");

-- CreateIndex
CREATE INDEX "tickets_resuelto_en_idx" ON "tickets"("resuelto_en");

-- CreateIndex
CREATE INDEX "comentarios_ticket_ticket_id_creado_en_idx" ON "comentarios_ticket"("ticket_id", "creado_en");

-- CreateIndex
CREATE INDEX "historial_ticket_ticket_id_creado_en_idx" ON "historial_ticket"("ticket_id", "creado_en");

-- AddForeignKey
ALTER TABLE "sucursales" ADD CONSTRAINT "sucursales_ciudad_id_fkey" FOREIGN KEY ("ciudad_id") REFERENCES "ciudades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_usuario" ADD CONSTRAINT "sesiones_usuario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones" ADD CONSTRAINT "notificaciones_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_ticket" ADD CONSTRAINT "alertas_ticket_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registros_auditoria" ADD CONSTRAINT "registros_auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_ciudad_id_fkey" FOREIGN KEY ("ciudad_id") REFERENCES "ciudades"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_sucursal_id_fkey" FOREIGN KEY ("sucursal_id") REFERENCES "sucursales"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_ejecutivo_cuenta_id_fkey" FOREIGN KEY ("ejecutivo_cuenta_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "categorias_ticket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_politica_sla_id_fkey" FOREIGN KEY ("politica_sla_id") REFERENCES "politicas_sla"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_contacto_id_fkey" FOREIGN KEY ("contacto_id") REFERENCES "contactos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_agente_asignado_id_fkey" FOREIGN KEY ("agente_asignado_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentarios_ticket" ADD CONSTRAINT "comentarios_ticket_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentarios_ticket" ADD CONSTRAINT "comentarios_ticket_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_ticket" ADD CONSTRAINT "historial_ticket_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_ticket" ADD CONSTRAINT "historial_ticket_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
