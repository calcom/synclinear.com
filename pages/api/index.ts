import { NextApiRequest, NextApiResponse } from "next";
import { linearWebhookHandler } from "../../utils/webhook/linear.handler";
import { githubWebhookHandler } from "../../utils/webhook/github.handler";
import prisma from "../../prisma";

export default async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== "POST") {
        return res.status(405).send({
            success: false,
            message: "Only POST requests are accepted."
        });
    }

    try {
        /**
         * Linear webhook consumer
         */
        if (req.headers["user-agent"] === "Linear-Webhook") {
            let originIp = req.headers["x-forwarded-for"];

            if (Array.isArray(originIp)) {
                originIp = originIp[0];
            }

            if (originIp.includes(",")) {
                originIp = originIp.split(",")[0].trim();
            }

            // Check for Linear-Delivery header for deduplication
            const linearDeliveryId = req.headers["linear-delivery"] as string;
            if (linearDeliveryId) {
                const existingWebhook = await prisma.webhookEvent.findUnique({
                    where: {
                        platform_eventId: {
                            platform: "linear",
                            eventId: linearDeliveryId
                        }
                    }
                });

                if (existingWebhook) {
                    console.log(`Duplicate Linear webhook detected: ${linearDeliveryId}`);
                    return res.status(200).send({
                        success: true,
                        message: "Webhook already processed"
                    });
                }

                // Create webhook event record
                await prisma.webhookEvent.create({
                    data: {
                        platform: "linear",
                        eventId: linearDeliveryId,
                        status: "processing"
                    }
                });
            }

            const result = await linearWebhookHandler(req.body, originIp);

            // Update webhook status
            if (linearDeliveryId) {
                await prisma.webhookEvent.update({
                    where: {
                        platform_eventId: {
                            platform: "linear",
                            eventId: linearDeliveryId
                        }
                    },
                    data: {
                        status: "completed"
                    }
                });
            }

            if (result) {
                console.log(result);
                return res.status(200).send({
                    success: true,
                    message: result
                });
            }
        } else {
            /**
             * GitHub webhook consumer
             */
            // Check for X-GitHub-Delivery header for deduplication
            const githubDeliveryId = req.headers["x-github-delivery"] as string;
            if (githubDeliveryId) {
                const existingWebhook = await prisma.webhookEvent.findUnique({
                    where: {
                        platform_eventId: {
                            platform: "github",
                            eventId: githubDeliveryId
                        }
                    }
                });

                if (existingWebhook) {
                    console.log(`Duplicate GitHub webhook detected: ${githubDeliveryId}`);
                    return res.status(200).send({
                        success: true,
                        message: "Webhook already processed"
                    });
                }

                // Create webhook event record
                await prisma.webhookEvent.create({
                    data: {
                        platform: "github",
                        eventId: githubDeliveryId,
                        status: "processing"
                    }
                });
            }

            const result = await githubWebhookHandler(
                req.body,
                req.headers["x-hub-signature-256"] as string,
                req.headers["x-github-event"] as string
            );

            // Update webhook status
            if (githubDeliveryId) {
                await prisma.webhookEvent.update({
                    where: {
                        platform_eventId: {
                            platform: "github",
                            eventId: githubDeliveryId
                        }
                    },
                    data: {
                        status: "completed"
                    }
                });
            }

            if (result) {
                console.log(result);
                return res.status(200).send({
                    success: true,
                    message: result
                });
            }
        }
    } catch (e) {
        // Update webhook status to failed if we have a delivery ID
        const linearDeliveryId = req.headers["linear-delivery"] as string;
        const githubDeliveryId = req.headers["x-github-delivery"] as string;
        const deliveryId = linearDeliveryId || githubDeliveryId;
        const platform = linearDeliveryId ? "linear" : "github";
        
        if (deliveryId) {
            await prisma.webhookEvent.update({
                where: {
                    platform_eventId: {
                        platform,
                        eventId: deliveryId
                    }
                },
                data: {
                    status: "failed"
                }
            }).catch(err => console.error("Failed to update webhook status:", err));
        }

        return res.status(e.statusCode || 500).send({
            success: false,
            message: e.message
        });
    }

    console.log("Webhook received.");
    return res.status(200).send({
        success: true,
        message: "Webhook received."
    });
};

// Clean up old webhook events (older than 30 days)
export const cleanupOldWebhookEvents = async () => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    await prisma.webhookEvent.deleteMany({
        where: {
            createdAt: {
                lt: thirtyDaysAgo
            }
        }
    });
};
