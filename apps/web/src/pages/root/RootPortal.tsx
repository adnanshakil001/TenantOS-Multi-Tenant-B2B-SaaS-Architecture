import type { ProvisionTenantResponse, SlugCheckResponse } from '@tenantos/shared';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Copy } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import {
  BRAND_COLOR_PRESETS,
  contrastRatio,
  getContrastLevel,
  normalizeHex,
  pickOnColor,
} from '../../lib/color';
import { getApiBase, getBaseDomain } from '../../lib/host';

function RouteMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.5 10h4.6c2.4 0 2.6-5 5-5h3.6M8.1 10c2.4 0 2.6 5 5 5h3.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="3.5" cy="10" r="1.5" fill="currentColor" />
      <circle cx="16.7" cy="5" r="1.7" fill="currentColor" />
      <circle cx="16.7" cy="15" r="1.7" fill="currentColor" />
    </svg>
  );
}

const Page = styled.div`
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  overflow-x: clip;
`;

const TopBar = styled.header`
  width: 100%;
  max-width: 1160px;
  height: 76px;
  margin: 0 auto;
  padding: 0 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  @media (max-width: 900px) {
    height: 68px;
    padding: 0 24px;
  }

  @media (max-width: 640px) {
    height: 62px;
    padding: 0 20px;
  }
`;

const BrandMark = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  white-space: nowrap;
`;

const Nav = styled.nav`
  display: flex;
  align-items: center;
  gap: 24px;

  @media (max-width: 900px) {
    display: none;
  }
`;

const NavLink = styled.a`
  padding: 6px 0;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  transition: color 140ms ease-out;

  &:hover {
    color: var(--text);
  }
`;

const TopActions = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 10px;
`;

const TopCta = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 36px;
  padding: 0 15px;
  border-radius: 999px;
  background: var(--text);
  color: var(--bg);
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: -0.005em;
  text-decoration: none;
  white-space: nowrap;
  transition: opacity 140ms ease-out, transform 140ms ease-out;

  &:hover {
    opacity: 0.88;
  }

  &:active {
    transform: scale(0.97);
  }

  @media (max-width: 520px) {
    display: none;
  }
`;

const Hero = styled.section`
  width: 100%;
  max-width: 1060px;
  margin: 0 auto;
  padding: 76px 24px 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  text-align: center;

  @media (max-width: 900px) {
    padding: 56px 24px 36px;
    gap: 20px;
  }

  @media (max-width: 640px) {
    padding: 40px 20px 28px;
    gap: 16px;
  }
`;

const HeroTitle = styled.h1`
  margin: 0;
  color: var(--text);
  font-family: var(--font-display);
  font-size: clamp(42px, 6.9vw, 88px);
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.025em;
  text-wrap: balance;

  em {
    display: block;
    margin-top: 2px;
    font-style: italic;
    font-weight: 500;
    color: var(--lp-hero-accent);
  }
`;

const HeroLead = styled.p`
  margin: 0;
  max-width: 56ch;
  color: var(--text-muted);
  font-size: 16px;
  line-height: 1.6;
  text-wrap: pretty;

  @media (max-width: 640px) {
    font-size: 15px;
  }
`;

const HeroActions = styled.div`
  margin-top: 2px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 12px;
`;

const PillPrimary = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 22px;
  border-radius: 999px;
  background: var(--text);
  color: var(--bg);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.005em;
  text-decoration: none;
  transition: transform 160ms ease-out, opacity 160ms ease-out;

  svg {
    transition: transform 160ms ease-out;
  }

  &:hover {
    opacity: 0.9;
  }

  &:hover svg {
    transform: translateY(2px);
  }

  &:active {
    transform: scale(0.98);
  }
`;

const PillGhost = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 20px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  color: var(--text);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition: background-color 150ms ease-out, border-color 150ms ease-out;

  &:hover {
    background: var(--surface);
    border-color: var(--text-subtle);
  }
`;

const HeroMeta = styled.p`
  margin: 2px 0 0;
  color: var(--text-subtle);
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: 0.01em;
  overflow-wrap: anywhere;
`;

const Showcase = styled.section`
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 4px 32px 0;

  @media (max-width: 900px) {
    padding: 4px 24px 0;
  }

  @media (max-width: 640px) {
    padding: 4px 20px 0;
  }
`;

const PosterRow = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;

  @media (max-width: 900px) {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: minmax(268px, 76%);
    gap: 16px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    padding: 2px 2px 8px;
    margin: -2px -2px -8px;
  }
`;

const PosterArticle = styled.article`
  min-width: 0;
  scroll-snap-align: start;
`;

type PosterTone = 'brown' | 'sand' | 'paper';

const PosterCard = styled.div<{ $tone: PosterTone }>`
  position: relative;
  overflow: hidden;
  min-height: 292px;
  padding: 20px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: var(--shadow-sm);
  background: ${(p) =>
    p.$tone === 'brown'
      ? 'var(--lp-poster-brown-bg)'
      : p.$tone === 'sand'
        ? 'var(--lp-poster-sand-bg)'
        : 'var(--lp-poster-paper-bg)'};
  color: ${(p) =>
    p.$tone === 'brown'
      ? 'var(--lp-poster-brown-ink)'
      : p.$tone === 'sand'
        ? 'var(--lp-poster-sand-ink)'
        : 'var(--lp-poster-paper-ink)'};
  transition: transform 160ms ease-out, box-shadow 160ms ease-out;

  @media (max-width: 640px) {
    min-height: 260px;
  }
`;

const PosterWatermark = styled.span<{ $tone: PosterTone }>`
  position: absolute;
  right: 4px;
  bottom: -36px;
  font-family: var(--font-display);
  font-style: italic;
  font-weight: 600;
  font-size: 190px;
  line-height: 1;
  color: currentColor;
  opacity: ${(p) => (p.$tone === 'paper' ? 0.08 : 0.13)};
  pointer-events: none;
  user-select: none;
`;

const PosterLink = styled.a`
  display: block;
  color: inherit;
  text-decoration: none;
  border-radius: 16px;

  &:hover ${PosterCard} {
    transform: translateY(-3px);
    box-shadow: var(--shadow-md);
  }

  &:focus-visible {
    outline: 2px solid var(--lp-hero-accent);
    outline-offset: 3px;
  }
`;

const PosterCaption = styled.div`
  padding: 12px 2px 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const PosterTitle = styled.span`
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.005em;
`;

const PosterSub = styled.span`
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`;

const TenantWindow = styled.div`
  position: relative;
  z-index: 1;
  width: min(100%, 224px);
  padding: 14px;
  border-radius: 12px;
  display: grid;
  gap: 9px;
  background: var(--lp-window-bg);
  color: var(--lp-window-ink);
  box-shadow: var(--shadow-md);
  text-align: left;
`;

const WindowHead = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
`;

const MiniMark = styled.span<{ $bg: string; $fg: string }>`
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: ${(p) => p.$bg};
  color: ${(p) => p.$fg};
  font-size: 12px;
  font-weight: 600;
`;

const WindowId = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
`;

const WindowName = styled.span`
  color: var(--lp-window-ink);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const WindowDomain = styled.span`
  color: var(--lp-window-muted);
  font-family: var(--font-mono);
  font-size: 9.5px;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const WindowField = styled.span`
  height: 28px;
  padding: 0 9px;
  display: flex;
  align-items: center;
  border: 1px solid var(--lp-window-border);
  border-radius: 7px;
  background: var(--lp-window-field);
  color: var(--lp-window-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const WindowButton = styled.span<{ $bg: string; $fg: string }>`
  height: 28px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: ${(p) => p.$bg};
  color: ${(p) => p.$fg};
  font-size: 11.5px;
  font-weight: 600;
`;

const Platform = styled.section`
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 76px 32px 0;

  @media (max-width: 900px) {
    padding: 56px 24px 0;
  }

  @media (max-width: 640px) {
    padding: 44px 20px 0;
  }
`;

const Band = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
  border: 1px solid var(--border);
  border-radius: 20px;
  overflow: hidden;
  background: var(--surface);
  box-shadow: var(--shadow-sm);

  @media (max-width: 960px) {
    grid-template-columns: 1fr;
  }
`;

const Pitch = styled.div`
  padding: 40px 36px;
  display: flex;
  flex-direction: column;
  gap: 22px;
  background: var(--lp-block-bg);
  color: var(--lp-block-ink);

  @media (max-width: 1100px) {
    padding: 34px 28px;
  }

  @media (max-width: 640px) {
    padding: 28px 22px;
    gap: 18px;
  }
`;

const PitchTitle = styled.h2`
  margin: 0;
  color: var(--lp-block-ink);
  font-family: var(--font-display);
  font-size: clamp(30px, 3.2vw, 40px);
  line-height: 1.06;
  font-weight: 500;
  letter-spacing: -0.02em;
  text-wrap: balance;

  em {
    font-style: italic;
    color: var(--lp-block-muted);
  }
`;

const PitchText = styled.p`
  margin: 0;
  max-width: 42ch;
  color: var(--lp-block-muted);
  font-size: 14px;
  line-height: 1.62;
`;

const PitchList = styled.ul`
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--lp-block-line);

  li {
    padding: 14px 0;
    display: grid;
    gap: 3px;
    border-bottom: 1px solid var(--lp-block-line);
  }
`;

const PitchItemTitle = styled.span`
  color: var(--lp-block-ink);
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.005em;
`;

const PitchItemText = styled.span`
  color: var(--lp-block-muted);
  font-size: 12.5px;
  line-height: 1.5;
`;

const PitchFoot = styled.div`
  margin-top: auto;
  padding-top: 4px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  color: var(--lp-block-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
`;

const PitchChip = styled.span`
  padding: 4px 8px;
  border: 1px solid var(--lp-block-line);
  border-radius: 6px;
  color: var(--lp-block-ink);
  font-family: inherit;
`;

const Card = styled.section`
  min-width: 0;
  padding: 34px 34px 30px;
  background: var(--surface);
  scroll-margin-top: 24px;

  @media (max-width: 1100px) {
    padding: 30px 26px;
  }

  @media (max-width: 640px) {
    padding: 24px 20px 22px;
  }
`;

const CardTitle = styled.h2`
  margin: 0 0 6px;
  color: var(--text);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
`;

const CardSub = styled.p`
  margin: 0 0 22px;
  max-width: 44ch;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.55;
`;

const Form = styled.form`
  display: grid;
  gap: 14px;
`;

const Field = styled.div`
  min-width: 0;
  display: grid;
  gap: 6px;
`;

const LabelRow = styled.div`
  min-height: 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const LabelGroup = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
`;

const Label = styled.label`
  color: var(--text);
  font-size: 12.5px;
  font-weight: 500;
`;

const LabelHint = styled.span`
  color: var(--text-muted);
  font-size: 11.5px;
`;

const HexLabel = styled.span`
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
`;

const Hint = styled.span<{ $tone: 'ok' | 'err' | 'muted' }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: ${(p) =>
    p.$tone === 'ok'
      ? 'var(--success)'
      : p.$tone === 'err'
        ? 'var(--danger)'
        : 'var(--text-muted)'};

  &::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }
`;

const Input = styled.input`
  width: 100%;
  height: 42px;
  padding: 0 12px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  transition: border-color 140ms ease-out;

  &::placeholder {
    color: var(--text-subtle);
  }

  &:hover:not(:focus) {
    border-color: var(--text-subtle);
  }

  &:focus {
    outline: 2px solid var(--lp-hero-accent);
    outline-offset: 1px;
    border-color: transparent;
  }

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
`;

const UrlPreview = styled.div`
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
  }
`;

const SwatchRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
`;

const Swatch = styled.button<{ $color: string; $active: boolean }>`
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: ${(p) => p.$color};
  cursor: pointer;
  box-shadow: ${(p) =>
    p.$active ? '0 0 0 2px var(--surface), 0 0 0 4px var(--text)' : 'none'};
  transition: box-shadow 140ms ease-out, transform 120ms ease-out;

  &:active {
    transform: scale(0.94);
  }
`;

const ColorInput = styled.input`
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  background: var(--surface);
  cursor: pointer;

  &::-webkit-color-swatch-wrapper {
    padding: 2px;
  }

  &::-webkit-color-swatch {
    border: none;
    border-radius: 5px;
  }

  &::-moz-color-swatch {
    border: none;
    border-radius: 5px;
  }
`;

const ContrastBadge = styled.span<{ $level: 'AAA' | 'AA' | 'LOW' }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  background: ${(p) => (p.$level === 'LOW' ? 'var(--warning-bg)' : 'var(--success-bg)')};
  color: ${(p) => (p.$level === 'LOW' ? 'var(--warning)' : 'var(--success)')};
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.5;
`;

const ErrorBanner = styled.div`
  padding: 10px 12px;
  border: 1px solid var(--danger);
  border-radius: 8px;
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 12.5px;
  line-height: 1.5;
`;

const SubmitBtn = styled.button<{ $bg: string; $fg: string }>`
  height: 46px;
  margin-top: 4px;
  padding: 0 16px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: ${(p) => p.$bg};
  color: ${(p) => p.$fg};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.005em;
  cursor: pointer;
  transition: filter 140ms ease-out, opacity 140ms ease-out, transform 120ms ease-out;

  &:hover:not(:disabled) {
    filter: brightness(0.94);
  }

  &:active:not(:disabled) {
    transform: scale(0.992);
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

const SuccessLabel = styled.div`
  margin-bottom: 6px;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 500;
`;

const UrlBox = styled.div`
  margin-bottom: 16px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 12.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`;

const SuccessActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`;

const PrimaryLink = styled.a<{ $bg: string; $fg: string }>`
  height: 40px;
  padding: 0 14px;
  border-radius: 10px;
  background: ${(p) => p.$bg};
  color: ${(p) => p.$fg};
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: filter 140ms ease-out;

  &:hover {
    filter: brightness(0.94);
  }
`;

const SecondaryBtn = styled.button`
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease-out, border-color 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
    border-color: var(--text-subtle);
  }
`;

const SuccessNote = styled.p`
  margin: 16px 0 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
`;

const Routing = styled.section`
  margin-top: 76px;
  padding: 76px 0 56px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  background: var(--lp-dark-bg);
  color: var(--lp-dark-ink);

  @media (max-width: 900px) {
    margin-top: 56px;
    padding: 56px 0 44px;
  }
`;

const RoutingInner = styled.div`
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 0 32px;

  @media (max-width: 900px) {
    padding: 0 24px;
  }

  @media (max-width: 640px) {
    padding: 0 20px;
  }
`;

const RoutingHead = styled.div`
  margin-bottom: 44px;
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.75fr);
  align-items: end;
  gap: 36px;

  @media (max-width: 860px) {
    grid-template-columns: 1fr;
    gap: 16px;
    margin-bottom: 32px;
  }
`;

const RoutingTitle = styled.h2`
  margin: 0;
  color: var(--lp-dark-ink);
  font-family: var(--font-display);
  font-size: clamp(32px, 4.4vw, 54px);
  line-height: 1.02;
  font-weight: 500;
  letter-spacing: -0.022em;
  text-wrap: balance;

  em {
    font-style: italic;
    color: var(--lp-dark-accent);
  }
`;

const RoutingLead = styled.p`
  margin: 0;
  max-width: 40ch;
  justify-self: end;
  color: var(--lp-dark-muted);
  font-size: 14px;
  line-height: 1.65;

  @media (max-width: 860px) {
    max-width: 54ch;
    justify-self: start;
  }
`;

const Steps = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;

  @media (max-width: 980px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 30px;
  }

  @media (max-width: 560px) {
    grid-template-columns: 1fr;
    gap: 26px;
  }
`;

const Step = styled.li`
  min-width: 0;
  padding-top: 18px;
  border-top: 1px solid var(--lp-dark-line);
`;

const StepNum = styled.div`
  margin-bottom: 14px;
  color: var(--lp-dark-accent);
  font-family: var(--font-display);
  font-style: italic;
  font-size: 30px;
  line-height: 1;
`;

const StepTitle = styled.h3`
  margin: 0 0 8px;
  color: var(--lp-dark-ink);
  font-size: 15.5px;
  font-weight: 600;
  letter-spacing: -0.005em;
`;

const StepText = styled.p`
  margin: 0;
  color: var(--lp-dark-muted);
  font-size: 13px;
  line-height: 1.58;
`;

const StepMeta = styled.code`
  display: inline-block;
  margin-top: 14px;
  padding: 5px 9px;
  border-radius: 6px;
  background: var(--lp-dark-chip);
  color: var(--lp-dark-ink);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`;

const Seeded = styled.div`
  margin-top: 48px;
  padding-top: 22px;
  border-top: 1px solid var(--lp-dark-line);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 18px;
  scroll-margin-top: 24px;
`;

const SeededLabel = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--lp-dark-muted);
  font-size: 12.5px;
  font-weight: 500;
`;

const SeededHint = styled.code`
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--lp-dark-chip);
  color: var(--lp-dark-ink);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 400;
`;

const SeededLinks = styled.div`
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;

  @media (max-width: 640px) {
    margin-left: 0;
  }
`;

const SeededLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding-bottom: 2px;
  border-bottom: 1px solid var(--lp-dark-line);
  color: var(--lp-dark-ink);
  font-family: var(--font-mono);
  font-size: 12px;
  text-decoration: none;
  transition: border-color 140ms ease-out, color 140ms ease-out;

  svg {
    color: var(--lp-dark-muted);
    transition: color 140ms ease-out;
  }

  &:hover {
    border-color: var(--lp-dark-accent);
  }

  &:hover svg {
    color: var(--lp-dark-accent);
  }

  &:focus-visible {
    outline: 2px solid var(--lp-dark-accent);
    outline-offset: 3px;
  }
`;

const CtaBand = styled.section`
  padding: 72px 24px;
  background: var(--lp-cta-bg);
  color: var(--lp-cta-ink);
  text-align: center;

  @media (max-width: 640px) {
    padding: 52px 20px;
  }
`;

const CtaInner = styled.div`
  max-width: 860px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
`;

const CtaTitle = styled.h2`
  margin: 0;
  color: var(--lp-cta-ink);
  font-family: var(--font-display);
  font-size: clamp(34px, 5.4vw, 66px);
  line-height: 1;
  font-weight: 500;
  letter-spacing: -0.025em;
  text-wrap: balance;

  em {
    font-style: italic;
    color: var(--lp-cta-muted);
  }
`;

const CtaText = styled.p`
  margin: 0;
  max-width: 48ch;
  color: var(--lp-cta-muted);
  font-size: 14px;
  line-height: 1.6;
`;

const CtaButton = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  padding: 0 22px;
  border-radius: 999px;
  background: var(--lp-cta-ink);
  color: var(--lp-cta-bg);
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  transition: transform 150ms ease-out, opacity 150ms ease-out;

  &:hover {
    transform: translateY(-1px);
    opacity: 0.92;
  }

  &:active {
    transform: scale(0.98);
  }

  &:focus-visible {
    outline: 2px solid var(--lp-cta-ink);
    outline-offset: 3px;
  }
`;

const Footer = styled.footer`
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 26px 32px 34px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;

  @media (max-width: 900px) {
    padding: 24px 24px 30px;
  }

  @media (max-width: 640px) {
    padding: 22px 20px 28px;
  }
`;

const FooterBrand = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.01em;
`;

const FooterNote = styled.span`
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 400;
`;

const FooterLinks = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;

  a {
    color: var(--text-muted);
    font-size: 12px;
    text-decoration: none;
    transition: color 140ms ease-out;
  }

  a:hover {
    color: var(--text);
  }
`;

interface MiniSignInProps {
  name: string;
  domain: string;
  email: string;
  initial: string;
  brandBg: string;
  brandFg: string;
}

function MiniSignIn({ name, domain, email, initial, brandBg, brandFg }: MiniSignInProps) {
  return (
    <TenantWindow>
      <WindowHead>
        <MiniMark $bg={brandBg} $fg={brandFg}>
          {initial}
        </MiniMark>
        <WindowId>
          <WindowName>{name}</WindowName>
          <WindowDomain>{domain}</WindowDomain>
        </WindowId>
      </WindowHead>
      <WindowField>{email}</WindowField>
      <WindowButton $bg={brandBg} $fg={brandFg}>
        Sign in
      </WindowButton>
    </TenantWindow>
  );
}

const FEATURES = [
  {
    title: 'Own MongoDB database',
    text: 'Host routing binds each request to tenantos_<slug>, never a shared collection.',
  },
  {
    title: 'Roles that ship ready',
    text: 'Admin, Manager, and Viewer are seeded with every new workspace.',
  },
  {
    title: 'Brand color, checked',
    text: 'Button text is picked for WCAG AA contrast before the first sign-in.',
  },
] as const;

const STEPS = [
  {
    num: '01',
    title: 'Host arrives',
    text: 'northwind.lvh.me and kestrel.lvh.me hit the same deployment. The subdomain is the only routing key.',
    meta: 'Host: northwind.lvh.me',
  },
  {
    num: '02',
    title: 'Tenant resolved',
    text: 'Tenant context maps the host suffix to one workspace, and authenticate cross-checks the token against it.',
    meta: 'slug: northwind',
  },
  {
    num: '03',
    title: 'Data stays put',
    text: "The request binds only to that workspace's models, so no handler can reach another company's database.",
    meta: 'tenantos_northwind',
  },
  {
    num: '04',
    title: 'Brand and roles load',
    text: 'Saved permissions and brand color apply before first paint, with button text picked for AA contrast.',
    meta: 'Admin · Manager · Viewer',
  },
] as const;

export function RootPortal() {
  const baseDomain = getBaseDomain();
  const portSuffix = window.location.port ? `:${window.location.port}` : '';
  const proto = window.location.protocol;
  const seededDomain = `${baseDomain}${portSuffix}`;

  const [slug, setSlug] = useState('');
  const [slugStatus, setSlugStatus] = useState<SlugCheckResponse | null>(null);
  const [checkingSlug, setCheckingSlug] = useState(false);

  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [primaryColor, setPrimaryColor] = useState<string>(BRAND_COLOR_PRESETS[0].hex);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [created, setCreated] = useState<ProvisionTenantResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const safeColor = normalizeHex(primaryColor);
  const onPrimary = pickOnColor(safeColor);
  const ratio = contrastRatio(safeColor, onPrimary);
  const level = getContrastLevel(ratio);

  useEffect(() => {
    const clean = slug.trim().toLowerCase();
    if (clean.length < 3) {
      setSlugStatus(null);
      setCheckingSlug(false);
      return;
    }

    // `cancelled` drops out-of-date responses when the slug changes mid-request.
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCheckingSlug(true);
      try {
        const res = await fetch(
          `${getApiBase()}/public/tenants/check-slug?slug=${encodeURIComponent(clean)}`,
        );
        const body = await res.json().catch(() => null);
        if (!cancelled && res.ok && body?.data) {
          setSlugStatus(body.data as SlugCheckResponse);
        }
      } catch {
        if (!cancelled) setSlugStatus(null);
      } finally {
        if (!cancelled) setCheckingSlug(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch(`${getApiBase()}/public/tenants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: slug.trim().toLowerCase(),
          name: name.trim(),
          ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim().toLowerCase(),
          ownerPassword,
          primaryColor: safeColor,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const detail = body?.error?.details?.[0]?.message;
        setErrorMsg(detail ?? body?.error?.message ?? 'Could not create workspace. Try again.');
        return;
      }
      setCreated(body.data as ProvisionTenantResponse);
    } catch {
      setErrorMsg('Could not reach the TenantOS API. Check that the server is running.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!created) return;
    await navigator.clipboard?.writeText(created.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const slugHint = () => {
    if (checkingSlug) return { text: 'checking…', tone: 'muted' as const };
    if (!slugStatus) return null;
    if (slugStatus.available) return { text: 'available', tone: 'ok' as const };
    if (slugStatus.reason === 'reserved') return { text: 'reserved', tone: 'err' as const };
    if (slugStatus.reason === 'taken') return { text: 'taken', tone: 'err' as const };
    return { text: 'invalid', tone: 'err' as const };
  };

  const hint = slugHint();
  const displaySlug = slug.trim().toLowerCase() || 'your-company';
  const previewDomain = `${displaySlug}.${seededDomain}`;
  const previewName = name.trim() || 'Your workspace';
  const previewInitial = (name.trim() || slug.trim() || 'Y').charAt(0).toUpperCase();
  const previewEmail = ownerEmail.trim().toLowerCase() || 'you@company.test';

  return (
    <Page>
      <TopBar>
        <BrandMark>
          <RouteMark size={20} />
          <span>TenantOS</span>
        </BrandMark>

        <Nav aria-label="Page sections">
          <NavLink href="#showcase">Showcase</NavLink>
          <NavLink href="#routing">How it works</NavLink>
          <NavLink href="#seeded">Seeded workspaces</NavLink>
        </Nav>

        <TopActions>
          <ThemeToggle />
          <TopCta href="#create-workspace">
            Create a workspace
            <ArrowRight size={13} aria-hidden="true" />
          </TopCta>
        </TopActions>
      </TopBar>

      <main>
        <Hero>
          <HeroTitle>
            You bring the company.
            <em>We bring the workspace.</em>
          </HeroTitle>
          <HeroLead>
            Launch a dedicated workspace in under a minute. Every company gets its own subdomain,
            its own MongoDB database, and roles that stay in the right hands, in colors your team
            picks.
          </HeroLead>
          <HeroActions>
            <PillPrimary href="#create-workspace">
              Create a workspace
              <ArrowDown size={16} aria-hidden="true" />
            </PillPrimary>
            <PillGhost href="#routing">See how routing works</PillGhost>
          </HeroActions>
          <HeroMeta>
            *.{baseDomain} · one deployment · one database per company
          </HeroMeta>
        </Hero>

        <Showcase id="showcase" aria-label="Workspace examples">
          <PosterRow>
            <PosterArticle>
              <PosterLink href={`${proto}//northwind.${seededDomain}`}>
                <PosterCard $tone="brown">
                  <PosterWatermark $tone="brown" aria-hidden="true">
                    N
                  </PosterWatermark>
                  <MiniSignIn
                    name="Northwind"
                    domain={`northwind.${seededDomain}`}
                    email="ada@northwind.test"
                    initial="N"
                    brandBg="var(--lp-tenant-northwind)"
                    brandFg="var(--lp-on-northwind)"
                  />
                </PosterCard>
                <PosterCaption>
                  <PosterTitle>Northwind</PosterTitle>
                  <PosterSub>northwind.{seededDomain}</PosterSub>
                </PosterCaption>
              </PosterLink>
            </PosterArticle>

            <PosterArticle>
              <PosterLink href={`${proto}//kestrel.${seededDomain}`}>
                <PosterCard $tone="sand">
                  <PosterWatermark $tone="sand" aria-hidden="true">
                    K
                  </PosterWatermark>
                  <MiniSignIn
                    name="Kestrel"
                    domain={`kestrel.${seededDomain}`}
                    email="ada@kestrel.test"
                    initial="K"
                    brandBg="var(--lp-tenant-kestrel)"
                    brandFg="var(--lp-on-kestrel)"
                  />
                </PosterCard>
                <PosterCaption>
                  <PosterTitle>Kestrel</PosterTitle>
                  <PosterSub>kestrel.{seededDomain}</PosterSub>
                </PosterCaption>
              </PosterLink>
            </PosterArticle>

            <PosterArticle>
              <PosterCard
                $tone="paper"
                role="group"
                aria-label="Live preview of your workspace"
              >
                <PosterWatermark $tone="paper" aria-hidden="true">
                  {previewInitial}
                </PosterWatermark>
                <MiniSignIn
                  name={previewName}
                  domain={previewDomain}
                  email={previewEmail}
                  initial={previewInitial}
                  brandBg={safeColor}
                  brandFg={onPrimary}
                />
              </PosterCard>
              <PosterCaption>
                <PosterTitle>Your workspace</PosterTitle>
                <PosterSub>{previewDomain}</PosterSub>
              </PosterCaption>
            </PosterArticle>
          </PosterRow>
        </Showcase>

        <Platform id="platform" aria-label="Create a workspace">
          <Band>
            <Pitch>
              <PitchTitle>
                A workspace of your own, <em>without the setup.</em>
              </PitchTitle>
              <PitchText>
                Every workspace arrives with a private database, three default roles, and a sign-in
                page already wearing your colors.
              </PitchText>

              <PitchList aria-label="What every workspace includes">
                {FEATURES.map((feature) => (
                  <li key={feature.title}>
                    <PitchItemTitle>{feature.title}</PitchItemTitle>
                    <PitchItemText>{feature.text}</PitchItemText>
                  </li>
                ))}
              </PitchList>

              <PitchFoot>
                <PitchChip>tenantos_acme</PitchChip>
                <span>isolated per subdomain</span>
              </PitchFoot>
            </Pitch>

            <Card id="create-workspace" aria-labelledby="create-workspace-title">
              {created ? (
                <>
                  <CardTitle id="create-workspace-title">Workspace ready</CardTitle>
                  <CardSub>
                    <strong>{created.name}</strong> is provisioned with an isolated database and
                    default roles.
                  </CardSub>
                  <SuccessLabel>Workspace address</SuccessLabel>
                  <UrlBox>{created.url}</UrlBox>
                  <SuccessActions>
                    <PrimaryLink href={created.url} $bg={safeColor} $fg={onPrimary}>
                      Open workspace
                      <ArrowRight size={14} aria-hidden="true" />
                    </PrimaryLink>
                    <SecondaryBtn type="button" onClick={handleCopy}>
                      {copied ? (
                        <Check size={14} aria-hidden="true" />
                      ) : (
                        <Copy size={14} aria-hidden="true" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy link'}</span>
                    </SecondaryBtn>
                  </SuccessActions>
                  {ownerEmail.trim() ? (
                    <SuccessNote>
                      Sign in at this address with {ownerEmail.trim().toLowerCase()}.
                    </SuccessNote>
                  ) : null}
                </>
              ) : (
                <>
                  <CardTitle id="create-workspace-title">Create a workspace</CardTitle>
                  <CardSub>
                    Provisions a private database, default roles, and a branded sign-in page at
                    your subdomain.
                  </CardSub>

                  <Form onSubmit={handleSubmit}>
                    <Field>
                      <LabelRow>
                        <Label htmlFor="ws-slug">Workspace URL</Label>
                        {hint ? (
                          <Hint $tone={hint.tone} aria-live="polite">
                            {hint.text}
                          </Hint>
                        ) : null}
                      </LabelRow>
                      <Input
                        id="ws-slug"
                        name="slug"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="acme-labs"
                        value={slug}
                        onChange={(e) =>
                          setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                        }
                        required
                        minLength={3}
                        maxLength={30}
                      />
                      <UrlPreview>{previewDomain}</UrlPreview>
                    </Field>

                    <Field>
                      <Label htmlFor="ws-name">Workspace name</Label>
                      <Input
                        id="ws-name"
                        name="name"
                        autoComplete="organization"
                        placeholder="Acme Labs"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        minLength={2}
                        maxLength={60}
                      />
                    </Field>

                    <Row>
                      <Field>
                        <Label htmlFor="owner-name">Owner name</Label>
                        <Input
                          id="owner-name"
                          name="ownerName"
                          autoComplete="name"
                          placeholder="Alex Rivera"
                          value={ownerName}
                          onChange={(e) => setOwnerName(e.target.value)}
                          required
                        />
                      </Field>
                      <Field>
                        <Label htmlFor="owner-email">Work email</Label>
                        <Input
                          id="owner-email"
                          name="ownerEmail"
                          type="email"
                          autoComplete="email"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="alex@acme.test"
                          value={ownerEmail}
                          onChange={(e) => setOwnerEmail(e.target.value)}
                          required
                        />
                      </Field>
                    </Row>

                    <Field>
                      <LabelRow>
                        <Label htmlFor="owner-password">Password</Label>
                        <LabelHint>8+ characters</LabelHint>
                      </LabelRow>
                      <Input
                        id="owner-password"
                        name="ownerPassword"
                        type="password"
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                        value={ownerPassword}
                        onChange={(e) => setOwnerPassword(e.target.value)}
                        required
                        minLength={8}
                        maxLength={72}
                      />
                    </Field>

                    <Field>
                      <LabelRow>
                        <Label htmlFor="brand-color">Brand color</Label>
                        <LabelGroup>
                          <HexLabel>{safeColor}</HexLabel>
                          <ContrastBadge $level={level}>
                            {level} {ratio.toFixed(1)}:1
                          </ContrastBadge>
                        </LabelGroup>
                      </LabelRow>
                      <SwatchRow>
                        {BRAND_COLOR_PRESETS.map((preset) => (
                          <Swatch
                            key={preset.hex}
                            type="button"
                            $color={preset.hex}
                            $active={safeColor === preset.hex}
                            aria-label={`Use ${preset.name} (${preset.hex})`}
                            aria-pressed={safeColor === preset.hex}
                            title={`${preset.name} ${preset.hex}`}
                            onClick={() => setPrimaryColor(preset.hex)}
                          />
                        ))}
                        <ColorInput
                          id="brand-color"
                          type="color"
                          aria-label="Custom brand color"
                          value={safeColor}
                          onChange={(e) => setPrimaryColor(e.target.value)}
                        />
                      </SwatchRow>
                    </Field>

                    {errorMsg ? <ErrorBanner role="alert">{errorMsg}</ErrorBanner> : null}

                    <SubmitBtn
                      type="submit"
                      $bg={safeColor}
                      $fg={onPrimary}
                      disabled={submitting || slugStatus?.available === false}
                    >
                      {submitting ? 'Creating workspace…' : 'Create workspace'}
                      {submitting ? null : <ArrowRight size={16} aria-hidden="true" />}
                    </SubmitBtn>
                  </Form>
                </>
              )}
            </Card>
          </Band>
        </Platform>

        <Routing id="routing" aria-labelledby="routing-title">
          <RoutingInner>
            <RoutingHead>
              <RoutingTitle id="routing-title">
                One host header.
                <br />
                <em>Four isolated layers.</em>
              </RoutingTitle>
              <RoutingLead>
                Every request carries its company in the hostname. TenantOS resolves that slug
                before any handler runs, then wires the database, roles, and brand to it.
              </RoutingLead>
            </RoutingHead>

            <Steps>
              {STEPS.map((step) => (
                <Step key={step.num}>
                  <StepNum aria-hidden="true">{step.num}</StepNum>
                  <StepTitle>{step.title}</StepTitle>
                  <StepText>{step.text}</StepText>
                  <StepMeta>{step.meta}</StepMeta>
                </Step>
              ))}
            </Steps>

            <Seeded id="seeded">
              <SeededLabel>
                Seeded workspaces
                <SeededHint>npm run seed</SeededHint>
              </SeededLabel>
              <SeededLinks>
                <SeededLink href={`${proto}//northwind.${seededDomain}`}>
                  northwind.{baseDomain}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </SeededLink>
                <SeededLink href={`${proto}//kestrel.${seededDomain}`}>
                  kestrel.{baseDomain}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </SeededLink>
              </SeededLinks>
            </Seeded>
          </RoutingInner>
        </Routing>

        <CtaBand>
          <CtaInner>
            <CtaTitle>
              Ready when your <em>company is.</em>
            </CtaTitle>
            <CtaText>
              Name your workspace, pick a color, and sign in with the owner account as soon as it
              is created.
            </CtaText>
            <CtaButton href="#create-workspace">
              Create a workspace
              <ArrowUpRight size={16} aria-hidden="true" />
            </CtaButton>
          </CtaInner>
        </CtaBand>
      </main>

      <Footer>
        <FooterBrand>
          <RouteMark size={16} />
          <span>TenantOS</span>
          <FooterNote>· host-routed workspaces on *.lvh.me</FooterNote>
        </FooterBrand>
        <FooterLinks>
          <a href="#showcase">Showcase</a>
          <a href="#routing">How it works</a>
          <a href="#seeded">Seeded workspaces</a>
          <a href="#create-workspace">Create a workspace</a>
        </FooterLinks>
      </Footer>
    </Page>
  );
}
