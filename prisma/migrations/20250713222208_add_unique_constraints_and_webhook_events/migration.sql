-- AlterTable
ALTER TABLE "synced_issues" ALTER COLUMN "githubIssueId" TYPE BIGINT;

-- CreateIndex
CREATE UNIQUE INDEX "synced_issues_linearIssueId_githubIssueId_key" ON "synced_issues"("linearIssueId", "githubIssueId");

-- CreateIndex
CREATE UNIQUE INDEX "synced_issues_linearTeamId_linearIssueId_key" ON "synced_issues"("linearTeamId", "linearIssueId");

-- CreateIndex
CREATE UNIQUE INDEX "synced_issues_githubRepoId_githubIssueNumber_key" ON "synced_issues"("githubRepoId", "githubIssueNumber");

-- CreateIndex
CREATE INDEX "synced_issues_linearTeamId_linearIssueId_idx" ON "synced_issues"("linearTeamId", "linearIssueId");

-- CreateIndex
CREATE INDEX "synced_issues_githubRepoId_githubIssueNumber_idx" ON "synced_issues"("githubRepoId", "githubIssueNumber");

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_platform_eventId_key" ON "webhook_events"("platform", "eventId");

-- CreateIndex
CREATE INDEX "webhook_events_createdAt_idx" ON "webhook_events"("createdAt");