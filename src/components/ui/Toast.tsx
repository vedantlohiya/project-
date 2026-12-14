import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface ToastMessage {
  id: number;
  tone: "success" | "error" | "info";
  text: string;
}

interface ToastShelfProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastShelf({ toasts, onDismiss }: ToastShelfProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.tone === "error";
        const isInfo = toast.tone === "info";
        return (
          <div
            key={toast.id}
            className={`animate-toast pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-[9px] border text-[13px] ${
              isError
                ? "bg-[#F7E8E3] border-[#D76543] text-[#242722]"
                : "bg-[#242722] border-[#242722] text-[#FAF9F5]"
            }`}
            style={{ boxShadow: "var(--shadow-card-hover)" }}
          >
            {isError ? (
              <AlertCircle className="w-4 h-4 text-[#D76543] shrink-0 mt-0.5" />
            ) : isInfo ? (
              <Info className="w-4 h-4 text-[#DCD9D0] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#98A487] shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100 p-0.5 rounded cursor-pointer transition-opacity"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
