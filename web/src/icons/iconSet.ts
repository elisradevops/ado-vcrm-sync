/// <reference types="vite/client" />
// The icon set (DEC-095): Fluent's SVGs as copied (fluent/, MIT, see SOURCE.md) and our own drawn on Fluent's 20 px grid
// (own/). The SVG text is bundled at build time; nothing is fetched at run time.
const FILES = import.meta.glob('./**/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export type IconName =
  | 'status-matches' | 'status-differs' | 'status-customer' | 'status-tfs' | 'status-exception'
  | 'side-customer' | 'side-tfs' | 'vcrm-file' | 'column-pair' | 'ai-read' | 'alm-stop'
  | 'arrow_download' | 'arrow_sync' | 'edit' | 'question_circle' | 'info' | 'search' | 'dismiss' | 'copy' | 'open'
  | 'chevron_down' | 'filter' | 'arrow_undo' | 'arrow_clockwise' | 'text_bullet_list_tree'
  | 'document_table' | 'arrow_upload' | 'cloud' | 'book_letter' | 'checkmark_circle' | 'warning'
  | 'history' | 'save' | 'arrow_right' | 'lightbulb' | 'arrow_swap' | 'expand';

export function iconSvg(name: IconName, filled = false): string {
  const v = filled ? 'filled' : 'regular';
  const svg = FILES[`./own/${name}_${v}.svg`] ?? FILES[`./fluent/${name}_20_${v}.svg`];
  if (!svg) throw new Error(`No icon ${name} (${v})`);
  return svg.trim(); // the files end with a newline, which would become text in the page
}
