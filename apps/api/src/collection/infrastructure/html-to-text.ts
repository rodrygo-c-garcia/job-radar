import { type CheerioAPI, load } from 'cheerio';

type HtmlNode = ReturnType<ReturnType<CheerioAPI['root']>['contents']>[number];

const BLOCKS = new Set(
  'p div h1 h2 h3 h4 h5 h6 ul ol table tr td th'.split(' '),
);

/** Plain text of an HTML fragment, keeping paragraphs and list items apart. */
export function htmlToText(html: string): string {
  const $ = load(html, null, false);
  return render($.root().contents().toArray())
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function render(nodes: HtmlNode[]): string {
  return nodes.map(renderNode).join('').replace(/ {2,}/g, ' ');
}

function renderNode(node: HtmlNode): string {
  if (node.type === 'text') return node.data.replace(/\s+/g, ' ');
  // Skips comments, scripts and styles.
  if (node.type !== 'tag') return '';
  if (node.name === 'br') return '\n';

  const content = render(node.children);
  if (node.name === 'li') {
    // Pages wrap the item text in paragraphs: keep each item compact.
    return `\n- ${content.trim().replace(/\n\s*\n/g, '\n')}`;
  }
  return BLOCKS.has(node.name) ? `\n\n${content}\n\n` : content;
}
