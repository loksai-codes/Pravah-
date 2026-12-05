'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useTransition } from 'react';

export function RefreshStatus() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    if (pending) return;
    const refresh = window.setTimeout(() => startTransition(() => router.refresh()), 2500);
    return () => window.clearTimeout(refresh);
  }, [pending, router, startTransition]);
  return null;
}
