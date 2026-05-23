"use client";

import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import {
  apiList,
  apiMutate,
  ApiClientError,
} from "@/lib/api-client";
import type { AdminUserRow } from "@/lib/types/api";
import { formatDateTime } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function AdminUsersTable() {
  const { t, locale } = useI18n();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await apiList<AdminUserRow>("/api/admin/users?pageSize=50");
      setUsers(data);
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : t.common.error);
    } finally {
      setLoading(false);
    }
  }, [t.common.error]);

  useEffect(() => {
    load();
  }, [load]);

  async function setPlan(userId: string, plan: "free" | "pro") {
    setUpdating(userId);
    try {
      await apiMutate(`/api/admin/users/${userId}/plan`, "PATCH", { plan });
      await load();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : t.common.error);
    } finally {
      setUpdating(null);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">{t.admin.title}</h1>

      {error && <Alert className="mt-6">{error}</Alert>}

      {loading ? (
        <p className="mt-8 text-muted">{t.common.loading}</p>
      ) : (
        <Card className="mt-8 overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-border bg-primary-muted/30">
              <tr>
                <th className="px-4 py-3 font-medium">{t.admin.login}</th>
                <th className="px-4 py-3 font-medium">{t.admin.plan}</th>
                <th className="px-4 py-3 font-medium">{t.admin.repos}</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={u.id}
                  className="border-b border-border last:border-0"
                >
                  <td className="px-4 py-3 font-medium">{u.githubLogin}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={u.plan}
                      label={
                        u.plan === "pro"
                          ? t.common.planPro
                          : t.common.planFree
                      }
                    />
                  </td>
                  <td className="px-4 py-3">{u.repoCount}</td>
                  <td className="px-4 py-3 text-muted">
                    {formatDateTime(u.createdAt, locale)}
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={updating === u.id}
                      onClick={() =>
                        setPlan(u.id, u.plan === "pro" ? "free" : "pro")
                      }
                    >
                      {u.plan === "pro"
                        ? t.admin.switchFree
                        : t.admin.switchPro}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
