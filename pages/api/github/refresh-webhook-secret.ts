import type { NextApiRequest, NextApiResponse } from "next";
import { refreshWebhookSecret } from "../../../utils/webhook/refreshSecret";

// POST /api/github/refresh-webhook-secret
export default async function handle(
    req: NextApiRequest,
    res: NextApiResponse
) {
    if (req.method !== "POST") {
        return res.status(405).send({
            message: "Only POST requests are accepted."
        });
    }

    const { repoId } = req.body;

    if (!repoId) {
        return res.status(400).send({
            error: "Missing required parameter: repoId"
        });
    }

    try {
        const result = await refreshWebhookSecret(BigInt(repoId));

        if (result.success) {
            return res.status(200).json({
                success: true,
                message: "Webhook secret refreshed successfully"
            });
        } else {
            return res.status(400).json({
                success: false,
                error: result.error || "Failed to refresh webhook secret"
            });
        }
    } catch (error) {
        console.error("Error in refresh-webhook-secret endpoint:", error);
        return res.status(500).json({
            success: false,
            error: "Internal server error"
        });
    }
}