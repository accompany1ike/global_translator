"use client";

import Link from "next/link";
import { signIn, useSession } from "next-auth/react";
import { GitHubIcon } from "@/components/icons/github";
import { useI18n } from "@/lib/i18n/context";
import { LocaleSwitcher } from "./locale-switcher";
import { Button } from "@/components/ui/button";

export function MarketingHeader() {
  const { t } = useI18n();
  const { data: session } = useSession();

  return (
    <header className="sticky top-4 z-50 mx-auto flex max-w-6xl items-center justify-between rounded-2xl border border-border bg-surface/90 px-4 py-3 shadow-sm backdrop-blur-md sm:px-6">
      <Link href="/" className="flex items-center gap-2 font-semibold text-foreground">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">
          T
        </span>
        <span>{t.brand}</span>
      </Link>
      <div className="flex items-center gap-3">
        <LocaleSwitcher />
        {session ? (
          <Link
            href="/repos"
            className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-white transition-colors duration-200 hover:bg-primary-hover"
          >
            {t.landing.ctaDashboard}
          </Link>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={() => signIn("github", { callbackUrl: "/repos" })}
          >
            <GitHubIcon className="h-4 w-4" />
            {t.nav.signIn}
          </Button>
        )}
      </div>
    </header>
  );
}
