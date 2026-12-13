-- Representante en la UE (art. 27 RGPD) de una titular sin sede en la Unión: sale en el aviso legal y en la privacidad.
ALTER TABLE "Creator" ADD COLUMN IF NOT EXISTS "legalEuRep" TEXT;
