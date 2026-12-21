import { render } from '@testing-library/react';
import { Icon } from './Icon';
import { iconSvg, type IconName } from './iconSet';

const OWN: IconName[] = ['status-matches', 'status-differs', 'status-customer', 'status-tfs', 'status-exception', 'side-customer', 'side-tfs', 'vcrm-file', 'column-pair', 'ai-read', 'alm-stop', 'expand'];

describe('Icon (DEC-095)', () => {
  it('is decorative unless given a label', () => {
    const { container } = render(<><Icon name="search" /><Icon name="status-differs" label="Differs" /></>);
    const [a, b] = container.querySelectorAll('svg');
    expect(a.getAttribute('aria-hidden')).toBe('true');
    expect(a.getAttribute('role')).toBeNull();
    expect(b.getAttribute('role')).toBe('img');
    expect(b.getAttribute('aria-label')).toBe('Differs');
  });

  it('gives Fluent icons the text colour, and keeps our outline icons hollow', () => {
    const { container } = render(<><Icon name="search" /><Icon name="side-customer" /></>);
    const [fluent, own] = container.querySelectorAll('svg');
    expect(fluent.getAttribute('fill')).toBe('currentColor');
    expect(own.getAttribute('fill')).toBe('none');
  });

  it('adds no text to the page', () => {
    const { container } = render(<Icon name="status-matches" />);
    expect(container.textContent).toBe('');
  });

  it('sizes the SVG', () => {
    const { container } = render(<Icon name="info" size={16} />);
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('16');
  });

  it('cuts holes with masks whose ids are unique on the page', () => {
    const { container } = render(<><Icon name="vcrm-file" filled /><Icon name="vcrm-file" filled /><Icon name="ai-read" filled /></>);
    const ids = [...container.querySelectorAll('mask')].map((m) => m.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    for (const el of container.querySelectorAll('[mask]')) expect(ids).toContain(el.getAttribute('mask')!.slice(5, -1));
  });

  it('has an outline and a filled form of each of our icons, none painting a fixed colour', () => {
    for (const n of OWN) for (const f of [false, true]) {
      const svg = iconSvg(n, f);
      expect(svg).toContain('viewBox="0 0 20 20"');
      // Only masks may name a colour; everything painted uses currentColor, so it follows the theme.
      expect(svg.replace(/<defs>.*<\/defs>/s, '')).not.toMatch(/#[0-9a-f]{3,6}\b|var\(/i);
    }
  });
});
