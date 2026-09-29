import type { ReactNode } from "react";

export function Card({
  children,
  pad,
  className = "",
}: {
  children: ReactNode;
  pad?: boolean;
  className?: string;
}) {
  return <div className={`ds-card ${pad ? "ds-card--pad" : ""} ${className}`.trim()}>{children}</div>;
}
