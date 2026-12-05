-- AlterTable
ALTER TABLE "AutomationSetting" ADD COLUMN     "lockedBy" TEXT,
ADD COLUMN     "lockedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "sourceCheckPending" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Property_sourceCheckPending_idx" ON "Property"("sourceCheckPending");
