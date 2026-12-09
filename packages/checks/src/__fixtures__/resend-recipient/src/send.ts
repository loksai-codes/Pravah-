import { resend } from './resend';

interface Options { to: string; subject: string; text: string }

const emailFor = (opts: Options) => {
  const { to, subject, text } = opts;
  const base = { to: to.trim(), from: 'team@example.com', subject };
  return { ...base, text };
};

export async function sendEmail(opts: Options) {
  if (!resend) return;
  return await resend.emails.send(emailFor(opts));
}
