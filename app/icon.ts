import { accentColours, markLetter, projectLogo } from '@/lib/app-icon';

/**
 * The browser tab's icon: the project's `app.logo` when it is set, so the tab follows the logo when it changes, and
 * otherwise the neutral App mark (the name's first letter, in a project that wears a brand) in the product's accent, read from the tokens at build time. The accent is
 * `app.accent` — the one line a product picks its accent on — and not the resolver's default, which is the same preset
 * only until somebody changes one of them by hand. Dark theme values: tabs sit on browser chrome.
 */
export const contentType = 'image/svg+xml';

export default function Icon() {
  const logo = projectLogo();
  if (logo) return new Response(logo, { headers: { 'Content-Type': contentType } });
  const { fill, ink } = accentColours(), letter = markLetter()?.replace(/[&<>]/g, '');
  if (letter) return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="${fill}"/><text x="12" y="17" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="600" font-size="14" fill="${ink}">${letter}</text></svg>`, { headers: { 'Content-Type': contentType } });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
  <rect width="24" height="24" rx="6.5" fill="${fill}"/>
  <path d="M4.5 15.5 8.2 11.6l3.1 2.4 4.2-5.6 4 3.6" fill="none" stroke="${ink}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M15.5 4.6v14.8" stroke="${ink}" stroke-opacity=".55" stroke-width="1.3" stroke-linecap="round"/>
  <circle cx="15.5" cy="8.4" r="2" fill="${ink}"/>
</svg>`;
  return new Response(svg, { headers: { 'Content-Type': contentType } });
}
