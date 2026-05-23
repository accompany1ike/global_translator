import { Resend } from "resend";

export async function sendSyncErrorEmail(opts: {
  to: string;
  repoFullName: string;
  branch: string;
  errorMessage: string;
  jobId: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY not set, skip email");
    return;
  }
  const resend = new Resend(apiKey);
  const baseUrl = process.env.AUTH_URL ?? "https://translithub.com";
  await resend.emails.send({
    from: process.env.EMAIL_FROM ?? "TranslitHub <noreply@translithub.com>",
    to: opts.to,
    subject: `[TranslitHub] Sync failed: ${opts.repoFullName}`,
    html: `<p>Repository <strong>${opts.repoFullName}</strong> failed to sync on branch <code>${opts.branch}</code>.</p>
<p>${opts.errorMessage}</p>
<p><a href="${baseUrl}/repos">Open Dashboard</a></p>`,
    headers: {
      "X-Entity-Ref-ID": `sync-error/${opts.jobId}`,
    },
  });
}
