import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="ds-page__header">
      <div>
        <h1 className="ds-t1">{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="ds-page__actions">{children}</div>}
    </header>
  );
}
