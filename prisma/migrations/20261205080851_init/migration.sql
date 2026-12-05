-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OPERATOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "SourceCode" AS ENUM ('ATBB', 'ITANDI');

-- CreateEnum
CREATE TYPE "ConnectionStatus" AS ENUM ('CONNECTED', 'DISCONNECTED', 'ERROR');

-- CreateEnum
CREATE TYPE "RecruitmentStatus" AS ENUM ('AVAILABLE', 'UNDER_REVIEW', 'ENDED', 'CONTRACTED', 'DELISTED', 'DELETED');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'PREPARING', 'PUBLISHING', 'PUBLISHED', 'UPDATE_PENDING', 'UPDATING', 'DEACTIVATE_PENDING', 'DEACTIVATED', 'ERROR');

-- CreateEnum
CREATE TYPE "PropertyHistoryEvent" AS ENUM ('CREATED', 'COLLECTED', 'UPDATED', 'STATUS_CHANGED', 'EDITED', 'MERGED', 'AVAILABILITY_CHECKED');

-- CreateEnum
CREATE TYPE "ChangeUpdateStatus" AS ENUM ('PENDING', 'UPDATING', 'APPLIED', 'NOT_PUBLISHED', 'FAILED');

-- CreateEnum
CREATE TYPE "DuplicateConfidence" AS ENUM ('EXACT', 'HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "DuplicateStatus" AS ENUM ('PENDING', 'MERGED', 'NOT_DUPLICATE');

-- CreateEnum
CREATE TYPE "ListingAction" AS ENUM ('GENERATE', 'EDIT', 'PUBLISH', 'UPDATE', 'DEACTIVATE', 'DELETE', 'REPUBLISH', 'STATUS_SYNC', 'ERROR');

-- CreateEnum
CREATE TYPE "JobType" AS ENUM ('COLLECT_ATBB', 'COLLECT_ITANDI', 'DETECT_DUPLICATES', 'MONITOR_AVAILABILITY', 'DETECT_CHANGES', 'GENERATE_CONTENT', 'PUBLISH_LISTINGS', 'UPDATE_LISTINGS', 'DEACTIVATE_LISTINGS', 'RETRY_ERRORS');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "JobTrigger" AS ENUM ('MANUAL', 'SCHEDULE', 'CHAIN', 'RETRY', 'SYSTEM');

-- CreateEnum
CREATE TYPE "TriggerMode" AS ENUM ('INTERVAL', 'AFTER_COLLECTION');

-- CreateEnum
CREATE TYPE "OperationType" AS ENUM ('COLLECTION', 'NORMALIZATION', 'DUPLICATE_DETECTION', 'AI_GENERATION', 'PUBLISHING', 'MONITORING', 'PROPERTY_UPDATE', 'DEACTIVATION', 'JOB', 'AUTH', 'SETTINGS');

-- CreateEnum
CREATE TYPE "LogStatus" AS ENUM ('SUCCESS', 'FAILURE', 'WARNING', 'INFO');

-- CreateEnum
CREATE TYPE "RetryStatus" AS ENUM ('PENDING', 'RETRYING', 'RESOLVED', 'FAILED', 'NOT_RETRYABLE');

-- CreateEnum
CREATE TYPE "DemoSourceStatus" AS ENUM ('ACTIVE', 'ENDED', 'CONTRACTED', 'DELISTED', 'DELETED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'OPERATOR',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertySource" (
    "id" UUID NOT NULL,
    "code" "SourceCode" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "connectionStatus" "ConnectionStatus" NOT NULL DEFAULT 'DISCONNECTED',
    "lastSyncAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastError" TEXT,
    "totalCollected" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertySource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CollectionRun" (
    "id" UUID NOT NULL,
    "sourceId" UUID NOT NULL,
    "jobId" UUID,
    "status" "JobStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "fetchedCount" INTEGER NOT NULL DEFAULT 0,
    "createdCount" INTEGER NOT NULL DEFAULT 0,
    "updatedCount" INTEGER NOT NULL DEFAULT 0,
    "unchangedCount" INTEGER NOT NULL DEFAULT 0,
    "changeCount" INTEGER NOT NULL DEFAULT 0,
    "missingCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCandidates" INTEGER NOT NULL DEFAULT 0,
    "message" TEXT,

    CONSTRAINT "CollectionRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Property" (
    "id" UUID NOT NULL,
    "displayId" SERIAL NOT NULL,
    "sourceId" UUID NOT NULL,
    "sourceCode" "SourceCode" NOT NULL,
    "sourcePropertyId" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "managementCode" TEXT,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "normalizedAddress" TEXT NOT NULL,
    "prefecture" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "rent" INTEGER NOT NULL,
    "managementFee" INTEGER NOT NULL DEFAULT 0,
    "deposit" INTEGER NOT NULL DEFAULT 0,
    "keyMoney" INTEGER NOT NULL DEFAULT 0,
    "floorPlan" TEXT NOT NULL,
    "buildingType" TEXT NOT NULL,
    "structure" TEXT,
    "builtYear" INTEGER,
    "builtMonth" INTEGER,
    "buildingFloors" INTEGER,
    "floor" INTEGER,
    "roomNumber" TEXT,
    "area" DOUBLE PRECISION NOT NULL,
    "availableDate" TIMESTAMP(3),
    "availableNote" TEXT,
    "equipment" TEXT[],
    "nearestStation" TEXT,
    "stationLine" TEXT,
    "walkingMinutes" INTEGER,
    "description" TEXT,
    "recruitmentStatus" "RecruitmentStatus" NOT NULL DEFAULT 'AVAILABLE',
    "statusChangedAt" TIMESTAMP(3),
    "missingCount" INTEGER NOT NULL DEFAULT 0,
    "lastSeenAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "needsUpdate" BOOLEAN NOT NULL DEFAULT false,
    "contentHash" TEXT,
    "duplicateOfId" UUID,
    "lastCollectedAt" TIMESTAMP(3),
    "sourceModifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyImage" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "kind" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyHistory" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "event" "PropertyHistoryEvent" NOT NULL,
    "message" TEXT NOT NULL,
    "fromStatus" "RecruitmentStatus",
    "toStatus" "RecruitmentStatus",
    "snapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyChange" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "field" TEXT NOT NULL,
    "fieldLabel" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updateStatus" "ChangeUpdateStatus" NOT NULL DEFAULT 'PENDING',
    "appliedAt" TIMESTAMP(3),

    CONSTRAINT "PropertyChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuplicateCandidate" (
    "id" UUID NOT NULL,
    "propertyAId" UUID NOT NULL,
    "propertyBId" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "confidence" "DuplicateConfidence" NOT NULL,
    "reasons" TEXT[],
    "status" "DuplicateStatus" NOT NULL DEFAULT 'PENDING',
    "resolvedById" UUID,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DuplicateCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Listing" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "templateId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "highlights" TEXT[],
    "equipmentSummary" TEXT NOT NULL,
    "accessInfo" TEXT NOT NULL,
    "rentalConditions" TEXT NOT NULL,
    "imageUrls" TEXT[],
    "locationText" TEXT,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "externalListingId" TEXT,
    "externalUrl" TEXT,
    "isSimulated" BOOLEAN NOT NULL DEFAULT true,
    "publishedAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "deactivatedAt" TIMESTAMP(3),
    "contentGeneratedAt" TIMESTAMP(3),
    "contentEditedAt" TIMESTAMP(3),
    "generatorProvider" TEXT,
    "lastError" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingHistory" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "action" "ListingAction" NOT NULL,
    "fromStatus" "ListingStatus",
    "toStatus" "ListingStatus",
    "message" TEXT NOT NULL,
    "externalListingId" TEXT,
    "isSimulated" BOOLEAN NOT NULL DEFAULT true,
    "steps" JSONB,
    "actorId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingTemplate" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "titleTemplate" TEXT NOT NULL,
    "descriptionTemplate" TEXT NOT NULL,
    "sectionOrder" TEXT[],
    "contactInfo" TEXT NOT NULL,
    "callToAction" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ListingTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationSetting" (
    "id" UUID NOT NULL,
    "jobType" "JobType" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "triggerMode" "TriggerMode" NOT NULL DEFAULT 'INTERVAL',
    "intervalMinutes" INTEGER NOT NULL DEFAULT 180,
    "batchSize" INTEGER NOT NULL DEFAULT 50,
    "maxRetries" INTEGER NOT NULL DEFAULT 3,
    "retryDelaySeconds" INTEGER NOT NULL DEFAULT 60,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "lastStatus" "JobStatus",
    "lastMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationJob" (
    "id" UUID NOT NULL,
    "type" "JobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "trigger" "JobTrigger" NOT NULL DEFAULT 'MANUAL',
    "idempotencyKey" TEXT,
    "payload" JSONB,
    "result" JSONB,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "progressMessage" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "error" TEXT,
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "triggeredById" UUID,

    CONSTRAINT "AutomationJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExecutionLog" (
    "id" UUID NOT NULL,
    "operation" "OperationType" NOT NULL,
    "status" "LogStatus" NOT NULL,
    "message" TEXT NOT NULL,
    "propertyId" UUID,
    "source" "SourceCode",
    "jobId" UUID,
    "durationMs" INTEGER,
    "errorMessage" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExecutionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ErrorLog" (
    "id" UUID NOT NULL,
    "errorType" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "detail" TEXT,
    "operation" "OperationType" NOT NULL,
    "propertyId" UUID,
    "listingId" UUID,
    "source" "SourceCode",
    "jobId" UUID,
    "recoverable" BOOLEAN NOT NULL DEFAULT false,
    "retryStatus" "RetryStatus" NOT NULL DEFAULT 'PENDING',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "retryPayload" JSONB,
    "lastRetryAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ErrorLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "DemoSourceRecord" (
    "id" UUID NOT NULL,
    "source" "SourceCode" NOT NULL,
    "externalId" TEXT NOT NULL,
    "raw" JSONB NOT NULL,
    "status" "DemoSourceStatus" NOT NULL DEFAULT 'ACTIVE',
    "released" BOOLEAN NOT NULL DEFAULT true,
    "releaseSeq" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoSourceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoJimotyListing" (
    "id" UUID NOT NULL,
    "externalId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "area" TEXT NOT NULL,
    "imageUrls" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemoJimotyListing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertySource_code_key" ON "PropertySource"("code");

-- CreateIndex
CREATE INDEX "CollectionRun_sourceId_startedAt_idx" ON "CollectionRun"("sourceId", "startedAt");

-- CreateIndex
CREATE INDEX "CollectionRun_startedAt_idx" ON "CollectionRun"("startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Property_displayId_key" ON "Property"("displayId");

-- CreateIndex
CREATE INDEX "Property_recruitmentStatus_idx" ON "Property"("recruitmentStatus");

-- CreateIndex
CREATE INDEX "Property_sourceCode_idx" ON "Property"("sourceCode");

-- CreateIndex
CREATE INDEX "Property_rent_idx" ON "Property"("rent");

-- CreateIndex
CREATE INDEX "Property_floorPlan_idx" ON "Property"("floorPlan");

-- CreateIndex
CREATE INDEX "Property_lastCollectedAt_idx" ON "Property"("lastCollectedAt");

-- CreateIndex
CREATE INDEX "Property_createdAt_idx" ON "Property"("createdAt");

-- CreateIndex
CREATE INDEX "Property_prefecture_city_idx" ON "Property"("prefecture", "city");

-- CreateIndex
CREATE INDEX "Property_normalizedAddress_roomNumber_idx" ON "Property"("normalizedAddress", "roomNumber");

-- CreateIndex
CREATE INDEX "Property_normalizedName_idx" ON "Property"("normalizedName");

-- CreateIndex
CREATE INDEX "Property_managementCode_idx" ON "Property"("managementCode");

-- CreateIndex
CREATE INDEX "Property_needsUpdate_idx" ON "Property"("needsUpdate");

-- CreateIndex
CREATE UNIQUE INDEX "Property_sourceId_sourcePropertyId_key" ON "Property"("sourceId", "sourcePropertyId");

-- CreateIndex
CREATE INDEX "PropertyImage_propertyId_sortOrder_idx" ON "PropertyImage"("propertyId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyImage_propertyId_url_key" ON "PropertyImage"("propertyId", "url");

-- CreateIndex
CREATE INDEX "PropertyHistory_propertyId_createdAt_idx" ON "PropertyHistory"("propertyId", "createdAt");

-- CreateIndex
CREATE INDEX "PropertyHistory_event_createdAt_idx" ON "PropertyHistory"("event", "createdAt");

-- CreateIndex
CREATE INDEX "PropertyChange_propertyId_detectedAt_idx" ON "PropertyChange"("propertyId", "detectedAt");

-- CreateIndex
CREATE INDEX "PropertyChange_detectedAt_idx" ON "PropertyChange"("detectedAt");

-- CreateIndex
CREATE INDEX "PropertyChange_updateStatus_idx" ON "PropertyChange"("updateStatus");

-- CreateIndex
CREATE INDEX "PropertyChange_field_idx" ON "PropertyChange"("field");

-- CreateIndex
CREATE INDEX "DuplicateCandidate_status_score_idx" ON "DuplicateCandidate"("status", "score");

-- CreateIndex
CREATE UNIQUE INDEX "DuplicateCandidate_propertyAId_propertyBId_key" ON "DuplicateCandidate"("propertyAId", "propertyBId");

-- CreateIndex
CREATE UNIQUE INDEX "Listing_propertyId_key" ON "Listing"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "Listing_externalListingId_key" ON "Listing"("externalListingId");

-- CreateIndex
CREATE INDEX "Listing_status_idx" ON "Listing"("status");

-- CreateIndex
CREATE INDEX "Listing_publishedAt_idx" ON "Listing"("publishedAt");

-- CreateIndex
CREATE INDEX "Listing_updatedAt_idx" ON "Listing"("updatedAt");

-- CreateIndex
CREATE INDEX "ListingHistory_listingId_createdAt_idx" ON "ListingHistory"("listingId", "createdAt");

-- CreateIndex
CREATE INDEX "ListingHistory_action_createdAt_idx" ON "ListingHistory"("action", "createdAt");

-- CreateIndex
CREATE INDEX "ListingTemplate_isDefault_idx" ON "ListingTemplate"("isDefault");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationSetting_jobType_key" ON "AutomationSetting"("jobType");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationJob_idempotencyKey_key" ON "AutomationJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AutomationJob_type_queuedAt_idx" ON "AutomationJob"("type", "queuedAt");

-- CreateIndex
CREATE INDEX "AutomationJob_status_idx" ON "AutomationJob"("status");

-- CreateIndex
CREATE INDEX "AutomationJob_queuedAt_idx" ON "AutomationJob"("queuedAt");

-- CreateIndex
CREATE INDEX "ExecutionLog_createdAt_idx" ON "ExecutionLog"("createdAt");

-- CreateIndex
CREATE INDEX "ExecutionLog_operation_createdAt_idx" ON "ExecutionLog"("operation", "createdAt");

-- CreateIndex
CREATE INDEX "ExecutionLog_status_createdAt_idx" ON "ExecutionLog"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ExecutionLog_propertyId_idx" ON "ExecutionLog"("propertyId");

-- CreateIndex
CREATE INDEX "ErrorLog_createdAt_idx" ON "ErrorLog"("createdAt");

-- CreateIndex
CREATE INDEX "ErrorLog_retryStatus_idx" ON "ErrorLog"("retryStatus");

-- CreateIndex
CREATE INDEX "ErrorLog_operation_idx" ON "ErrorLog"("operation");

-- CreateIndex
CREATE INDEX "DemoSourceRecord_source_released_status_idx" ON "DemoSourceRecord"("source", "released", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DemoSourceRecord_source_externalId_key" ON "DemoSourceRecord"("source", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "DemoJimotyListing_externalId_key" ON "DemoJimotyListing"("externalId");

-- CreateIndex
CREATE UNIQUE INDEX "DemoJimotyListing_idempotencyKey_key" ON "DemoJimotyListing"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionRun" ADD CONSTRAINT "CollectionRun_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "PropertySource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CollectionRun" ADD CONSTRAINT "CollectionRun_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AutomationJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "PropertySource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyImage" ADD CONSTRAINT "PropertyImage_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyHistory" ADD CONSTRAINT "PropertyHistory_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyChange" ADD CONSTRAINT "PropertyChange_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuplicateCandidate" ADD CONSTRAINT "DuplicateCandidate_propertyAId_fkey" FOREIGN KEY ("propertyAId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuplicateCandidate" ADD CONSTRAINT "DuplicateCandidate_propertyBId_fkey" FOREIGN KEY ("propertyBId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DuplicateCandidate" ADD CONSTRAINT "DuplicateCandidate_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "ListingTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingHistory" ADD CONSTRAINT "ListingHistory_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingHistory" ADD CONSTRAINT "ListingHistory_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationJob" ADD CONSTRAINT "AutomationJob_triggeredById_fkey" FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionLog" ADD CONSTRAINT "ExecutionLog_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExecutionLog" ADD CONSTRAINT "ExecutionLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AutomationJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ErrorLog" ADD CONSTRAINT "ErrorLog_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ErrorLog" ADD CONSTRAINT "ErrorLog_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ErrorLog" ADD CONSTRAINT "ErrorLog_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AutomationJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;
