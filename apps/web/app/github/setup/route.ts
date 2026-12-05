import { redirect } from 'next/navigation';

export function GET() {
  redirect('/github/finish');
}
