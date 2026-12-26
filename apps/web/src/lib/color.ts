const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

export function normalizeHex(input: string, fallback = '#2D4ED8'): string {
  const trimmed = input.trim();
  return HEX_REGEX.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const safe = normalizeHex(hex);
  const r = Number.parseInt(safe.slice(1, 3), 16);
  const g = Number.parseInt(safe.slice(3, 5), 16);
  const b = Number.parseInt(safe.slice(5, 7), 16);
  return [r, g, b];
}

function toLinear(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickOnColor(backgroundHex: string): '#FFFFFF' | '#0F172A' {
  const whiteRatio = contrastRatio(backgroundHex, '#FFFFFF');
  const inkRatio = contrastRatio(backgroundHex, '#0F172A');
  return whiteRatio >= inkRatio ? '#FFFFFF' : '#0F172A';
}

export function darkenHex(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const factor = Math.max(0, Math.min(1, 1 - amount));
  const toHex = (n: number) => Math.round(n * factor).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export type ContrastLevel = 'AAA' | 'AA' | 'LOW';

export function getContrastLevel(ratio: number): ContrastLevel {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  return 'LOW';
}

export const BRAND_COLOR_PRESETS = [
  { name: 'Indigo', hex: '#4338CA' },
  { name: 'Emerald', hex: '#047857' },
  { name: 'Cobalt', hex: '#2D4ED8' },
  { name: 'Teal', hex: '#0F766E' },
  { name: 'Crimson', hex: '#BE123C' },
  { name: 'Amber', hex: '#D97706' },
] as const;
