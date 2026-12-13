-- Círculos de la luna: una foto en su página, encima de «Qué incluye» (solo de ese círculo; vacía, no sale nada).
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "pageImageUrl" TEXT;
