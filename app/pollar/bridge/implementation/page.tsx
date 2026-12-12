"use client";

import { usePollar } from "@pollar/react";
import { SdkModalTab } from "@/app/_components/SdkDocs";
import { useI18n } from "@/app/_i18n/LanguageProvider";

// --- code previews -----------------------------------------------------------

const CORE_CODE = `import { PollarClient, bridgeTargetChains } from '@pollar/core';

const client = new PollarClient({ apiKey, baseUrl });
await client.ready();

// 0. directions this user can bridge now (mainnet only).
//    available: false on testnet, reason: 'mainnet_only'.
const config = await client.getBridgeConfig();
if (!config.available) return;
bridgeTargetChains(config, 'STELLAR'); // e.g. ['SOLANA', 'POLYGON']

// 1. quote: what arrives, Pollar's fee and how the source wallet signs.
const quote = await client.quoteBridge({
  fromChain: 'STELLAR',
  toChain: 'SOLANA',
  amount: '25',
});

// 2. start it: a custodial wallet burns at once (CCTP V2 Standard Transfer).
let transfer = await client.bridge({
  fromChain: 'STELLAR',
  toChain: 'SOLANA',
  amount: '25',
  idempotencyKey: crypto.randomUUID(),
});

// 3. follow it: BURNED -> ATTESTED -> COMPLETED, about five minutes.
transfer = await client.pollBridgeTransfer(transfer.id, {
  onUpdate: (t) => console.log(t.status),
});`;

const REACT_CODE = `import { usePollar } from '@pollar/react';

export function BridgeButton() {
  const { openBridgeModal, isAuthenticated } = usePollar();

  // The modal quotes, starts and follows the transfer. The direction and
  // amount are a starting point: the user can change them.
  return (
    <button
      disabled={!isAuthenticated}
      onClick={() =>
        openBridgeModal({
          fromChain: 'STELLAR',
          toChain: 'SOLANA',
          onSuccess: (transfer) => console.log('arrived', transfer.id),
        })
      }
    >
      Move USDC to Solana
    </button>
  );
}`;

// --- page --------------------------------------------------------------------

export default function BridgePage() {
  const { t } = useI18n();
  const { openBridgeModal, isAuthenticated } = usePollar();

  return (
    <div className="w-full max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {t.bridge.title}
        </h1>
        <p className="text-sm text-muted mt-1.5">{t.bridge.desc}</p>
      </div>

      <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <div>
          <p className="text-sm font-semibold text-foreground">
            {t.bridge.configTitle}
          </p>
          <p className="text-sm text-muted mt-1 leading-relaxed">
            {t.bridge.configBody}
          </p>
        </div>
        <pre className="overflow-x-auto rounded-lg border border-border bg-background p-3 text-xs font-mono text-muted-light">
          {`GET /bridge/config ->
{
  "content": {
    "available": true,
    "reason": null,
    "asset": "USDC",
    "directions": [
      { "fromChain": "STELLAR", "toChain": "SOLANA" },
      { "fromChain": "SOLANA", "toChain": "STELLAR" }
    ]
  },
  "code": "SDK_BRIDGE_CONFIG",
  "success": true
}`}
        </pre>
      </div>

      <SdkModalTab
        isAuthenticated={isAuthenticated}
        onOpen={() =>
          openBridgeModal({ fromChain: "STELLAR", toChain: "SOLANA" })
        }
        openLabel={t.bridge.open}
        connectLabel={t.common.connectWalletFirst}
        modalCall="openBridgeModal({ fromChain: 'STELLAR', toChain: 'SOLANA' })"
        modalNote={t.bridge.note}
        reactDesc={t.bridge.reactDesc}
        coreDesc={t.bridge.coreDesc}
        coreCode={CORE_CODE}
        reactCode={REACT_CODE}
        core={{
          title: t.bridge.coreFnsTitle,
          intro: t.bridge.coreFnsIntro,
          fns: t.bridge.coreFns,
        }}
        react={{
          title: t.bridge.reactFnsTitle,
          intro: t.bridge.reactFnsIntro,
          fns: t.bridge.reactFns,
        }}
      />
    </div>
  );
}
