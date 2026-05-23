"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { apiGet, ApiClientError } from "@/lib/api-client";
import { useI18n } from "@/lib/i18n/context";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";

export default function ConnectRepoPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function redirect() {
      try {
        const { url } = await apiGet<{ url: string }>("/api/github/install-url");
        if (!cancelled) window.location.href = url;
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof ApiClientError ? e.message : t.common.error,
          );
        }
      }
    }

    redirect();
    return () => {
      cancelled = true;
    };
  }, [t.common.error]);

  return (
    <Card className="mx-auto max-w-lg text-center">
      {error ? (
        <Alert>{error}</Alert>
      ) : (
        <>
          <Loader2
            className="mx-auto h-8 w-8 animate-spin text-primary"
            aria-hidden
          />
          <p className="mt-4 text-muted">{t.common.loading}</p>
          <button
            type="button"
            className="mt-4 cursor-pointer text-sm text-primary hover:underline"
            onClick={() => router.push("/repos")}
          >
            {t.repoDetail.back}
          </button>
        </>
      )}
    </Card>
  );
}
