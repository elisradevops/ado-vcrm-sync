// One icon component for both sources (DEC-095): Fluent's SVGs as copied, and our own drawn on Fluent's 20 px grid.
// The SVG text is bundled at build time; nothing is fetched. Decorative by default (hidden from screen readers); give a
// label only when the icon stands alone and carries meaning.
const FILES = import.meta.glob('./icons/**/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export type IconName =
  | 'status-matches' | 'status-differs' | 'status-customer' | 'status-tfs' | 'status-exception'
  | 'side-customer' | 'side-tfs' | 'vcrm-file' | 'column-pair' | 'ai-read'
  | 'arrow_download' | 'arrow_sync' | 'edit' | 'question_circle' | 'info' | 'search' | 'dismiss' | 'copy' | 'open'
  | 'chevron_down' | 'chevron_right' | 'filter' | 'settings' | 'arrow_undo' | 'arrow_clockwise' | 'text_bullet_list_tree'
  | 'document_table' | 'arrow_upload' | 'cloud' | 'book_letter' | 'key' | 'checkmark_circle' | 'warning' | 'error_circle'
  | 'person' | 'link' | 'history' | 'document_search' | 'table_search' | 'save' | 'arrow_right' | 'lightbulb' | 'arrow_swap';

export function iconSource(name: IconName): 'own' | 'fluent' {
  return FILES[`./icons/own/${name}_regular.svg`] ? 'own' : 'fluent';
}

export function Icon({ name, filled, size = 20, label, className }: { name: IconName; filled?: boolean; size?: 16 | 20 | 24 | 32 | 48; label?: string; className?: string }) {
  const v = filled ? 'filled' : 'regular';
  let svg = FILES[`./icons/own/${name}_${v}.svg`] ?? FILES[`./icons/fluent/${name}_20_${v}.svg`];
  if (!svg) throw new Error(`No icon ${name}`);
  svg = svg.replace(/width="20" height="20"/, `width="${size}" height="${size}"`);
  if (!/<svg[^>]*\sfill=/.test(svg)) svg = svg.replace('<svg ', '<svg fill="currentColor" '); // Fluent's files carry no fill
  const a11y = label ? `role="img" aria-label="${label.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"';
  svg = svg.replace('<svg ', `<svg focusable="false" ${a11y} `);
  return <span className={`ic${className ? ` ${className}` : ''}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
