import { RepoDetailClient } from "@/components/repos/repo-detail-client";

export default async function RepoDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RepoDetailClient repoId={id} />;
}
