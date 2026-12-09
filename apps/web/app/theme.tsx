'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    function sync() {
      const saved = localStorage.getItem('pravah-theme');
      if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
      setDark(saved === 'dark' || (saved !== 'light' && preference.matches));
    }
    sync();
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);

  return <button type="button" className="theme-toggle" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    onClick={() => {
      const mode = dark ? 'light' : 'dark';
      document.documentElement.dataset.theme = mode;
      localStorage.setItem('pravah-theme', mode);
      setDark(!dark);
    }}>
    {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
  </button>;
}
