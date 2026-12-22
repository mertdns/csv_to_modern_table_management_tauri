import { cn } from "@/lib/utils";

interface LoadingBarProps {
  /** Whether the bar is visible */
  active: boolean;
  /** Optional text label (used by the floating variant) */
  label?: string;
  /** Pins the bar to the very top of the viewport as a global progress indicator */
  fixed?: boolean;
  className?: string;
}

/**
 * Thin, indeterminate progress bar used to signal background work
 * (import, export, restore, startup checks).
 */
export function LoadingBar({ active, label, fixed, className }: LoadingBarProps) {
  if (!active) return null;

  const bar = (
    <div
      role="progressbar"
      aria-label={label ?? "Yükleniyor"}
      className={cn(
        "relative h-0.5 w-full overflow-hidden bg-blue-100/80 dark:bg-blue-950/60",
        className
      )}
    >
      <div className="loading-bar-indeterminate rounded-full bg-gradient-to-r from-blue-400 via-blue-600 to-blue-400" />
    </div>
  );

  if (!fixed) {
    return bar;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70]">
      {bar}
    </div>
  );
}
