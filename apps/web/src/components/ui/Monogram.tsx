import { useState } from 'react';
import styled from 'styled-components';

const Tile = styled.div<{ $size: number }>`
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  border-radius: var(--brand-radius);
  background: var(--brand-secondary);
  color: var(--brand-on-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: ${(p) => Math.max(13, Math.round(p.$size * 0.38))}px;
  letter-spacing: -0.02em;
  overflow: hidden;
  flex-shrink: 0;
  border: 1px solid var(--border);
`;

const LogoImg = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
`;

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'T';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

export function Monogram({
  name,
  logoUrl,
  size = 40,
}: {
  name: string;
  logoUrl?: string;
  size?: number;
}) {
  const [imgError, setImgError] = useState(false);
  const safeLogo = logoUrl && logoUrl.startsWith('https://') && !imgError ? logoUrl : null;

  return (
    <Tile $size={size} aria-hidden="true">
      {safeLogo ? (
        <LogoImg src={safeLogo} alt="" onError={() => setImgError(true)} />
      ) : (
        getInitials(name)
      )}
    </Tile>
  );
}
