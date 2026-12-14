import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "accent" | "secondary" | "ghost";
type ButtonSize = "sm" | "md";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-[#242722] text-[#FAF9F5] border border-[#242722] shadow-xs hover:bg-[#353932] hover:shadow-sm",
  accent:
    "bg-[#D76543] text-[#FAF9F5] border border-[#D76543] shadow-xs hover:bg-[#BD5232] hover:shadow-sm",
  secondary:
    "bg-[#FAF9F5] text-[#242722] border border-[#DCD9D0] shadow-2xs hover:border-[#242722] hover:bg-[#ECE9E0]/65",
  ghost:
    "bg-transparent text-[#53574F] border border-transparent hover:text-[#242722] hover:bg-[#ECE9E0]/75",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-[34px] h-8 px-3 text-xs font-medium rounded-[7px]",
  md: "min-h-[38px] h-9 px-4 text-[13px] font-medium rounded-[8px]",
};

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 transition-all duration-150 ease-out active:scale-[0.985] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#242722] disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none whitespace-nowrap ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
