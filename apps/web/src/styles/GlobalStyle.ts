import { createGlobalStyle } from 'styled-components';
import { DEFAULT_BRAND_TOKENS } from './tokens';

export const GlobalStyle = createGlobalStyle`
  :root,
  [data-theme='light'] {
    color-scheme: light;
    --bg: #F5F6F4;
    --surface: #FFFFFF;
    --surface-muted: #EEF0EC;
    --border: #DDE1DC;
    --border-strong: #C6CBC5;
    --text: #12161C;
    --text-muted: #5A6472;
    --text-subtle: #8A93A0;
    --sidebar-bg: #101418;
    --sidebar-text: #C8CED8;
    --sidebar-active-text: #FFFFFF;
    --sidebar-hover: rgba(255, 255, 255, 0.06);
    --sidebar-divider: rgba(255, 255, 255, 0.1);

    --success: #16794A;
    --success-bg: #E7F5EE;
    --warning: #9A5B00;
    --warning-bg: #FFF4DF;
    --danger: #B42318;
    --danger-bg: #FDECEA;
    --info: #1D5BBF;
    --info-bg: #E8F1FD;
    --shadow-sm: 0 1px 2px rgba(16, 24, 40, 0.06), 0 1px 3px rgba(16, 24, 40, 0.08);
    --shadow-md: 0 12px 32px rgba(16, 24, 40, 0.14), 0 2px 6px rgba(16, 24, 40, 0.08);
    --overlay: rgba(9, 12, 16, 0.52);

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
    --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  }

  [data-theme='dark'] {
    color-scheme: dark;
    --bg: #0D1116;
    --surface: #151B23;
    --surface-muted: #1D2530;
    --border: #26303D;
    --border-strong: #374456;
    --text: #F0F3F6;
    --text-muted: #A4B0C0;
    --text-subtle: #6E7B8D;
    --sidebar-bg: #090C10;
    --sidebar-text: #C8CED8;
    --sidebar-active-text: #FFFFFF;
    --sidebar-hover: rgba(255, 255, 255, 0.06);
    --sidebar-divider: rgba(255, 255, 255, 0.1);

    --success: #46C486;
    --success-bg: #132C20;
    --warning: #EBB354;
    --warning-bg: #31240E;
    --danger: #F07167;
    --danger-bg: #331614;
    --info: #6CA5F5;
    --info-bg: #13233B;
    --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.35), 0 1px 3px rgba(0, 0, 0, 0.4);
    --shadow-md: 0 12px 32px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.35);
    --overlay: rgba(0, 0, 0, 0.62);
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
