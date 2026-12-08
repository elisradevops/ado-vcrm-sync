// One icon component for both sources of the set (DEC-095, iconSet.ts).
// Decorative by default (hidden from screen readers); give a label only when the icon stands alone and carries meaning.
import { useId } from 'react';
import { iconSvg, type IconName } from './iconSet';

export type { IconName };

export function Icon({ name, filled, size = 20, label, className }: { name: IconName; filled?: boolean; size?: 16 | 20 | 24 | 32 | 48; label?: string; className?: string }) {
  // Masks (the cut-outs in some of our filled icons) need ids unique on the page.
  const uid = `ic${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  let svg = iconSvg(name, filled).replace(/__ID__/g, uid);
  svg = svg.replace(/width="20" height="20"/, `width="${size}" height="${size}"`);
  if (!/<svg[^>]*\sfill=/.test(svg)) svg = svg.replace('<svg ', '<svg fill="currentColor" '); // Fluent's files carry no fill
  const a11y = label ? `role="img" aria-label="${label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"` : 'aria-hidden="true"';
  svg = svg.replace('<svg ', `<svg focusable="false" ${a11y} `);
  return <span className={`ic${className ? ` ${className}` : ''}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
