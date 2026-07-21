/** Parse a raw capture: "#tag" tokens become tags, the rest is the body.
 * "read DDIA ch5 #ddia #sysdesign" -> { body: "read DDIA ch5", tags: ["ddia","sysdesign"] } */
export function parseCapture(raw: string): { body: string; tags: string[] } {
  const tags: string[] = [];
  const body = raw
    .replace(/(^|\s)#([\p{L}\d_-]+)/gu, (_, pre, tag) => {
      tags.push(tag.toLowerCase());
      return pre;
    })
    .replace(/\s+/g, " ")
    .trim();
  return { body, tags };
}
