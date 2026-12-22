import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
type ButtonSize = "sm" | "md" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-blue-600 text-white shadow-xs hover:bg-blue-700 active:bg-blue-800 border border-blue-600 disabled:bg-blue-300 disabled:border-blue-300 dark:hover:bg-blue-500 dark:active:bg-blue-600 dark:disabled:bg-blue-900 dark:disabled:border-blue-900",
  secondary:
    "bg-slate-900 text-white shadow-xs hover:bg-slate-800 border border-slate-900 disabled:bg-slate-300 disabled:border-slate-300 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white dark:border-slate-100",
  outline:
    "bg-white text-slate-700 border border-slate-200 shadow-xs hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300 disabled:text-slate-400 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:hover:border-slate-600 dark:disabled:text-slate-600",
  ghost:
    "bg-transparent text-slate-600 border border-transparent hover:bg-slate-100 hover:text-slate-900 disabled:text-slate-400 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:disabled:text-slate-600",
  danger:
    "bg-red-600 text-white shadow-xs hover:bg-red-700 border border-red-600 disabled:bg-red-300 disabled:border-red-300 dark:disabled:bg-red-900 dark:disabled:border-red-900",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-md",
  md: "h-9 px-3.5 text-sm gap-2 rounded-lg",
  icon: "h-8 w-8 rounded-md justify-center p-0",
};

export function Button({
  className,
  variant = "outline",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    />
  );
}
