"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { apiGet, apiList, ApiClientError } from "@/lib/api-client";
import type { SerializedRepo, SerializedUser } from "@/lib/types/api";
import { formatDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/cn";

const filters = ["", "pending_confirm", "active", "error"] as const;

export function ReposPageClient() {
  const { t, locale } = useI18n();
  const [user, setUser] = useState<SerializedUser | null>(null);
  const [repos, setRepos] = useState<SerializedRepo[]>([]);
  const [filter, setFilter] = useState<(typeof filters)[number]>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [me, list] = await Promise.all([
        apiGet<SerializedUser>("/api/user/me"),
        apiList<SerializedRepo>(
          `/api/repos?pageSize=50${filter ? `&status=${filter}` : ""}`,
        ),
      ]);
      setUser(me);
      setRepos(list.data);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : t.common.error);
    } finally {
      setLoading(false);
    }
  }, [filter, t.common.error]);

  useEffect(() => {
    load();
  }, [load]);

  const statusLabel = (s: string) =>
    (t.status as Record<string, string>)[s] ?? s;

  const quotaText =
    user?.repoLimit != null
      ? t.repos.quota
          .replace("{count}", String(user.repoCount))
          .replace("{limit}", String(user.repoLimit))
      : null;

  return (
    <div>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.repos.title}</h1>
          {quotaText && (
            <p className="mt-1 text-sm text-muted">{quotaText}</p>
          )}
        </div>
        <Link
          href="/repos/connect"
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {t.repos.connectCta}
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {filters.map((f) => {
          const label =
            f === ""
              ? t.repos.filterAll
              : f === "pending_confirm"
                ? t.repos.filterPending
                : f === "active"
                  ? t.repos.filterActive
                  : t.repos.filterError;
          return (
            <button
              key={f || "all"}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                "cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-200",
                filter === f
                  ? "bg-primary text-white"
                  : "border border-border bg-surface text-muted hover:text-foreground",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <Alert className="mb-6">{error}</Alert>
      )}

      {loading ? (
        <p className="text-muted">{t.common.loading}</p>
      ) : repos.length === 0 ? (
        <Card className="text-center">
          <p className="text-muted">{t.repos.empty}</p>
          <Link
            href="/repos/connect"
            className="mt-4 inline-flex cursor-pointer text-sm font-medium text-primary hover:text-primary-hover"
          >
            {t.repos.connectCta}
          </Link>
        </Card>
      ) : (
        <ul className="grid gap-4">
          {repos.map((repo) => (
            <li key={repo.id}>
              <Card className="transition-colors duration-200 hover:border-primary/30">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{repo.fullName}</h2>
                      <StatusBadge
                        status={repo.status}
                        label={statusLabel(repo.status)}
                      />
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      {t.repos.lastSync}:{" "}
                      {formatDateTime(repo.lastSyncedAt, locale)}
                    </p>
                    {repo.baselineLanguage && (
                      <p className="mt-1 text-sm text-muted">
                        {repo.baselineFilePath} · {repo.targetLanguages.length}{" "}
                        targets
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {repo.status === "pending_confirm" ? (
                      <Link
                        href={`/repos/${repo.id}/confirm`}
                        className="inline-flex cursor-pointer items-center rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-hover"
                      >
                        {t.repos.confirmNow}
                      </Link>
                    ) : (
                      <Link
                        href={`/repos/${repo.id}`}
                        className="inline-flex cursor-pointer items-center rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-primary-muted"
                      >
                        {t.repos.viewDetail}
                      </Link>
                    )}
                    <a
                      href={`https://github.com/${repo.fullName}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm text-muted hover:text-foreground"
                    >
                      <ExternalLink className="h-4 w-4" aria-hidden />
                      GitHub
                    </a>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
