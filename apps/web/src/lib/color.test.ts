import { describe, expect, it } from 'vitest';
import {
  BRAND_COLOR_PRESETS,
  contrastRatio,
  darkenHex,
  getContrastLevel,
  pickOnColor,
} from './color';

describe('color contrast utilities', () => {
  it('picks dark ink for bright yellow #FFD400 and passes AA', () => {
    const fg = pickOnColor('#FFD400');
    expect(fg).toBe('#2B2119');
    expect(getContrastLevel(contrastRatio('#FFD400', fg))).toMatch(/^(AA|AAA)$/);
  });

  it('picks accessible foregrounds for the seeded palette brand colors', () => {
    expect(pickOnColor('#6F5849')).toBe('#FFFFFF');
    expect(contrastRatio('#6F5849', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);

    expect(pickOnColor('#A78B71')).toBe('#2B2119');
    expect(contrastRatio('#A78B71', '#2B2119')).toBeGreaterThanOrEqual(4.5);
  });

  it('darkens hex colors cleanly for hover states', () => {
    expect(darkenHex('#6F5849', 0.08)).not.toBe('#6F5849');
  });

  it('keeps every palette brand preset at AA contrast with its picked text color', () => {
    for (const preset of BRAND_COLOR_PRESETS) {
      const fg = pickOnColor(preset.hex);
      expect(contrastRatio(preset.hex, fg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
