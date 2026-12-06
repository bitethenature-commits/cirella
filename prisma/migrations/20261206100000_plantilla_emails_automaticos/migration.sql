-- Plantilla (de la newsletter) con la que salen los emails automáticos: la general y la de cada email.
ALTER TABLE "Creator" ADD COLUMN "autoEmailTemplateId" TEXT;
ALTER TABLE "Automation" ADD COLUMN "templateId" TEXT;
