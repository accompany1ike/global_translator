"use client";

import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import {
  apiGet,
  apiMutate,
  ApiClientError,
} from "@/lib/api-client";
import type { SerializedUser } from "@/lib/types/api";
import { Card } from "@/components/ui/card";
import { Label, Input, Checkbox } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";

export function SettingsForm() {
  const { t } = useI18n();
  const [user, setUser] = useState<SerializedUser | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<SerializedUser>("/api/user/me")
      .then((u) => {
        setUser(u);
        setModel(u.openrouterModel);
        setNotifyEmail(u.notifyEmail);
      })
      .catch((e) =>
        setError(e instanceof ApiClientError ? e.message : t.common.error),
      )
      .finally(() => setLoading(false));
  }, [t.common.error]);

  async function saveKey(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await apiMutate("/api/user/api-key", "POST", { apiKey });
      setApiKey("");
      const u = await apiGet<SerializedUser>("/api/user/me");
      setUser(u);
      setMessage(t.settings.saved);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : t.common.error,
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeKey() {
    setSaving(true);
    setError(null);
    try {
      await apiMutate("/api/user/api-key", "DELETE");
      const u = await apiGet<SerializedUser>("/api/user/me");
      setUser(u);
      setMessage(t.settings.saved);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : t.common.error,
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const u = await apiMutate<SerializedUser>("/api/user/settings", "PATCH", {
        openrouterModel: model,
        notifyEmail,
      });
      setUser(u);
      setMessage(t.settings.saved);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : t.common.error,
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-muted">{t.common.loading}</p>;
  }

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-bold">{t.settings.title}</h1>
      {user && (
        <p className="mt-2 text-sm text-muted">
          @{user.githubLogin} ·{" "}
          <StatusBadge
            status={user.plan}
            label={user.plan === "pro" ? t.common.planPro : t.common.planFree}
          />
        </p>
      )}

      {error && <Alert className="mt-6">{error}</Alert>}
      {message && (
        <Alert variant="success" className="mt-6">
          {message}
        </Alert>
      )}

      <Card className="mt-8">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" aria-hidden />
          <h2 className="font-semibold">{t.settings.apiKey}</h2>
        </div>
        <p className="mb-4 text-sm text-muted">
          {user?.hasOpenrouterKey ? t.settings.keySaved : t.settings.keyMissing}
          {" · "}
          {t.settings.apiKeyHint}
        </p>
        <form onSubmit={saveKey} className="space-y-4">
          <div>
            <Label htmlFor="apiKey">OpenRouter API Key</Label>
            <Input
              id="apiKey"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-or-..."
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving || !apiKey}>
              {t.settings.saveKey}
            </Button>
            {user?.hasOpenrouterKey && (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={removeKey}
              >
                {t.settings.removeKey}
              </Button>
            )}
          </div>
        </form>
      </Card>

      <Card className="mt-6">
        <form onSubmit={saveSettings} className="space-y-4">
          <div>
            <Label htmlFor="model">{t.settings.model}</Label>
            <Input
              id="model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
            />
            {t.settings.notify}
          </label>
          <Button type="submit" disabled={saving}>
            {saving ? t.common.saving : t.settings.save}
          </Button>
        </form>
      </Card>
    </div>
  );
}
