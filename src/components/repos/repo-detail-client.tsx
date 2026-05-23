"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  apiGet,
  apiList,
  apiMutate,
  ApiClientError,
} from "@/lib/api-client";
import type { SerializedJob, SerializedRepo } from "@/lib/types/api";
import { formatDateTime, shortSha } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function RepoDetailClient({ repoId }: { repoId: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [repo, setRepo] = useState<SerializedRepo | null>(null);
  const [jobs, setJobs] = useState<SerializedJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, jobList] = await Promise.all([
        apiGet<SerializedRepo>(`/api/repos/${repoId}`),
        apiList<SerializedJob>(`/api/repos/${repoId}/jobs?pageSize=20`),
      ]);
      setRepo(detail);
      setJobs(jobList.data);

      if (detail.status === "pending_confirm") {
        router.replace(`/repos/${repoId}/confirm`);
      }
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : t.common.error);
    } finally {
      setLoading(false);
    }
  }, [repoId, router, t.common.error]);

  useEffect(() => {
    load();
  }, [load]);

  async function runSync(fullSync: boolean) {
    setActionLoading(true);
    setMessage(null);
    setError(null);
    try {
      await apiMutate(`/api/repos/${repoId}/sync`, "POST", { fullSync });
      setMessage(fullSync ? "Full sync started" : "Sync started");
      await load();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : t.common.error);
    } finally {
      setActionLoading(false);
    }
  }

  async function runRetry() {
    setActionLoading(true);
    setError(null);
    try {
      await apiMutate(`/api/repos/${repoId}/retry`, "POST", {});
      setMessage("Retry queued");
      await load();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : t.common.error);
    } finally {
      setActionLoading(false);
    }
  }

  const statusLabel = (s: string) =>
    (t.status as Record<string, string>)[s] ?? s;

  if (loading) {
    return <p className="text-muted">{t.common.loading}</p>;
  }

  if (!repo) {
    return error ? <Alert>{error}</Alert> : null;
  }

  const hasFailed = jobs.some((j) => j.status === "failed") || repo.status === "error";

  return (
    <div>
      <Link
        href="/repos"
        className="mb-6 inline-flex cursor-pointer items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t.repoDetail.back}
      </Link>

      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{repo.fullName}</h1>
            <StatusBadge
              status={repo.status}
              label={statusLabel(repo.status)}
            />
          </div>
          {repo.installation && (
            <p className="mt-1 text-sm text-muted">
              {repo.installation.accountType}: {repo.installation.accountLogin}
            </p>
          )}
        </div>
        <a
          href={`https://github.com/${repo.fullName}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex cursor-pointer items-center gap-1 text-sm text-primary hover:text-primary-hover"
        >
          <ExternalLink className="h-4 w-4" aria-hidden />
          {t.repoDetail.github}
        </a>
      </div>

      {error && <Alert className="mb-4">{error}</Alert>}
      {message && (
        <Alert variant="success" className="mb-4">
          {message}
        </Alert>
      )}

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <p className="text-sm text-muted">{t.repoDetail.baseline}</p>
          <p className="mt-1 font-semibold">
            {repo.baselineLanguage ?? "—"}
          </p>
          <p className="mt-1 text-xs text-muted">{repo.baselineFilePath}</p>
        </Card>
        <Card>
          <p className="text-sm text-muted">{t.repoDetail.targets}</p>
          <p className="mt-1 font-semibold">
            {repo.targetLanguages.length > 0
              ? repo.targetLanguages.join(", ")
              : "—"}
          </p>
        </Card>
        <Card>
          <p className="text-sm text-muted">{t.repoDetail.stats}</p>
          <p className="mt-1 font-semibold">
            {repo.stats?.blocksCached ?? 0}
          </p>
          <p className="mt-1 text-xs text-muted">
            {t.repos.lastSync}: {formatDateTime(repo.lastSyncedAt, locale)}
          </p>
        </Card>
      </div>

      <div className="mb-8 flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={actionLoading || repo.status === "syncing"}
          onClick={() => runSync(false)}
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          {t.repoDetail.syncNow}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={actionLoading || repo.status === "syncing"}
          onClick={() => runSync(true)}
        >
          {t.repoDetail.forceRefresh}
        </Button>
        {hasFailed && (
          <Button
            type="button"
            variant="danger"
            disabled={actionLoading}
            onClick={runRetry}
          >
            {t.repoDetail.retry}
          </Button>
        )}
      </div>

      <h2 className="mb-4 text-lg font-semibold">{t.repoDetail.history}</h2>
      {jobs.length === 0 ? (
        <Card>
          <p className="text-muted">{t.repoDetail.noJobs}</p>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border bg-primary-muted/30">
              <tr>
                <th className="px-4 py-3 font-medium">Branch</th>
                <th className="px-4 py-3 font-medium">Commit</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Blocks</th>
                <th className="px-4 py-3 font-medium">Time</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr
                  key={job.id}
                  className="border-b border-border last:border-0"
                >
                  <td className="px-4 py-3">{job.branch}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {shortSha(job.commitSha)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={job.status}
                      label={statusLabel(job.status)}
                    />
                  </td>
                  <td className="px-4 py-3 text-muted">
                    +{job.blocksTranslated} / skip {job.blocksSkipped}
                    {job.blocksFailed > 0 && (
                      <span className="text-danger"> / fail {job.blocksFailed}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted">
                    {formatDateTime(job.createdAt, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {jobs.some((j) => j.errorMessage) && (
            <div className="border-t border-border p-4">
              {jobs
                .filter((j) => j.errorMessage)
                .slice(0, 1)
                .map((j) => (
                  <p key={j.id} className="text-sm text-danger">
                    {j.errorMessage}
                  </p>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
