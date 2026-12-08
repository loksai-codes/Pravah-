ALTER TABLE "Scan" ADD COLUMN "interruptedAt" TIMESTAMP(3);

ALTER TABLE "FixAttempt"
  ADD COLUMN "publicationCommit" TEXT,
  ADD COLUMN "publicationBase" TEXT,
  ADD COLUMN "interruptedAt" TIMESTAMP(3),
  ADD COLUMN "pushGrantExpiresAt" TIMESTAMP(3),
  ADD COLUMN "publicationLeaseUntil" TIMESTAMP(3),
  ADD COLUMN "publicationGeneration" INTEGER NOT NULL DEFAULT 0;
