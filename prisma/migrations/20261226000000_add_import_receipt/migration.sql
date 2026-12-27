CREATE TABLE "ImportReceipt" (
    "userId" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "rowKey" TEXT NOT NULL,
    "requestDigest" TEXT NOT NULL,
    "outcome" JSONB NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ImportReceipt_pkey" PRIMARY KEY ("userId", "operationId", "rowKey"),
    CONSTRAINT "ImportReceipt_userId_fkey" FOREIGN KEY ("userId")
        REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ImportReceipt_expiresAt_idx" ON "ImportReceipt"("expiresAt");
