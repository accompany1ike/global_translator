"use client";

import { useI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/cn";

export function LocaleSwitcher({ className }: { className?: string }) {
  const { locale, setLocale } = useI18n();

  return (
    <div
      className={cn(
        "inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs font-medium",
        className,
      )}
      role="group"
      aria-label="Language"
    >
      {(["zh", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLocale(l)}
          className={cn(
            "cursor-pointer rounded-md px-2.5 py-1 transition-colors duration-200",
            locale === l
              ? "bg-primary text-white"
              : "text-muted hover:text-foreground",
          )}
        >
          {l === "zh" ? "中文" : "EN"}
        </button>
      ))}
    </div>
  );
}
