-- Papelera de Personas: lo borrado se guarda tal cual hasta recuperarlo o vaciar la papelera (lib/trash.ts).
CREATE TABLE IF NOT EXISTS "TrashItem" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "email" TEXT,
    "detail" TEXT,
    "data" JSONB NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TrashItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "TrashItem_creatorId_deletedAt_idx" ON "TrashItem"("creatorId", "deletedAt");
ALTER TABLE "TrashItem" ADD CONSTRAINT "TrashItem_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Creator"("id") ON DELETE CASCADE ON UPDATE CASCADE;
