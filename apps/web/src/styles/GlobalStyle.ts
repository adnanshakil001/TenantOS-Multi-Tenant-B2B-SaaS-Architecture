import { createGlobalStyle } from 'styled-components';
import { DEFAULT_BRAND_TOKENS } from './tokens';

export const GlobalStyle = createGlobalStyle`
  :root,
  [data-theme='light'] {
    color-scheme: light;
    --bg: #F6EBCE;
    --surface: #FFFDF6;
    --surface-muted: #EFE2C6;
    --border: #E2D1AB;
    --border-strong: #C4A87F;
    --text: #2B2119;
    --text-muted: #5A4639;
    --text-subtle: #705A4B;
    --sidebar-bg: #2B2119;
    --sidebar-text: #D8C29E;
    --sidebar-active-text: #FFFDF6;
    --sidebar-hover: rgba(255, 255, 255, 0.06);
    --sidebar-divider: rgba(255, 255, 255, 0.1);

    --success: #2E6B4A;
    --success-bg: #E4EFE0;
    --warning: #8A5A12;
    --warning-bg: #F8E6BC;
    --danger: #A63A2B;
    --danger-bg: #F6DDD4;
    --info: #6F5849;
    --info-bg: #EFE2C6;
    --shadow-sm: 0 1px 2px rgba(43, 33, 25, 0.06), 0 1px 3px rgba(43, 33, 25, 0.08);
    --shadow-md: 0 16px 36px rgba(43, 33, 25, 0.16), 0 2px 6px rgba(43, 33, 25, 0.08);
    --overlay: rgba(31, 23, 18, 0.56);

    /* Root portal landing palette — walnut brown #6F5849, tan #A78B71, sand #E5BF89, cream #F6EBCE */
    --lp-hero-accent: #6F5849;
    --lp-block-bg: #6F5849;
    --lp-block-ink: #F6EBCE;
    --lp-block-muted: #F0E4C8;
    --lp-block-line: rgba(246, 235, 206, 0.24);
    --lp-cta-bg: #E5BF89;
    --lp-cta-ink: #2B2119;
    --lp-cta-muted: #4E3A2C;
    --lp-dark-bg: #2B2119;
    --lp-dark-ink: #F6EBCE;
    --lp-dark-muted: #D8C29E;
    --lp-dark-line: rgba(246, 235, 206, 0.16);
    --lp-dark-chip: rgba(246, 235, 206, 0.08);
    --lp-dark-accent: #E5BF89;
    --lp-poster-brown-bg: #6F5849;
    --lp-poster-brown-ink: #F6EBCE;
    --lp-poster-sand-bg: #E5BF89;
    --lp-poster-sand-ink: #2B2119;
    --lp-poster-paper-bg: #EFE2C6;
    --lp-poster-paper-ink: #2B2119;
    --lp-window-bg: #FFFBF0;
    --lp-window-ink: #2B2119;
    --lp-window-muted: #6F5849;
    --lp-window-border: #D9C6A0;
    --lp-window-field: #FFFFFF;
    --lp-tenant-northwind: #6F5849;
    --lp-on-northwind: #FFFFFF;
    --lp-tenant-kestrel: #A78B71;
    --lp-on-kestrel: #2B2119;

    --brand-primary: ${DEFAULT_BRAND_TOKENS.primary};
    --brand-primary-hover: ${DEFAULT_BRAND_TOKENS.primaryHover};
    --brand-primary-active: ${DEFAULT_BRAND_TOKENS.primaryActive};
    --brand-on-primary: ${DEFAULT_BRAND_TOKENS.onPrimary};
    --brand-accent: ${DEFAULT_BRAND_TOKENS.accent};
    --brand-on-accent: ${DEFAULT_BRAND_TOKENS.onAccent};
    --brand-secondary: ${DEFAULT_BRAND_TOKENS.secondary};
    --brand-on-secondary: ${DEFAULT_BRAND_TOKENS.onSecondary};
    --brand-radius: ${DEFAULT_BRAND_TOKENS.radius};

    --font-sans: 'Inter Variable', 'Inter', system-ui, -apple-system, sans-serif;
    --font-display: 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif;
    --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  }

  [data-theme='dark'] {
    color-scheme: dark;
    --bg: #0B0A09;
    --surface: #171411;
    --surface-muted: #221D18;
    --border: #322A23;
    --border-strong: #4A3E33;
    --text: #F6EBCE;
    --text-muted: #D6C09B;
    --text-subtle: #BFA985;
    --sidebar-bg: #050505;
    --sidebar-text: #D6C09B;
    --sidebar-active-text: #FFFDF6;
    --sidebar-hover: rgba(255, 255, 255, 0.06);
    --sidebar-divider: rgba(255, 255, 255, 0.1);

    --success: #7ECB9B;
    --success-bg: #172C20;
    --warning: #E8C16E;
    --warning-bg: #33280F;
    --danger: #F08A74;
    --danger-bg: #3A1B15;
    --info: #E5BF89;
    --info-bg: #2A2118;
    --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.4), 0 1px 3px rgba(0, 0, 0, 0.45);
    --shadow-md: 0 18px 40px rgba(0, 0, 0, 0.55), 0 2px 6px rgba(0, 0, 0, 0.4);
    --overlay: rgba(0, 0, 0, 0.66);

    --lp-hero-accent: #E5BF89;
    --lp-block-bg: #352A22;
    --lp-block-ink: #F6EBCE;
    --lp-block-muted: #E0CBA6;
    --lp-block-line: rgba(246, 235, 206, 0.16);
    --lp-cta-bg: #E5BF89;
    --lp-cta-ink: #2B2119;
    --lp-cta-muted: #4E3A2C;
    --lp-dark-bg: #1C1612;
    --lp-dark-ink: #F6EBCE;
    --lp-dark-muted: #D6C09B;
    --lp-dark-line: rgba(246, 235, 206, 0.14);
    --lp-dark-chip: rgba(246, 235, 206, 0.07);
    --lp-dark-accent: #E5BF89;
    --lp-poster-brown-bg: #6F5849;
    --lp-poster-brown-ink: #F6EBCE;
    --lp-poster-sand-bg: #E5BF89;
    --lp-poster-sand-ink: #2B2119;
    --lp-poster-paper-bg: #221C17;
    --lp-poster-paper-ink: #F6EBCE;
    --lp-window-bg: #FFFBF0;
    --lp-window-ink: #2B2119;
    --lp-window-muted: #6F5849;
    --lp-window-border: #D9C6A0;
    --lp-window-field: #FFFFFF;
    --lp-tenant-northwind: #6F5849;
    --lp-on-northwind: #FFFFFF;
    --lp-tenant-kestrel: #A78B71;
    --lp-on-kestrel: #2B2119;

    --brand-primary: #E5BF89;
    --brand-primary-hover: #EED2A2;
    --brand-primary-active: #F4DCB5;
    --brand-on-primary: #2B2119;
    --brand-accent: #A78B71;
    --brand-on-accent: #2B2119;
    --brand-secondary: #352A22;
    --brand-on-secondary: #F6EBCE;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  html, body, #root {
    min-height: 100%;
    margin: 0;
  }

  body {
    font-family: var(--font-sans);
    background-color: var(--bg);
    color: var(--text);
    -webkit-font-smoothing: antialiased;
    transition: background-color 160ms ease-out, color 160ms ease-out;
  }

  :focus-visible {
    outline: 2px solid var(--brand-primary);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      transition-duration: 0.01ms !important;
      animation-duration: 0.01ms !important;
    }
  }
`;
