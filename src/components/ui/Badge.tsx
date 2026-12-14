import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "olive" | "burnt" | "ochre" | "ink";

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  mono?: boolean;
  dot?: boolean;
  className?: string;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: "bg-[#ECE9E0] text-[#53574F] border-[#DCD9D0]",
  olive: "bg-[#E9ECE4] text-[#4C5441] border-[#C9D1BE]",
  burnt: "bg-[#F7E8E3] text-[#A84325] border-[#EAC4B8]",
  ochre: "bg-[#F6EDE0] text-[#8B5A19] border-[#E5D0B1]",
  ink: "bg-[#242722] text-[#FAF9F5] border-[#242722]",
};

const dotColors: Record<BadgeTone, string> = {
  neutral: "bg-[#787C73]",
  olive: "bg-[#565E4A]",
  burnt: "bg-[#D76543]",
  ochre: "bg-[#A97126]",
  ink: "bg-[#98A487]",
};

export function Badge({
  tone = "neutral",
  children,
  mono = false,
  dot = false,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] leading-4 font-medium border rounded-[6px] transition-colors duration-200 ${
        mono ? "font-mono-num tracking-tight" : ""
      } ${toneClasses[tone]} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[tone]}`}
        />
      )}
      {children}
    </span>
  );
}
