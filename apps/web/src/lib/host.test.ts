import { describe, expect, it } from 'vitest';
import { resolveHostMode } from './host';

describe('resolveHostMode', () => {
  it('identifies root and www hosts', () => {
    expect(resolveHostMode('lvh.me:5173', 'lvh.me')).toEqual({ mode: 'root' });
    expect(resolveHostMode('www.lvh.me', 'lvh.me')).toEqual({ mode: 'root' });
  });

  it('extracts valid tenant slugs', () => {
    expect(resolveHostMode('northwind.lvh.me:5173', 'lvh.me')).toEqual({
      mode: 'tenant',
      slug: 'northwind',
    });
  });

  it('rejects multi-level or foreign hosts', () => {
    expect(resolveHostMode('a.b.lvh.me', 'lvh.me')).toEqual({ mode: 'invalid' });
    expect(resolveHostMode('northwind.other.com', 'lvh.me')).toEqual({ mode: 'invalid' });
  });
});
