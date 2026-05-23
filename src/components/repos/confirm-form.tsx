"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PRESET_LANGUAGES, targetLanguagesForBaseline } from "@/lib/constants";
import { useI18n } from "@/lib/i18n/context";
import {
  apiGet,
  apiMutate,
  ApiClientError,
} from "@/lib/api-client";
import type { SerializedRepo, SerializedUser } from "@/lib/types/api";
import { Card } from "@/components/ui/card";
import { Label, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";

export function ConfirmForm({ repoId }: { repoId: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [repo, setRepo] = useState<SerializedRepo | null>(null);
  const [user, setUser] = useState<SerializedUser | null>(null);
  const [baseline, setBaseline] = useState("zh-CN");
  const [targets, setTargets] = useState<string[]>([]);
  const [model, setModel] = useState("openai/gpt-4o-mini");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const [detail, me] = await Promise.all([
          apiGet<SerializedRepo>(`/api/repos/${repoId}`),
          apiGet<SerializedUser>("/api/user/me"),
        ]);
        setRepo(detail);
        setUser(me);
        const bl = detail.baselineLanguage ?? "zh-CN";
        setBaseline(bl);
        setTargets(
          detail.targetLanguages.length
            ? detail.targetLanguages
            : targetLanguagesForBaseline(bl),
        );
        setModel(
          detail.openrouterModel ?? me.openrouterModel ?? "openai/gpt-4o-mini",
        );
      } catch (e) {
        setError(e instanceof ApiClientError ? e.message : t.common.error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [repoId, t.common.error]);

  function toggleTarget(lang: string) {
    if (lang === baseline) return;
    setTargets((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang],
    );
  }

  function onBaselineChange(lang: string) {
    setBaseline(lang);
    setTargets(targetLanguagesForBaseline(lang));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (user?.plan === "free" && !user.hasOpenrouterKey) {
      setError(t.confirm.needApiKey);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiMutate(`/api/repos/${repoId}/confirm`, "POST", {
        baselineLanguage: baseline,
        targetLanguages: targets,
        openrouterModel: model,
      });
      router.push(`/repos/${repoId}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : t.common.error,
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p className="text-muted">{t.common.loading}</p>;
  }

  const needsKey = user?.plan === "free" && !user.hasOpenrouterKey;

  return (
    <div>
      <Link
        href="/repos"
        className="mb-6 inline-flex cursor-pointer items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t.repoDetail.back}
      </Link>

      <h1 className="text-2xl font-bold">{t.confirm.title}</h1>
      <p className="mt-2 text-muted">{t.confirm.subtitle}</p>
      {repo && (
        <p className="mt-1 font-medium text-foreground">{repo.fullName}</p>
      )}

      {needsKey && (
        <Alert className="mt-6">
          {t.confirm.needApiKey}{" "}
          <Link href="/settings" className="font-medium underline">
            {t.confirm.goSettings}
          </Link>
        </Alert>
      )}

      {error && <Alert className="mt-6">{error}</Alert>}

      <Card className="mt-8">
        <form onSubmit={onSubmit} className="space-y-6">
          <div>
            <Label htmlFor="baseline">{t.confirm.baseline}</Label>
            <select
              id="baseline"
              value={baseline}
              onChange={(e) => onBaselineChange(e.target.value)}
              className="mt-1 w-full cursor-pointer rounded-lg border border-border bg-surface px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              {PRESET_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">
              {t.confirm.targets}
            </legend>
            <div className="flex flex-wrap gap-2">
              {PRESET_LANGUAGES.filter((l) => l !== baseline).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleTarget(lang)}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm transition-colors duration-200 ${
                    targets.includes(lang)
                      ? "border-primary bg-primary-muted text-primary"
                      : "border-border text-muted hover:border-primary/50"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <Label htmlFor="model">{t.confirm.model}</Label>
            <Input
              id="model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="openai/gpt-4o-mini"
            />
          </div>

          <Button type="submit" disabled={submitting || needsKey} size="lg">
            {submitting ? t.common.saving : t.confirm.submit}
          </Button>
        </form>
      </Card>
    </div>
  );
}
