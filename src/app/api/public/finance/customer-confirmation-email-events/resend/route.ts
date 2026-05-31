import { NextResponse } from "next/server";
import { Webhook } from "svix";

import { recordCustomerConfirmationDeliveryEvent } from "@/lib/finance/customer-confirmation";

export const runtime = "nodejs";

type ResendWebhookPayload = {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    created_at?: string;
    last_error?: string;
  };
};

export async function POST(request: Request) {
  const rawBody = await request.text();
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET || "";

  if (webhookSecret) {
    const webhook = new Webhook(webhookSecret);

    try {
      webhook.verify(rawBody, {
        "svix-id": request.headers.get("svix-id") || "",
        "svix-timestamp": request.headers.get("svix-timestamp") || "",
        "svix-signature": request.headers.get("svix-signature") || "",
      });
    } catch {
      return NextResponse.json(
        { error: "Invalid webhook signature." },
        { status: 400 },
      );
    }
  }

  let payload: ResendWebhookPayload;

  try {
    payload = JSON.parse(rawBody) as ResendWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  const eventType = (payload.type || "").trim();
  const messageId = (payload.data?.email_id || "").trim();

  if (!eventType || !messageId) {
    return NextResponse.json(
      { error: "Webhook payload must include type and data.email_id." },
      { status: 400 },
    );
  }

  const occurredAtRaw =
    payload.data?.created_at || payload.created_at || new Date().toISOString();
  const occurredAt = Number.isNaN(Date.parse(occurredAtRaw))
    ? new Date()
    : new Date(occurredAtRaw);

  const updatedTask = await recordCustomerConfirmationDeliveryEvent({
    provider: "resend",
    messageId,
    eventType,
    occurredAt,
    errorMessage: payload.data?.last_error || null,
  });

  return NextResponse.json(
    {
      ok: true,
      matched: Boolean(updatedTask),
      task: updatedTask,
    },
    { status: 200 },
  );
}
