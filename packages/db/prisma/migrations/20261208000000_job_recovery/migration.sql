ALTER TYPE "JobStatus" ADD VALUE 'interrupted';

ALTER TABLE "FixAttempt"
  ADD COLUMN "publicationCommit" TEXT,
  ADD COLUMN "publicationBase" TEXT;
