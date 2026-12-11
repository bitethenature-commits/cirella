-- Lecturas y sesiones 1:1 fuera de la web (se piden por email): sin horario, sin fechas bloqueadas ni
-- especiales, y sin el margen, la antelación ni el horizonte de cada sesión.
DROP TABLE IF EXISTS "AvailabilityRule";
DROP TABLE IF EXISTS "BlockedDate";
DROP TABLE IF EXISTS "AvailabilityOverride";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "bufferMin";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "minNoticeHours";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "horizonDays";
