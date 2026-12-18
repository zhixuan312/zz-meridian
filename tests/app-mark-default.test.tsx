import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppMark } from '@/components/base/app-mark';

describe("the template's app mark", () => {
  it("renders Meridian's logo from public/ at every size", () => {
    for (const size of [20, 24, 28, 32] as const) {
      const { container } = render(<AppMark size={size} />);
      const img = container.querySelector('img');
      expect(img?.getAttribute('src')).toBe('/logo.svg');
      expect(img?.getAttribute('width')).toBe(String(size));
      expect(img?.getAttribute('height')).toBe(String(size));
      expect(img?.getAttribute('alt')).toBe('');
    }
  });
});
