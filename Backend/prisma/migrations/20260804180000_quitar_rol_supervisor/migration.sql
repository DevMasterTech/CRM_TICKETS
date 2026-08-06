-- ---------------------------------------------------------------------------
-- Se elimina el rol SUPERVISOR: no aportaba una frontera de permisos real
-- entre AGENTE y ADMINISTRADOR (ambos terminaban con el mismo acceso en la
-- practica). El sistema queda con tres roles: AGENTE (crea clientes y
-- tickets, opera los suyos), ADMINISTRADOR (ve y reasigna todo, recibe las
-- alertas) y SUPERADMIN (gobierna el sistema, no opera tickets).
--
-- Ningun usuario tenia este rol al momento de la migracion (se verifico antes
-- de aplicarla), asi que no hace falta reasignar filas.
-- ---------------------------------------------------------------------------

BEGIN;
CREATE TYPE "Rol_new" AS ENUM ('AGENTE', 'ADMINISTRADOR', 'SUPERADMIN');
ALTER TABLE "public"."usuarios" ALTER COLUMN "rol" DROP DEFAULT;
ALTER TABLE "usuarios" ALTER COLUMN "rol" TYPE "Rol_new" USING ("rol"::text::"Rol_new");
ALTER TABLE "registros_auditoria" ALTER COLUMN "rol_usuario" TYPE "Rol_new" USING ("rol_usuario"::text::"Rol_new");
ALTER TYPE "Rol" RENAME TO "Rol_old";
ALTER TYPE "Rol_new" RENAME TO "Rol";
DROP TYPE "public"."Rol_old";
ALTER TABLE "usuarios" ALTER COLUMN "rol" SET DEFAULT 'AGENTE';
COMMIT;
