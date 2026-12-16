/**
 * The anchor id a heading's text becomes. Shared by the Markdown renderer, "On this page" and the changelog's
 * "Earlier releases" lines, so an old link into a release that is now a line still lands on it.
 */
export const slug = (s: string) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[`*_]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
