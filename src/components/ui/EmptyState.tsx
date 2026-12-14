import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="border border-dashed border-[#C9C5BA] bg-[#FAF9F5]/60 rounded-[8px] px-6 py-10 text-center">
      <h3 className="font-editorial text-lg font-medium text-[#242722]">{title}</h3>
      <p className="text-[13px] text-[#53574F] mt-1.5 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
