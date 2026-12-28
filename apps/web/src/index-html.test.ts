import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('index.html theme boot', () => {
  it('sets data-theme from the shared storage key before React loads', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain("localStorage.getItem('tenantos_theme')");
    expect(html).toContain("setAttribute('data-theme'");
    expect(html.indexOf('tenantos_theme')).toBeLessThan(html.indexOf('/src/main.tsx'));
  });
});
