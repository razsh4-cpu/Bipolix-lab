// Short readable label for a saved link: the site name, e.g. "amazon.com".
export function linkLabel(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

// A record's "קישור" field, opened in a new tab.
export function ExternalLink({ href }: { href: string | null | undefined }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-700 underline">
      <span aria-hidden="true">🔗</span>
      <span dir="ltr">{linkLabel(href)}</span>
    </a>
  );
}
