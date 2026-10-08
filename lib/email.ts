export function getEmailDeliveryConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || process.env.SENDER_EMAIL?.trim();
  if (!apiKey || !from) throw new Error("Email delivery is not configured.");
  return { apiKey, from };
}

export async function sendVerificationMessage(email: string, url: string) {
  const { apiKey, from } = getEmailDeliveryConfig();

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Verify your HumanKa email",
      text: `Verify your email to start using HumanKa:\n\n${url}\n\nThis link expires in 3 minutes and can only be used once. If you did not register, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Could not send the verification email.");
}
