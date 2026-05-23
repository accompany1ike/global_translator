"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import Image from "next/image";
import { LogOut, Settings, Shield, FolderGit2 } from "lucide-react";
import { GitHubIcon } from "@/components/icons/github";
import { useI18n } from "@/lib/i18n/context";
import { LocaleSwitcher } from "./locale-switcher";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

export function DashboardNav() {
  const { t } = useI18n();
  const pathname = usePathname();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "admin";

  const links = [
    { href: "/repos", label: t.nav.repos, icon: FolderGit2 },
    { href: "/settings", label: t.nav.settings, icon: Settings },
    ...(isAdmin
      ? [{ href: "/admin/users", label: t.nav.admin, icon: Shield }]
      : []),
  ];

  return (
    <header className="sticky top-4 z-50 mx-auto mb-8 flex max-w-6xl flex-col gap-4 rounded-2xl border border-border bg-surface/90 px-4 py-3 shadow-sm backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <Link href="/repos" className="flex items-center gap-2 font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-bold text-white">
            T
          </span>
          <span>{t.brand}</span>
        </Link>
        <LocaleSwitcher className="sm:hidden" />
      </div>

      <nav className="flex flex-wrap items-center gap-1" aria-label="Main">
        {links.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200",
              pathname === href || pathname.startsWith(`${href}/`)
                ? "bg-primary-muted text-primary"
                : "text-muted hover:bg-primary-muted/50 hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-3">
        <LocaleSwitcher className="hidden sm:inline-flex" />
        {session?.user?.image && (
          <Image
            src={session.user.image}
            alt=""
            width={32}
            height={32}
            className="rounded-full ring-2 ring-border"
          />
        )}
        <Button type="button" variant="ghost" size="sm" onClick={() => signOut({ callbackUrl: "/" })}>
          <LogOut className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{t.nav.signOut}</span>
        </Button>
        <Link
          href="/repos/connect"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-primary-hover"
        >
          <GitHubIcon className="h-4 w-4" />
          <span className="hidden sm:inline">{t.nav.connect}</span>
        </Link>
      </div>
    </header>
  );
}
