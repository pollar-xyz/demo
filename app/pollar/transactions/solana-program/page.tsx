"use client";

import type {
  SolanaProgramInstruction,
  SolanaProgramSimulation,
} from "@pollar/core";
import { usePollar } from "@pollar/react";
import { useState } from "react";
import { CodePanel } from "@/app/_components/CodePanels";
import { useI18n } from "@/app/_i18n/LanguageProvider";

// ─── shared styles (mirrors the transactions playground) ──────────────────────

const inp =
  "w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm font-mono outline-none focus:border-primary placeholder:text-muted-light";
const lbl = "block text-xs font-mono text-muted mb-1";
const hint = "text-xs text-muted-light mt-0.5";
const btn = (variant: "primary" | "secondary") =>
  variant === "primary"
    ? "rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-primary-hover disabled:opacity-40 transition-colors"
    : "rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface disabled:opacity-40 transition-colors";

/** SPL Memo v2: needs no account of its own, so it is the call with no setup. */
const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

const EXAMPLE_JSON = `[
  {
    "programId": "${MEMO_PROGRAM}",
    "accounts": [{ "pubkey": "<your Solana address>", "isSigner": true, "isWritable": false }],
    "data": "SGVsbG8gZnJvbSBQb2xsYXI="
  }
]`;

/** UTF-8 text as base64, the encoding the SDK takes instruction data in. */
function base64Of(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

type Mode = "memo" | "custom";

// ─── page ─────────────────────────────────────────────────────────────────────

export default function SolanaProgramPage() {
  const { t } = useI18n();
  const s = t.solanaProgram;
  const { getClient, isAuthenticated, tx, openTxModal } = usePollar();

  const [mode, setMode] = useState<Mode>("memo");
  const [memo, setMemo] = useState("");
  const [json, setJson] = useState(EXAMPLE_JSON);
  const [simulation, setSimulation] = useState<SolanaProgramSimulation | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "simulate" | "call">(null);

  const solanaAddress = isAuthenticated
    ? (getClient()
        .getWallets()
        .find((w) => w.chain === "SOLANA")?.address ?? null)
    : null;

  /** The instructions to send: the memo, or the pasted JSON. Null with the reason set. */
  function instructions(): SolanaProgramInstruction[] | null {
    if (!solanaAddress) {
      setError(s.noWallet);
      return null;
    }
    if (mode === "memo") {
      return [
        {
          programId: MEMO_PROGRAM,
          accounts: [
            { pubkey: solanaAddress, isSigner: true, isWritable: false },
          ],
          data: base64Of(memo || s.memoPlaceholder),
        },
      ];
    }
    try {
      const parsed = JSON.parse(
        json.replaceAll("<your Solana address>", solanaAddress),
      ) as SolanaProgramInstruction[];
      if (!Array.isArray(parsed)) throw new Error();
      return parsed;
    } catch {
      setError(s.jsonInvalid);
      return null;
    }
  }

  async function handleSimulate() {
    setError(null);
    setSimulation(null);
    const list = instructions();
    if (!list) return;
    setBusy("simulate");
    try {
      setSimulation(
        await getClient().solana.simulateProgramCall({ instructions: list }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.unknownError);
    } finally {
      setBusy(null);
    }
  }

  async function handleCall() {
    setError(null);
    const list = instructions();
    if (!list) return;
    setBusy("call");
    try {
      const res = await getClient().solana.callProgram({ instructions: list });
      if (res.status === "error")
        setError(res.message ?? res.details ?? t.common.unknownError);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.common.unknownError);
    } finally {
      setBusy(null);
    }
  }

  const disabled = !isAuthenticated || busy !== null;

  // ── live code previews ──────────────────────────────────────────────────────
  const coreCode = `import { PollarClient, SOLANA_FEE_PAYER } from '@pollar/core';
import { PublicKey } from '@solana/web3.js';

const client = new PollarClient({ apiKey, baseUrl });
await client.ready();

// An Anchor instruction, as your program's client builds it.
const ix = await program.methods
  .joinPact()
  .accounts({
    memberOwner: wallet,                          // the user's Solana address
    feePayer: new PublicKey(SOLANA_FEE_PAYER),    // Pollar puts the payer here
    pact,
  })
  .instruction();

// What it would do, without signing it...
const sim = await client.solana.simulateProgramCall({ instructions: [ix] });

// ...and the call: same code for a Pollar-managed, co-signed,
// self-custody or external wallet.
const outcome = await client.solana.callProgram({ instructions: [ix] });
if (outcome.status === 'success') console.log(outcome.hash);`;

  const reactCode = `const { getClient, tx } = usePollar();

// The memo this page sends, as plain objects (data in base64).
await getClient().solana.callProgram({
  instructions: [{
    programId: '${MEMO_PROGRAM}',
    accounts: [{ pubkey: solanaAddress, isSigner: true, isWritable: false }],
    data: btoa('${(memo || s.memoPlaceholder).replace(/'/g, "\\'")}'),
  }],
});

// tx.step moves building → signing → submitted → success, as with any payment.`;

  return (
    <div className="w-full max-w-5xl">
      <div className="mb-6">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {s.title}
        </h1>
        <p className="text-sm text-muted mt-1.5">{s.desc}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* ── left: the call + its state ──────────────────────────────────── */}
        <div className="space-y-6">
          <div className="rounded-lg border border-warning/40 bg-warning-light p-3">
            <p className="text-xs font-semibold text-foreground">
              {s.setupTitle}
            </p>
            <p className="text-xs text-muted mt-1">{s.setupBody}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(["memo", "custom"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  mode === m
                    ? "border-primary bg-primary text-white"
                    : "border-border text-foreground hover:bg-surface"
                }`}
              >
                {m === "memo" ? s.modeMemo : s.modeCustom}
              </button>
            ))}
          </div>

          {mode === "memo" ? (
            <div className="space-y-1">
              <label className={lbl}>{s.memoLabel}</label>
              <input
                className={inp}
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder={s.memoPlaceholder}
                maxLength={200}
              />
            </div>
          ) : (
            <div className="space-y-1">
              <label className={lbl}>{s.jsonLabel}</label>
              <textarea
                className={`${inp} resize-y min-h-40`}
                value={json}
                onChange={(e) => setJson(e.target.value)}
                rows={9}
                spellCheck={false}
              />
              <p className={hint}>{s.jsonNote}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSimulate}
              disabled={disabled}
              className={`${btn("secondary")} w-full sm:w-auto`}
            >
              {busy === "simulate" ? s.working : s.simulate}
            </button>
            <button
              onClick={handleCall}
              disabled={disabled}
              className={`${btn("primary")} w-full sm:w-auto`}
            >
              {!isAuthenticated
                ? t.common.connectWalletToContinue
                : busy === "call"
                  ? s.working
                  : s.call}
            </button>
          </div>

          {error && <p className="text-xs font-mono text-error">{error}</p>}

          {simulation && (
            <div className="rounded-lg border border-border p-4 space-y-2">
              <p className="text-xs font-semibold text-foreground">
                {s.simulationTitle}
              </p>
              <p className="text-xs font-mono text-muted">
                {s.fee}: {simulation.feeLamports} · {s.sponsored}:{" "}
                {String(simulation.sponsored)}
              </p>
              <p className="text-xs font-mono text-muted">{s.changes}:</p>
              {simulation.walletChanges.length === 0 ? (
                <p className="text-xs font-mono text-muted-light">
                  {s.noChanges}
                </p>
              ) : (
                simulation.walletChanges.map((c) => (
                  <p
                    key={c.mint}
                    className={`text-xs font-mono ${c.change.startsWith("-") ? "text-error" : "text-success"}`}
                  >
                    {c.mint === "SOL" ? "SOL (lamports)" : c.mint}: {c.change}
                  </p>
                ))
              )}
            </div>
          )}

          {/* transaction state */}
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-surface">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-muted-light">
                  {s.stateLabel}
                </span>
                <span
                  className={`text-xs font-mono px-1.5 py-0.5 rounded ${
                    tx.step === "idle"
                      ? "bg-surface text-muted-light"
                      : tx.step === "success" || tx.step === "submitted"
                        ? "bg-success-light text-success"
                        : tx.step === "error"
                          ? "bg-error-light text-error"
                          : "bg-warning-light text-warning animate-pulse"
                  }`}
                >
                  {tx.step}
                </span>
              </div>
              {tx.step !== "idle" && (
                <button onClick={openTxModal} className={btn("secondary")}>
                  {t.common.viewModal}
                </button>
              )}
            </div>
            <div className="p-4 space-y-3 bg-background min-h-16">
              {tx.step === "idle" && (
                <p className="text-xs font-mono text-muted-light">
                  {s.stateIdle}
                </p>
              )}
              {"hash" in tx && tx.hash && (
                <div>
                  <p className="text-xs font-mono text-muted-light mb-1">
                    hash
                  </p>
                  <p className="text-xs font-mono text-success break-all">
                    {tx.hash}
                  </p>
                </div>
              )}
              {tx.step === "error" && tx.details && (
                <p className="text-xs font-mono text-error">
                  {typeof tx.details === "string"
                    ? tx.details
                    : JSON.stringify(tx.details, null, 2)}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ── right: code previews ────────────────────────────────────────── */}
        <div className="lg:sticky lg:top-6 space-y-4">
          <CodePanel
            sdk="@pollar/core"
            note="Anchor, any Solana wallet"
            code={coreCode}
          />
          <CodePanel
            sdk="@pollar/react"
            note="this page's memo"
            code={reactCode}
          />
        </div>
      </div>
    </div>
  );
}
