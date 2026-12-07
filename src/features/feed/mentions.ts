/** Same rule as the server (apps/core/notifications.py MENTION_RE): not after a word character, @, / or dot. */
const MENTION = /(?<![\w@/.])@([A-Za-z0-9_-]{1,30})/g;

export interface MentionPart {
  text: string;
  handle?: string;
}

/** Split text into plain runs and @mentions. */
export function mentionParts(text: string): MentionPart[] {
  const parts: MentionPart[] = [];
  let last = 0;
  for (const match of text.matchAll(MENTION)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: match[0], handle: match[1] });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
