import "server-only";

/** Transactional email via Resend's REST API. Silently skipped when RESEND_API_KEY is not set. */
export async function sendEmail(to: string | undefined | null, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Digital Heroes Print <onboarding@resend.dev>", to, subject, html }),
    });
  } catch (e) {
    console.error("email failed", e);
  }
}

export const notifyAdmin = (subject: string, html: string) => sendEmail(process.env.ADMIN_EMAIL, subject, html);

export const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
