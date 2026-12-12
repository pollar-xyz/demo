"use client";

import { AboutPage } from "@/app/_components/AboutPage";
import { useI18n } from "@/app/_i18n/LanguageProvider";

export default function BridgeOverviewPage() {
  const { t } = useI18n();
  const s = t.bridgeAbout;
  return (
    <AboutPage
      section={s}
      links={[
        { label: s.cctpLabel, href: "https://developers.circle.com/cctp" },
      ]}
    />
  );
}
