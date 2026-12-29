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
    expect(fg).toBe('#0F172A');
    expect(getContrastLevel(contrastRatio('#FFD400', fg))).toMatch(/^(AA|AAA)$/);
  });

  it('picks white text for seeded northwind and kestrel brand colors at AA+', () => {
    expect(pickOnColor('#4338CA')).toBe('#FFFFFF');
    expect(contrastRatio('#4338CA', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);

    expect(pickOnColor('#047857')).toBe('#FFFFFF');
    expect(contrastRatio('#047857', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
  });

  it('darkens hex colors cleanly for hover states', () => {
    expect(darkenHex('#4338CA', 0.08)).not.toBe('#4338CA');
  });

  it('keeps every palette brand preset at AA contrast with its picked text color', () => {
    for (const preset of BRAND_COLOR_PRESETS) {
      const fg = pickOnColor(preset.hex);
      expect(contrastRatio(preset.hex, fg)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
