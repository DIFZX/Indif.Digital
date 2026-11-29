import type { CSSProperties } from "react";
import type { Greeting, Invitation } from "@/lib/types";
import { minangBodyFont, minangDisplayFont } from "../majestic-minang/fonts";
import { MajesticMinangSlideClient } from "./majestic-minang-slide-client";
import { parseMajesticMinangSlideConfig } from "./slide-config";

type MajesticMinangSlideInvitationProps = {
  invitation: Invitation;
  greetings: Greeting[];
  guestName: string | null;
  initiallyOpened?: boolean;
};

export function MajesticMinangSlideInvitationView({
  invitation,
  greetings,
  guestName,
  initiallyOpened = false,
}: MajesticMinangSlideInvitationProps) {
  const config = parseMajesticMinangSlideConfig(invitation);
  const theme = { ...invitation.template.theme, ...invitation.theme_overrides };
  const themeStyle = {
    "--mms-maroon": theme.primary || "#581c28",
    "--mms-gold": theme.accent || "#d8b261",
    "--mms-cream": theme.background || "#f7efe7",
  } as CSSProperties;

  return (
    <MajesticMinangSlideClient
      invitation={invitation}
      config={config}
      greetings={greetings}
      guestName={guestName}
      initiallyOpened={initiallyOpened}
      themeClassName={[minangDisplayFont.variable, minangBodyFont.variable].join(" ")}
      themeStyle={themeStyle}
    />
  );
}
