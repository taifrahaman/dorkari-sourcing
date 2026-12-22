function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

/**
 * Convert an enriched HTML description fragment into clean Markdown
 * compatible with Markdown textarea editors (headings, bold, bullets, links).
 */
export function htmlToMarkdown(html: string): string {
  if (!html) return "";

  let md = html.trim();

  // Links: <a href="url">text</a> -> [text](url)
  md = md.replace(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, href: string, text: string) => `[${text.trim()}](${href.trim()})`,
  );

  // Bold & italic
  md = md.replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, "**$1**");
  md = md.replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, "*$1*");

  // Headings -> ### heading
  md = md.replace(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi, "\n\n### $1\n\n");

  // Line breaks
  md = md.replace(/<br\s*\/?>/gi, "\n");

  // List items -> - item
  md = md.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, content: string) => {
    const clean = content.replace(/\s+/g, " ").trim();
    return `\n- ${clean}`;
  });

  // Lists & paragraphs -> blank-line separation
  md = md.replace(/<\/?(?:ul|ol)\b[^>]*>/gi, "\n");
  md = md.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_, content: string) => {
    const clean = content.replace(/\s+/g, " ").trim();
    return clean ? `\n\n${clean}\n\n` : "";
  });

  // Strip any remaining HTML tags
  md = md.replace(/<[^>]+>/g, "");

  // Decode entities and normalize whitespace/newlines
  md = decodeEntities(md)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return md;
}
