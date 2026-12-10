import { recordEvent, verifySignature } from "../_store";

// The endpoint to register in the Pollar dashboard (Developers > Webhooks):
// https://<demo host>/api/webhooks/pollar, with its whsec_ secret in
// POLLAR_WEBHOOK_SECRET.
//
// 401 on a bad signature, not 5xx: Pollar stops on a 4xx, while a 5xx would be
// retried for 24 hours. 503 when the demo is not configured, so the deliveries
// wait in Pollar's retries until it is.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const secret = process.env.POLLAR_WEBHOOK_SECRET;
  if (!secret || !process.env.WEBHOOKS_DATABASE_URL) {
    return Response.json(
      { error: "webhooks are not configured on this demo" },
      { status: 503 },
    );
  }

  // The signature covers the raw bytes: read them before any JSON parsing.
  const body = await req.text();
  const verified = verifySignature(body, req.headers, secret);
  if (!verified.ok) {
    return Response.json(
      { error: "invalid signature", reason: verified.reason },
      { status: 401 },
    );
  }

  let event: {
    eventId?: string;
    type?: string;
    occurredAt?: string;
    data?: { orderId?: string };
  };
  try {
    event = JSON.parse(body);
  } catch {
    return Response.json({ error: "body is not JSON" }, { status: 400 });
  }

  const { first } = await recordEvent({
    eventId: req.headers.get("webhook-id")!,
    type: event.type ?? "unknown",
    orderId: event.data?.orderId ?? null,
    occurredAt: event.occurredAt ?? null,
    signature: req.headers.get("webhook-signature")!,
    body: event,
  });

  return Response.json({ received: true, duplicate: !first });
}
