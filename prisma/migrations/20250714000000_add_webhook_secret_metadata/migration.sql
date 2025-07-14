-- AlterTable
ALTER TABLE "github_repos" ADD COLUMN "webhookSecretCreatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "github_repos" ADD COLUMN "webhookSecretExpiresAt" TIMESTAMP(3);