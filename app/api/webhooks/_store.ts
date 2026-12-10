import { neon } from "@neondatabase/serverless";
import { createHmac, timingSafeEqual } from "node:crypto";

// Server-only: the signing secret and the database URL never reach the browser.
//
// The demo runs on Vercel, where every request can land on a different instance,
// so what one delivery leaves for the page (the event, how many times it came)
// lives in Postgres, never in module memory.

/** How far a webhook-timestamp may be from now, either way, before it is refused. */
const TOLERANCE_SECONDS = 300;

export type StoredEvent = {
  eventId: string;
  type: string;
  orderId: string | null;
  occurredAt: string | null;
  firstReceivedAt: string;
  lastReceivedAt: string;
  deliveries: number;
  signature: string;
  body: unknown;
};

export function webhooksConfigured(): boolean {
  return Boolean(
    process.env.POLLAR_WEBHOOK_SECRET && process.env.WEBHOOKS_DATABASE_URL,
  );
}

/**
 * Standard Webhooks, as Pollar signs them: HMAC-SHA256 of
 * `${webhook-id}.${webhook-timestamp}.${body}` keyed with the base64 part of
 * the `whsec_` secret. The header may carry several `v1,<sig>` entries (two
 * during a secret rotation); one match is enough.
 */
export function verifySignature(
  body: string,
  headers: Headers,
  secret: string,
): { ok: true } | { ok: false; reason: string } {
  const id = headers.get("webhook-id") ?? "";
  const timestamp = headers.get("webhook-timestamp") ?? "";
  const signature = headers.get("webhook-signature") ?? "";
  if (!id || !timestamp || !signature)
    return { ok: false, reason: "missing webhook headers" };
  if (
    !/^\d+$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS
  )
    return { ok: false, reason: "timestamp outside the 5 minute window" };
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest();
  const matches = signature.split(" ").some((entry) => {
    const [version, value] = entry.split(",");
    if (version !== "v1" || !value) return false;
    const received = Buffer.from(value, "base64");
    return (
      received.length === expected.length && timingSafeEqual(received, expected)
    );
  });
  return matches ? { ok: true } : { ok: false, reason: "signature mismatch" };
}

function sql() {
  return neon(process.env.WEBHOOKS_DATABASE_URL!);
}

let tableReady: Promise<unknown> | null = null;

function ensureTable() {
  tableReady ??= sql()`
    CREATE TABLE IF NOT EXISTS pollar_webhook_events (
      event_id text PRIMARY KEY,
      type text NOT NULL,
      order_id text,
      occurred_at timestamptz,
      first_received_at timestamptz NOT NULL DEFAULT now(),
      last_received_at timestamptz NOT NULL DEFAULT now(),
      deliveries integer NOT NULL DEFAULT 1,
      signature text NOT NULL,
      body jsonb NOT NULL
    )`;
  return tableReady;
}

/**
 * Records a verified event once per webhook-id. A retry or a replay of the
 * same event only counts another delivery: the receiver handles it once.
 * Returns whether this delivery was the first.
 */
export async function recordEvent(input: {
  eventId: string;
  type: string;
  orderId: string | null;
  occurredAt: string | null;
  signature: string;
  body: unknown;
}): Promise<{ first: boolean }> {
  await ensureTable();
  const rows = await sql()`
    INSERT INTO pollar_webhook_events (event_id, type, order_id, occurred_at, signature, body)
    VALUES (${input.eventId}, ${input.type}, ${input.orderId}, ${input.occurredAt}, ${input.signature}, ${JSON.stringify(input.body)}::jsonb)
    ON CONFLICT (event_id) DO UPDATE
      SET deliveries = pollar_webhook_events.deliveries + 1, last_received_at = now()
    RETURNING deliveries`;
  return { first: Number(rows[0]?.deliveries) === 1 };
}

/**
 * The events of the given orders, plus the latest `webhook.test` events (they
 * carry no user data). An order id is only known to the user who owns it, so
 * the page never lists another user's orders.
 */
export async function listEvents(orderIds: string[]): Promise<StoredEvent[]> {
  await ensureTable();
  const rows = await sql()`
    (SELECT * FROM pollar_webhook_events WHERE order_id = ANY(${orderIds}))
    UNION ALL
    (SELECT * FROM pollar_webhook_events WHERE type = 'webhook.test' ORDER BY last_received_at DESC LIMIT 5)
    ORDER BY last_received_at DESC
    LIMIT 100`;
  return rows.map((row) => ({
    eventId: row.event_id as string,
    type: row.type as string,
    orderId: (row.order_id as string | null) ?? null,
    occurredAt: row.occurred_at
      ? new Date(row.occurred_at).toISOString()
      : null,
    firstReceivedAt: new Date(row.first_received_at).toISOString(),
    lastReceivedAt: new Date(row.last_received_at).toISOString(),
    deliveries: Number(row.deliveries),
    signature: row.signature as string,
    body: row.body,
  }));
}
