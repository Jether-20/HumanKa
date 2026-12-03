export function getEmailDeliveryConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || process.env.SENDER_EMAIL?.trim();
  if (!apiKey || !from) throw new Error("Email delivery is not configured.");
  return { apiKey, from };
}

async function sendEmail(email: string, subject: string, text: string, failure: string) {
  const { apiKey, from } = getEmailDeliveryConfig();

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [email], subject, text }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(failure);
}

export async function sendVerificationMessage(email: string, url: string) {
  await sendEmail(
    email,
    "Verify your HumanKa email",
    `Verify your email to start using HumanKa:\n\n${url}\n\nThis link expires in 3 minutes and can only be used once. If you did not register, you can ignore this email.`,
    "Could not send the verification email.",
  );
}

export async function sendVaultResetMessage(email: string, url: string) {
  await sendEmail(
    email,
    "Reset your HumanKa vault password",
    `Someone asked to reset the password of your HumanKa Confidential vault. Open this link while signed in to choose a new one:\n\n${url}\n\nYour saved entries are kept. This link expires in 30 minutes and can only be used once. If you did not ask for this, you can ignore this email; your vault password stays the same.`,
    "Could not send the reset email.",
  );
}
