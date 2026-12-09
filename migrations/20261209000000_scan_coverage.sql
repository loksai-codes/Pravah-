ALTER TABLE "Scan" ADD COLUMN "coverage" JSONB, ADD COLUMN "graphTruncated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "FixAttempt" ADD COLUMN "failureCode" TEXT, ADD COLUMN "reviewReason" TEXT,
  ADD COLUMN "behaviourVerified" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "WebhookDelivery" (
    "id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "WebhookDelivery_receivedAt_idx" ON "WebhookDelivery"("receivedAt");
ALTER TABLE public."WebhookDelivery" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public."WebhookDelivery" FROM PUBLIC, anon, authenticated, service_role;
