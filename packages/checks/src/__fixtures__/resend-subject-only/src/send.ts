import { resend } from './resend';

export async function sendDigest(subject: string) {
  if (!resend) return;
  return await resend.emails.send({ to: 'ops@example.com', from: 'team@example.com', subject, text: 'Weekly digest' });
}
