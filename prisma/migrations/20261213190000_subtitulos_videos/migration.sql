CREATE TABLE IF NOT EXISTS "VideoCaption" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "videoKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "lang" TEXT,
    "jobId" TEXT,
    "cues" JSONB,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VideoCaption_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "VideoCaption_videoKey_key" ON "VideoCaption"("videoKey");
CREATE INDEX IF NOT EXISTS "VideoCaption_status_nextAt_idx" ON "VideoCaption"("status", "nextAt");
CREATE INDEX IF NOT EXISTS "VideoCaption_creatorId_idx" ON "VideoCaption"("creatorId");
ALTER TABLE "VideoCaption" DROP CONSTRAINT IF EXISTS "VideoCaption_creatorId_fkey";
ALTER TABLE "VideoCaption" ADD CONSTRAINT "VideoCaption_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Creator"("id") ON DELETE CASCADE ON UPDATE CASCADE;
