export type ContentPart = { text: string } | { text: string; href: string };

// http(s) URLs and bare "www." addresses, up to the next whitespace or quote.
const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
// Sentence punctuation directly after a link belongs to the sentence.
const TRAILING = /[.,;:!?'"*]+$/;

/** The link as an openable address, or null if it is not a safe http(s) URL. */
function href(candidate: string): string | null {
  try {
    const url = new URL(/^www\./i.test(candidate) ? `https://${candidate}` : candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Drop trailing punctuation and closing brackets that have no opening match. */
function trim(candidate: string): string {
  let link = candidate.replace(TRAILING, "");
  for (const [open, close] of [["(", ")"], ["[", "]"]]) {
    while (link.endsWith(close) && link.split(close).length > link.split(open).length) {
      link = link.slice(0, -1).replace(TRAILING, "");
    }
  }
  return link;
}

/** Splits entry content into plain text and links, keeping every character. */
export function splitLinks(content: string): ContentPart[] {
  const parts: ContentPart[] = [];
  let last = 0;
  for (const match of content.matchAll(LINK)) {
    const link = trim(match[0]);
    const target = href(link);
    if (!target) continue;
    if (match.index > last) parts.push({ text: content.slice(last, match.index) });
    parts.push({ text: link, href: target });
    last = match.index + link.length;
  }
  if (last < content.length) parts.push({ text: content.slice(last) });
  return parts;
}

/** Distinct links in the order they first appear. */
export function findLinks(content: string): string[] {
  return [...new Set(splitLinks(content).flatMap((part) => ("href" in part ? [part.href] : [])))];
}
