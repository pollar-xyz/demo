import { listEvents, webhooksConfigured } from "../_store";

// What the Webhooks page reads: the events of the orders the browser names.
// The browser lists the logged-in user's own orders with the SDK and passes
// their ids, so each user sees only the events of their orders.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ORDER_ID = /^[a-z0-9]{10,40}$/;

export async function GET(req: Request) {
  if (!webhooksConfigured()) {
    return Response.json({ configured: false, events: [] });
  }
  const orderIds = (new URL(req.url).searchParams.get("orderIds") ?? "")
    .split(",")
    .filter((id) => ORDER_ID.test(id))
    .slice(0, 50);
  const events = await listEvents(orderIds);
  return Response.json({ configured: true, events });
}
