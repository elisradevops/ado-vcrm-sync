import { render, screen } from '@testing-library/react';
import { AiReadTag } from './AiReadTag';

describe('AiReadTag (the file summary says AI read the layout, 2026-12-22)', () => {
  it('names the model and how many pairs were applied', () => {
    render(<AiReadTag applied={{ model: 'fixture-good', pairs: 5 }} />);
    expect(screen.getByText(/read by AI/).textContent).toContain('fixture-good');
    expect(screen.getByText(/read by AI/).textContent).toContain('5 pairs applied');
  });
  it('speaks of one pair in the singular', () => {
    render(<AiReadTag applied={{ model: 'm', pairs: 1 }} />);
    expect(screen.getByText(/read by AI/).textContent).toContain('1 pair applied');
  });
  it('shows nothing when AI did not read the layout, or the reading was undone', () => {
    const { container } = render(<AiReadTag applied={null} />);
    expect(container.textContent).toBe('');
  });
});
