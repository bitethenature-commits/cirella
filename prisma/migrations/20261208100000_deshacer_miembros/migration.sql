-- Miembros: «Deshacer» el último tick verde (ha pagado) o la X (bloquear) de cada persona.
ALTER TABLE "Access" ADD COLUMN "undo" JSONB;
