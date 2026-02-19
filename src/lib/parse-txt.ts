/**
 * Parse TXT reference files: lines starting with -, •, or * as bullets.
 * Optional headers like ## Section name to group bullets.
 */

export interface TxtBulletGroup {
  header?: string;
  bullets: string[];
}

const BULLET_START = /^[\s]*[-•*]\s+/;
const HEADER_LINE = /^#+\s*(.+)$/;

export function parseTxtBullets(txt: string): TxtBulletGroup[] {
  const lines = txt.split(/\r?\n/);
  const groups: TxtBulletGroup[] = [];
  let current: TxtBulletGroup = { bullets: [] };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const headerMatch = trimmed.match(HEADER_LINE);
    if (headerMatch) {
      if (current.bullets.length > 0) {
        groups.push(current);
        current = { bullets: [] };
      }
      current.header = headerMatch[1].trim();
      continue;
    }

    if (BULLET_START.test(trimmed) || trimmed.startsWith("- ") || trimmed.startsWith("• ")) {
      const bullet = trimmed.replace(/^[\s]*[-•*]\s+/, "").trim();
      if (bullet.length > 0) current.bullets.push(bullet);
    }
  }

  if (current.bullets.length > 0 || current.header) {
    groups.push(current);
  }

  return groups;
}

/** Flatten all bullets from one or more TXT contents */
export function flattenTxtBullets(txtContents: string[]): string[] {
  const out: string[] = [];
  for (const txt of txtContents) {
    const groups = parseTxtBullets(txt);
    for (const g of groups) out.push(...g.bullets);
  }
  return out;
}
