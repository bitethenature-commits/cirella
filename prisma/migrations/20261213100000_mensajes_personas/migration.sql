-- Las cartas de «Escríbeme»: también se guardan para verlas en Personas › Mensajes.
CREATE TABLE IF NOT EXISTS "ContactMessage" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "page" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ContactMessage_creatorId_readAt_createdAt_idx" ON "ContactMessage"("creatorId", "readAt", "createdAt");
CREATE INDEX IF NOT EXISTS "ContactMessage_creatorId_email_idx" ON "ContactMessage"("creatorId", "email");
ALTER TABLE "ContactMessage" ADD CONSTRAINT "ContactMessage_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Creator"("id") ON DELETE CASCADE ON UPDATE CASCADE;
