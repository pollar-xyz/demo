"use client";

import { usePollar } from "@pollar/react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/app/_i18n/LanguageProvider";

const card = "rounded-xl border border-border bg-surface p-4 sm:p-5";
const btn =
  "rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-40 transition-colors";
const REFRESH_MS = 5000;

type StoredEvent = {
  eventId: string;
  type: string;
  orderId: string | null;
  occurredAt: string | null;
  firstReceivedAt: string;
  lastReceivedAt: string;
  deliveries: number;
  signature: string;
  body: { data?: { state?: string; version?: number } };
};

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function short(value: string): string {
  return value.length > 14 ? `${value.slice(0, 6)}…${value.slice(-6)}` : value;
}

export default function RampWebhooksPage() {
  const { t } = useI18n();
  const s = t.rampWebhooks;
  const { isAuthenticated, getClient } = usePollar();

  const [configured, setConfigured] = useState<boolean | null>(null);
  const [events, setEvents] = useState<StoredEvent[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [forgeResult, setForgeResult] = useState<string | null>(null);
  const [forging, setForging] = useState(false);

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );

  const load = useCallback(async () => {
    // Only the logged-in user's orders: their ids select the events to show.
    let orderIds: string[] = [];
    if (isAuthenticated) {
      try {
        const page = await getClient().listRampOrders({ limit: 50 });
        orderIds = page.orders.map((order) => order.id);
      } catch {
        orderIds = [];
      }
    }
    const res = await fetch(
      `/api/webhooks/events?orderIds=${encodeURIComponent(orderIds.join(","))}`,
      { cache: "no-store" },
    );
    const json = (await res.json()) as {
      configured: boolean;
      events: StoredEvent[];
    };
    setConfigured(json.configured);
    setEvents(json.events);
  }, [isAuthenticated, getClient]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  const forge = async () => {
    setForging(true);
    setForgeResult(null);
    const id = `forged-${Date.now()}`;
    const body = JSON.stringify({
      schemaVersion: 1,
      eventId: id,
      type: "ramp.order.updated",
      occurredAt: new Date().toISOString(),
      data: { orderId: "forged", state: "completed" },
    });
    // A well-formed request signed with a key that is not the endpoint's secret.
    const key = await crypto.subtle.importKey(
      "raw",
      crypto.getRandomValues(new Uint8Array(32)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signed = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${id}.${timestamp}.${body}`),
    );
    const signature = btoa(String.fromCharCode(...new Uint8Array(signed)));
    const res = await fetch("/api/webhooks/pollar", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "webhook-id": id,
        "webhook-timestamp": timestamp,
        "webhook-signature": `v1,${signature}`,
      },
      body,
    });
    const answer = (await res.json().catch(() => ({}))) as {
      reason?: string;
      error?: string;
    };
    setForgeResult(
      s.forgeResult
        .replace("{status}", String(res.status))
        .replace("{reason}", answer.reason ?? answer.error ?? res.statusText),
    );
    setForging(false);
  };

  return (
    <div className="w-full max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {s.title}
        </h1>
        <p className="text-sm text-muted mt-1.5">{s.desc}</p>
      </div>

      <div className={card}>
        <h2 className="text-sm font-semibold text-foreground">
          {s.endpointTitle}
        </h2>
        <p className="mt-2 rounded-lg border border-border px-3 py-2 font-mono text-xs text-foreground break-all">
          POST {origin}/api/webhooks/pollar
        </p>
        <p className="mt-2 text-xs text-muted">{s.endpointBody}</p>
        {configured === false && (
          <p className="mt-2 text-xs text-error">{s.notConfigured}</p>
        )}
      </div>

      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            {s.eventsTitle}
          </h2>
          <span className="text-xs text-muted">{s.refresh}</span>
        </div>
        {!isAuthenticated && (
          <p className="mt-3 text-xs text-muted">{s.loginFirst}</p>
        )}
        {configured && events.length === 0 && (
          <p className="mt-3 text-xs text-muted">{s.empty}</p>
        )}
        {events.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted border-b border-border">
                <tr>
                  <th className="py-2 pr-3 font-medium">{s.colType}</th>
                  <th className="py-2 pr-3 font-medium">{s.colOrder}</th>
                  <th className="py-2 pr-3 font-medium">{s.colState}</th>
                  <th className="py-2 pr-3 font-medium">{s.colReceived}</th>
                  <th className="py-2 pr-3 font-medium">{s.colDeliveries}</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <EventRow
                    key={event.eventId}
                    event={event}
                    open={open === event.eventId}
                    onToggle={() =>
                      setOpen(open === event.eventId ? null : event.eventId)
                    }
                    labels={s}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className={card}>
        <h2 className="text-sm font-semibold text-foreground">
          {s.forgeTitle}
        </h2>
        <p className="mt-2 text-xs text-muted">{s.forgeBody}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={btn}
            onClick={() => void forge()}
            disabled={forging}
          >
            {s.forgeButton}
          </button>
          {forgeResult && (
            <span className="font-mono text-xs text-error">{forgeResult}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function EventRow({
  event,
  open,
  onToggle,
  labels,
}: {
  event: StoredEvent;
  open: boolean;
  onToggle: () => void;
  labels: {
    verified: string;
    handledOnce: string;
    showBody: string;
    hideBody: string;
  };
}) {
  const data = event.body.data;
  return (
    <>
      <tr className="border-b border-border align-top">
        <td className="py-2 pr-3 font-mono text-foreground">{event.type}</td>
        <td className="py-2 pr-3 font-mono text-muted">
          {event.orderId ? short(event.orderId) : "—"}
          {data?.version !== undefined && ` · v${data.version}`}
        </td>
        <td className="py-2 pr-3 text-foreground">{data?.state ?? "—"}</td>
        <td className="py-2 pr-3 text-muted">{time(event.firstReceivedAt)}</td>
        <td className="py-2 pr-3 text-muted">
          {event.deliveries}
          {event.deliveries > 1 && ` · ${labels.handledOnce}`}
        </td>
        <td className="py-2">
          <button
            type="button"
            onClick={onToggle}
            className="text-primary hover:underline"
          >
            {open ? labels.hideBody : labels.showBody}
          </button>
        </td>
      </tr>
      {open && (
        <tr className="border-b border-border">
          <td colSpan={6} className="py-3">
            <p className="text-xs text-success">
              ✓ {labels.verified} ·{" "}
              <span className="font-mono text-muted">
                webhook-id {event.eventId}
              </span>
            </p>
            <p className="mt-1 font-mono text-xs text-muted break-all">
              webhook-signature {event.signature}
            </p>
            <pre className="mt-2 max-h-80 overflow-auto rounded-lg border border-border p-3 font-mono text-xs text-foreground">
              {JSON.stringify(event.body, null, 2)}
            </pre>
          </td>
        </tr>
      )}
    </>
  );
}
