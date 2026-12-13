export type Block =
  | { type: 'text'; text: string }
  | { type: 'image'; src: string; caption: string }
  | { type: 'video'; src: string; caption: string };

export type Story = {
  id: string;
  title: string;
  video: string;
  poster: string;
  blocks: Block[];
};

const MEDIA_RE = /^\s*(?:[-*•]\s*)?(صورة|فيديو|image|video|img)\s*[:：]\s*(.+?)\s*$/i;

function slugify(s: string): string {
  return (s || '').trim()
    .replace(/[\s\u200e\u200f]+/g, '-')
    .replace(/[^\p{L}\p{N}\-_]/gu, '')
    .slice(0, 64) || 'story';
}

function isImageKey(k: string): boolean {
  const t = k.toLowerCase();
  return t === 'صورة' || t === 'image' || t === 'img';
}

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.split(/\r?\n/);
  let buf: string[] = [];

  const flush = () => {
    const raw = buf.join('\n').trim();
    buf = [];
    if (!raw) return;
    raw.split(/\n[ \t]*\n/).forEach((p) => {
      const t = p.replace(/\s*\n\s*/g, ' ').trim();
      if (t) blocks.push({ type: 'text', text: t });
    });
  };

  for (const line of lines) {
    const m = line.match(MEDIA_RE);
    if (m) {
      flush();
      const parts = m[2].split('|');
      const src = parts[0].trim().replace(/^\[|\]$/g, '');
      const caption = parts.slice(1).join('|').trim();
      if (src) blocks.push({ type: isImageKey(m[1]) ? 'image' : 'video', src, caption });
      continue;
    }
    buf.push(line);
  }
  flush();
  return blocks;
}

export function parseStories(text: string): Story[] {
  const out: Story[] = [];
  const chunks = text.split(/^[ \t]*==[ \t]*/m);
  for (let c = 1; c < chunks.length; c++) {
    const lines = chunks[c].split(/\r?\n/);
    const title = (lines[0] || '').trim();
    if (!title) continue;
    const meta: Record<string, string> = {};
    let i = 1;
    for (; i < lines.length; i++) {
      if (/^\s*---\s*$/.test(lines[i])) { i++; break; }
      const m = lines[i].match(/^\s*([^\s:：]{1,20})\s*[:：]\s*(.+)$/);
      if (m) meta[m[1].toLowerCase()] = m[2].trim();
    }
    out.push({
      id: slugify(title),
      title,
      video: meta.video || meta['فيديو'] || '',
      poster: meta.poster || meta['صورة'] || '',
      blocks: parseBlocks(lines.slice(i).join('\n')),
    });
  }
  return out;
}

export function excerpt(story: Story): string {
  const first = story.blocks.find((b) => b.type === 'text') as { type: 'text'; text: string } | undefined;
  if (!first) return '';
  const t = first.text;
  return t.length > 105 ? t.slice(0, 105).replace(/\s+\S*$/, '') + '…' : t;
}

export function wordCount(story: Story): number {
  return story.blocks.reduce((n, b) => (b.type === 'text' ? n + b.text.split(/\s+/).length : n), 0);
}

/** يقسّم البلوكات على سكاشن بحيث تبقى الشاشة فيها فيديو ورا الكلام */
export function sectionize(blocks: Block[], maxSections = 8): Block[][] {
  const sections: Block[][] = [];
  let cur: Block[] = [];
  let texts = 0;
  for (const b of blocks) {
    cur.push(b);
    if (b.type === 'text') texts++;
    if (texts >= 2) { sections.push(cur); cur = []; texts = 0; }
  }
  if (cur.length) sections.push(cur);
  if (sections.length <= maxSections) return sections;

  const merged: Block[][] = [];
  const per = Math.ceil(sections.length / maxSections);
  for (let i = 0; i < sections.length; i += per) {
    merged.push(([] as Block[]).concat(...sections.slice(i, i + per)));
  }
  return merged;
}
