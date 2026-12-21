import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { Markup } from '../src/components/Markup';

describe('Markup', () => {
  it('renders italics, paragraphs and clickable scripture refs', () => {
    const onRef = vi.fn();
    const { container, getByText } = render(<Markup text={'*Famine* came.\n\nSee [Gen 35:19](ref:GEN.35.19).'} onRef={onRef} />);
    expect(container.querySelectorAll('p')).toHaveLength(2);
    expect(container.querySelector('em')?.textContent).toBe('Famine');
    fireEvent.click(getByText('Gen 35:19'));
    expect(onRef).toHaveBeenCalledWith('GEN.35.19');
  });
});
