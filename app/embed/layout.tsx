import type { Metadata } from 'next';
import { EmbedSurface } from '@/components/base/surface';

/**
 * An embedded view is framed by a host and never installed, so this branch takes away the install entries the root
 * layout gives every page. Next merges metadata shallowly: `appleWebApp: false` drops the launch pictures and the
 * apple-web-app tags, and `manifest: null` drops the manifest link. `other` merges by name, so the root's
 * apple-mobile-web-app-capable tag is replaced by an empty value, which Next emits as no tag. The title, description
 * and viewport stay the root's.
 */
export const metadata: Metadata = {
  appleWebApp: false,
  manifest: null,
  other: { 'apple-mobile-web-app-capable': '' },
};

/**
 * MCP App views. Each route is a `ui://` resource's document: an MCP server serves it (or its built HTML) as
 * `text/html;profile=mcp-app` and names it in a tool's `_meta.ui.resourceUri`. No shell: the host frames it.
 */
export default function EmbedLayout({ children }: { children: React.ReactNode }) {
  return <EmbedSurface>{children}</EmbedSurface>;
}
