import type { ReactNode } from "react";

type LegacyPageFrameProps = { name: string; children?: ReactNode };

/** Shared layout boundary for pages rendered by the original PLM prototype engine. */
export default function LegacyPageFrame({ name, children }: LegacyPageFrameProps) {
  return <section className="min-w-0" data-page-component={name}>{children}</section>;
}
