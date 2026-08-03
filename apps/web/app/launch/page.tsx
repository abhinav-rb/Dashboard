import type { Metadata } from "next";
import { LaunchScreen } from "./LaunchScreen";

export const metadata: Metadata = { title: "Launch — SynapseOS" };

/**
 * Existing-user landing page (middleware gates it behind auth). A minimal HUD
 * boot-in — logo, name, subtitle, ENTER — then ENTER → dashboard.
 */
export default function LaunchPage() {
  return <LaunchScreen />;
}
