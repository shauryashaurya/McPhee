// Renders a tutorial chapter: GitHub-style heading ids, chapter links open lessons in the app,
// links to repository files become plain text, outside links open in a new tab
import { Marked } from 'marked';

// GitHub's heading anchor: lower case, punctuation dropped, spaces to dashes
export const slug = (text) => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9 _-]/g, '').trim().replace(/ /g, '-');

// "1.1 Host, client, server" is section 1.1; other headings are their slug
export const sectionOf = (text) => /^(\d+\.\d+) /.exec(text)?.[1] ?? slug(text);

// 04-tools.md#41-schemas -> { lesson: 'l4', anchor: '41-schemas' }
export function chapterLink(href) {
  const m = /^(?:\.\/)?(\d\d)-[a-z0-9-]+\.md(?:#(.*))?$/.exec(href);
  return m ? { lesson: 'l' + Number(m[1]), anchor: m[2] ?? '' } : null;
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const marked = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      const inner = this.parser.parseInline(tokens);
      return `<h${depth} id="${slug(text)}" data-section="${esc(sectionOf(text))}">${inner}</h${depth}>\n`;
    },
    link({ href, tokens }) {
      const inner = this.parser.parseInline(tokens);
      if (/^https?:/.test(href)) return `<a href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>`;
      if (href.startsWith('#')) return `<a href="${esc(href)}" data-anchor="${esc(href.slice(1))}">${inner}</a>`;
      const c = chapterLink(href);
      if (c) return `<a href="#${c.lesson}" data-lesson="${c.lesson}" data-anchor="${esc(c.anchor)}">${inner}</a>`;
      return `<span class="file">${inner}</span>`;
    },
  },
});

export const render = (md) => marked.parse(md);
