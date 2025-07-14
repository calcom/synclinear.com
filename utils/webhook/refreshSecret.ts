import { v4 as uuid } from "uuid";
import prisma from "../../prisma";
import { Sync } from "@prisma/client";
import { decrypt } from "../index";

/**
 * Refreshes the webhook secret for a GitHub repository
 * Updates both the database and the GitHub webhook configuration
 */
export async function refreshWebhookSecret(
    repoId: bigint,
    sync?: Sync
): Promise<{ success: boolean; newSecret?: string; error?: string }> {
    try {
        // Get the repository and associated sync
        const repo = await prisma.gitHubRepo.findUnique({
            where: { repoId },
            include: {
                Sync: {
                    take: 1,
                    orderBy: { id: "desc" }
                }
            }
        });

        if (!repo) {
            return { success: false, error: "Repository not found" };
        }

        const activeSyn = sync || repo.Sync[0];
        if (!activeSyn) {
            return { success: false, error: "No sync configuration found" };
        }

        // Decrypt the GitHub API key
        const githubApiKey = decrypt(
            activeSyn.githubApiKey,
            activeSyn.githubApiKeyIV
        );

        // Generate new webhook secret
        const newWebhookSecret = uuid();

        // Calculate expiration date (30 days from now)
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 30);

        // Update GitHub webhook with new secret
        const webhookUpdateResponse = await updateGitHubWebhookSecret(
            githubApiKey,
            repo.repoName,
            newWebhookSecret
        );

        if (!webhookUpdateResponse.success) {
            return {
                success: false,
                error: `Failed to update GitHub webhook: ${webhookUpdateResponse.error}`
            };
        }

        // Update database with new secret and metadata
        await prisma.gitHubRepo.update({
            where: { repoId },
            data: {
                webhookSecret: newWebhookSecret,
                webhookSecretCreatedAt: new Date(),
                webhookSecretExpiresAt: expiresAt
            }
        });

        console.log(`Successfully refreshed webhook secret for repo ${repoId}`);
        return { success: true, newSecret: newWebhookSecret };
    } catch (error) {
        console.error("Error refreshing webhook secret:", error);
        return {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error"
        };
    }
}

/**
 * Updates the webhook secret on GitHub
 */
async function updateGitHubWebhookSecret(
    token: string,
    repoName: string,
    newSecret: string
): Promise<{ success: boolean; error?: string }> {
    try {
        // First, get the webhook ID
        const webhooksResponse = await fetch(
            `https://api.github.com/repos/${repoName}/hooks`,
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: "application/vnd.github+json"
                }
            }
        );

        if (!webhooksResponse.ok) {
            return {
                success: false,
                error: `Failed to fetch webhooks: ${webhooksResponse.statusText}`
            };
        }

        const webhooks = await webhooksResponse.json();
        const syncLinearWebhook = webhooks.find(
            (hook: any) => hook.config?.url?.includes("api.synclinear.com")
        );

        if (!syncLinearWebhook) {
            return {
                success: false,
                error: "SyncLinear webhook not found"
            };
        }

        // Update the webhook with new secret
        const updateResponse = await fetch(
            `https://api.github.com/repos/${repoName}/hooks/${syncLinearWebhook.id}`,
            {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: "application/vnd.github+json",
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    config: {
                        ...syncLinearWebhook.config,
                        secret: newSecret
                    }
                })
            }
        );

        if (!updateResponse.ok) {
            return {
                success: false,
                error: `Failed to update webhook: ${updateResponse.statusText}`
            };
        }

        return { success: true };
    } catch (error) {
        return {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error"
        };
    }
}

/**
 * Checks if a webhook secret is expired or about to expire
 */
export function isWebhookSecretExpired(expiresAt?: Date | null): boolean {
    if (!expiresAt) return false;
    
    const now = new Date();
    const expirationDate = new Date(expiresAt);
    
    // Consider expired if within 24 hours of expiration
    const bufferTime = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
    return now.getTime() >= expirationDate.getTime() - bufferTime;
}