import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendProjectOtp({ to, projectSlug, purpose, code }) {
  const fromAddress = process.env.RESEND_FROM_EMAIL || "noreply@shizuka-research.in";
  const label = purpose === "signup" ? "Account Verification" : "Login Verification";

  return resend.emails.send({
    from: fromAddress,
    to,
    subject: `[${projectSlug}] ${label} OTP`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>${projectSlug}</h2>
        <p>Your ${label.toLowerCase()} OTP is:</p>
        <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">${code}</p>
        <p>This code expires in 10 minutes. Do not share it with anyone.</p>
      </div>
    `,
  });
}