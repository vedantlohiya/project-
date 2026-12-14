import type { ReactNode } from "react";

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  actions,
}: SectionHeaderProps) {
  return (
    <div className="flex flex-col gap-3 pb-3 border-b border-[#DCD9D0] sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <p className="font-mono-num text-[11px] uppercase tracking-[0.12em] text-[#787C73] mb-1">
            {eyebrow}
          </p>
        )}
        <h2 className="font-editorial text-[24px] leading-7 font-medium text-[#242722]">
          {title}
        </h2>
        {description && (
          <p className="text-[13px] text-[#53574F] mt-1 max-w-2xl">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}
