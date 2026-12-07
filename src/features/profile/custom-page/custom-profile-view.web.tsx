/** Web build: the design in a sandboxed frame. No scripts; links open in a new tab. */
export function CustomProfileView({ html, background }: { html: string; origin: string; background: string }) {
  const doc = html.replace(/<a\b/gi, '<a target="_blank" rel="noopener noreferrer nofollow"');
  return (
    <iframe
      title="Profile"
      srcDoc={doc}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      style={{ flex: 1, width: '100%', border: 0, background }}
    />
  );
}
