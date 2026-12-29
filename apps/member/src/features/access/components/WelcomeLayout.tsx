import type { ReactNode } from "react";
import bridge from "@/assets/art/c2t-bridge.webp";
import arrival from "@/assets/art/sino-thai-welcome-arrival.png";
import { AdaptivePortalLayout } from "@/features/onboarding/public";
import "./WelcomeLayout.css";

export function WelcomeLayout({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <AdaptivePortalLayout
      variant="welcome"
      navTitle={heading}
      mobileArtwork={bridge}
      panelImage={arrival}
    >
      {children}
    </AdaptivePortalLayout>
  );
}
