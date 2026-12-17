/**
 * The two ways the offline runtime moves a page: opening another page or reloading this one. Kept together so a test
 * can see where the runtime would go without a browser navigating, and so every move goes through one place.
 */
export function goTo(href: string): void {
  window.location.assign(href);
}

export function reloadPage(): void {
  window.location.reload();
}
