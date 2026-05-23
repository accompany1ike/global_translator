import { cn } from "@/lib/cn";

const statusStyles: Record<string, string> = {
  pending_confirm: "bg-warning/15 text-warning",
  active: "bg-success/15 text-success",
  syncing: "bg-primary-muted text-primary",
  error: "bg-danger/15 text-danger",
  suspended: "bg-muted/15 text-muted",
  pending: "bg-muted/15 text-muted",
  running: "bg-primary-muted text-primary",
  success: "bg-success/15 text-success",
  failed: "bg-danger/15 text-danger",
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
        statusStyles[status] ?? "bg-muted/15 text-muted",
      )}
    >
      {label}
    </span>
  );
}
