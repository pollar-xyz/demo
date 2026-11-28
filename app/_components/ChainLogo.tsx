import Image from "next/image";

export type LogoChain = "stellar" | "solana";

const LOGOS: Record<LogoChain, { src: string; name: string }> = {
  stellar: { src: "/chains/stellar.png", name: "Stellar" },
  solana: { src: "/chains/solana.png", name: "Solana" },
};

// The landing's chain coin: the logos ship as black discs, so a white disc and
// a ring keep them readable on a dark background.
export function ChainLogo({
  chain,
  className = "h-4 w-4",
}: {
  chain: LogoChain;
  className?: string;
}) {
  const logo = LOGOS[chain];
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-black/10 ${className}`}
    >
      <Image
        src={logo.src}
        alt={logo.name}
        fill
        sizes="16px"
        className="object-contain"
      />
    </span>
  );
}
