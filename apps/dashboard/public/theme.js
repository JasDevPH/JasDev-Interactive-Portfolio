// Follow the OS colour scheme before first paint (external file so the CSP needs no inline script).
try {
  if (window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.add('dark');
} catch {
  /* ignore */
}
