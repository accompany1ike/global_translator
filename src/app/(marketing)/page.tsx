"use client";

import Link from "next/link";
import { signIn, useSession } from "next-auth/react";
import { Languages, Zap, GitBranch, Blocks } from "lucide-react";
import { GitHubIcon } from "@/components/icons/github";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const features = [
  { key: "feature1" as const, icon: GitHubIcon },
  { key: "feature2" as const, icon: Blocks },
  { key: "feature3" as const, icon: Languages },
  { key: "feature4" as const, icon: GitBranch },
] as const;

export default function LandingPage() {
  const { t } = useI18n();
  const { data: session } = useSession();
  const l = t.landing;

  return (
    <main className="pt-12">
      <section className="mx-auto max-w-3xl text-center">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-muted px-3 py-1 text-sm font-medium text-primary">
          <Zap className="h-4 w-4" aria-hidden />
          {t.tagline}
        </p>
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          {l.heroTitle}
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-muted">{l.heroSubtitle}</p>
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          {session ? (
            <Link
              href="/repos"
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-base font-medium text-white transition-colors duration-200 hover:bg-primary-hover"
            >
              {l.ctaDashboard}
            </Link>
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={() => signIn("github", { callbackUrl: "/repos" })}
            >
              <GitHubIcon className="h-5 w-5" />
              {l.ctaPrimary}
            </Button>
          )}
        </div>
      </section>

      <section className="mt-24">
        <h2 className="mb-10 text-center text-2xl font-semibold">{l.featuresTitle}</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {features.map(({ key, icon: Icon }) => (
            <Card
              key={key}
              className="transition-colors duration-200 hover:border-primary/30"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary-muted text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-semibold text-foreground">
                {l[`${key}Title`]}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {l[`${key}Desc`]}
              </p>
            </Card>
          ))}
        </div>
      </section>

      <footer className="mt-24 border-t border-border pt-8 text-center text-sm text-muted">
        © {new Date().getFullYear()} {t.brand} · translithub.com
      </footer>
    </main>
  );
}
