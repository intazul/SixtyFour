import React from 'react';
import { LuxuryFinishId, PieceColor, PieceStyleId, PieceType } from '../types/chess';
import { getFinishSpec } from '../data/skins';

interface PieceIconProps {
  type: PieceType;
  color: PieceColor;
  styleId: PieceStyleId;
  luxuryFinish?: LuxuryFinishId;
  blindfoldDots?: boolean;
  className?: string;
}

export const ChessPiece2D: React.FC<PieceIconProps> = React.memo(({
  type,
  color,
  styleId,
  luxuryFinish = 'obsidian',
  blindfoldDots = false,
  className = 'w-full h-full',
}) => {
  const uid = `${styleId}-${luxuryFinish}-${color}`;
  const isWhite = color === 'w';
  const finish = getFinishSpec(luxuryFinish);
  const fillGrad = isWhite ? `url(#w-metal-${uid})` : `url(#b-metal-${uid})`;
  const accentGrad = isWhite ? `url(#w-accent-${uid})` : `url(#b-accent-${uid})`;
  const baseGrad = isWhite ? `url(#w-base-${uid})` : `url(#b-base-${uid})`;

  // Refined dark sculptural strokes (no harsh white cartoon outline on black pieces)
  const strokeColor = isWhite ? '#1D1915' : '#09090B';
  const innerRim = isWhite ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.28)';
  const edgeHighlight = isWhite ? 'rgba(255,255,255,0.75)' : 'rgba(232,226,216,0.34)';
  const detailStroke = isWhite ? '#342D26' : '#C8C2B8';

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} select-none drop-shadow-[0_5px_7px_rgba(0,0,0,0.52)]`}
      aria-label={`${color === 'w' ? 'White' : 'Black'} ${type}`}
    >
      <defs>
        {/* Sculpted Multi-Stop Cylindrical Studio Shading */}
        <linearGradient id={`w-metal-${uid}`} x1="14%" y1="10%" x2="86%" y2="90%">
          <stop offset="0%" stopColor={finish.whitePieceStops[0]} />
          <stop offset="32%" stopColor="#FFFFFF" />
          <stop offset="68%" stopColor={finish.whitePieceStops[1]} />
          <stop offset="100%" stopColor={finish.whitePieceStops[2]} />
        </linearGradient>
        <linearGradient id={`w-accent-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={finish.whitePieceStops[2]} />
          <stop offset="30%" stopColor="#FFFFFF" />
          <stop offset="56%" stopColor={finish.whitePieceAccent} />
          <stop offset="100%" stopColor={finish.whitePieceStops[2]} />
        </linearGradient>
        <linearGradient id={`w-base-${uid}`} x1="12%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor={finish.whitePieceStops[1]} />
          <stop offset="100%" stopColor={finish.whitePieceStops[2]} />
        </linearGradient>

        <linearGradient id={`b-metal-${uid}`} x1="12%" y1="8%" x2="88%" y2="92%">
          <stop offset="0%" stopColor={finish.blackPieceStops[0]} />
          <stop offset="28%" stopColor={finish.blackPieceAccent} stopOpacity="0.92" />
          <stop offset="52%" stopColor={finish.blackPieceStops[1]} />
          <stop offset="86%" stopColor={finish.blackPieceStops[2]} />
          <stop offset="100%" stopColor="#040406" />
        </linearGradient>
        <linearGradient id={`b-accent-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={finish.blackPieceStops[2]} />
          <stop offset="36%" stopColor={finish.blackPieceAccent} />
          <stop offset="55%" stopColor="#A6A098" />
          <stop offset="100%" stopColor={finish.blackPieceStops[2]} />
        </linearGradient>
        <linearGradient id={`b-base-${uid}`} x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor={finish.blackPieceStops[0]} />
          <stop offset="48%" stopColor={finish.blackPieceStops[1]} />
          <stop offset="100%" stopColor={finish.blackPieceStops[2]} />
        </linearGradient>
      </defs>

      {/* Soft Grounded Tabletop Contact Shadow */}
      <ellipse cx="50" cy="88" rx="28" ry="4.4" fill="rgba(0,0,0,0.34)" />

      {blindfoldDots ? (
        <g stroke={strokeColor} strokeWidth="2.4">
          <circle cx="50" cy="50" r="24" fill={fillGrad} />
          <circle cx="50" cy="50" r="22" fill="none" stroke={edgeHighlight} strokeWidth="1" opacity="0.7" />
          <circle cx="50" cy="50" r="10.5" fill="none" stroke={innerRim} strokeWidth="1.5" />
        </g>
      ) : styleId === 'bauhaus' ? (
        renderBauhaus(type, fillGrad, accentGrad, baseGrad, strokeColor, innerRim, detailStroke, edgeHighlight)
      ) : styleId === 'imperial' ? (
        renderImperial(type, fillGrad, accentGrad, baseGrad, strokeColor, innerRim, detailStroke, edgeHighlight)
      ) : (
        renderStaunton(type, fillGrad, accentGrad, baseGrad, strokeColor, innerRim, detailStroke, edgeHighlight)
      )}
    </svg>
  );
});

function renderStaunton(
  type: PieceType,
  fill: string,
  accent: string,
  base: string,
  stroke: string,
  rim: string,
  detail: string,
  edge: string
) {
  switch (type) {
    case 'p':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="50" cy="28.5" r="11.5" fill={fill} />
          <path d="M40.5 41.5 C39 54 34 65 30 73 L70 73 C66 65 61 54 59.5 41.5 Z" fill={fill} />
          <rect x="34.5" y="39" width="31" height="5" rx="2.5" fill={accent} />
          <path d="M24 79 C24 74 29 72 50 72 C71 72 76 74 76 79 L78 86 L22 86 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.15" opacity="0.78" />
          <path d="M43 23.5 A6.2 6.2 0 0 1 54 23" fill="none" stroke={edge} strokeWidth="1.5" />
          <path d="M42.5 47 C40.5 55 37.5 62 35.5 68" fill="none" stroke={edge} strokeWidth="1.2" opacity="0.7" />
        </g>
      );
    case 'r':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          <path
            d="M29 18.5 L29 33 L35 33 L35 25 L44 25 L44 33 L56 33 L56 25 L65 25 L65 33 L71 33 L71 18.5 L62 18.5 L62 26 L55 26 L55 18.5 L45 18.5 L45 26 L38 26 L38 18.5 Z"
            fill={fill}
          />
          <rect x="30.5" y="33" width="39" height="5.6" rx="1.8" fill={accent} />
          <path d="M35.5 38.6 L32.5 72.5 L67.5 72.5 L64.5 38.6 Z" fill={fill} />
          <path d="M23 79 L27 72.5 L73 72.5 L77 79 L79 86.5 L21 86.5 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.15" opacity="0.78" />
          <line x1="39.5" y1="43" x2="37.5" y2="67" stroke={edge} strokeWidth="1.5" opacity="0.82" />
          <line x1="50" y1="43" x2="50" y2="67" stroke={edge} strokeWidth="1" opacity="0.32" />
        </g>
      );
    case 'n':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M33 73 C32 59 38 49 44 43 C38 45 31 48 25.5 45 C22.5 42 25 35.5 31 30.5 C36 25.5 42 20.5 46.5 14.5 L51.5 19 C60.5 19 69.5 27 72.5 41 C75.5 54 71.5 65 69 73 Z"
            fill={fill}
          />
          <path d="M23 79 L27 73 L73 73 L77 79 L79 86.5 L21 86.5 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.15" opacity="0.78" />
          <circle cx="38" cy="30.2" r="2.1" fill={detail} stroke="none" />
          <path d="M52 24 C61.5 27.8 66.5 37 66.5 55" fill="none" stroke={edge} strokeWidth="1.6" />
          <path d="M37 66 C37 57 41 49 47 44" fill="none" stroke={edge} strokeWidth="1.15" opacity="0.55" />
          <path d="M29.5 40 L33 38.2" stroke={detail} strokeWidth="1.6" />
        </g>
      );
    case 'b':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="50" cy="16" r="4.6" fill={accent} />
          <path d="M50 21 C36.5 28.5 32.5 43 38.5 55 L61.5 55 C67.5 43 63.5 28.5 50 21 Z" fill={fill} />
          <line x1="44" y1="33.5" x2="55.5" y2="45" stroke={detail} strokeWidth="2.1" />
          <rect x="33.5" y="54" width="33" height="5.4" rx="2.5" fill={accent} />
          <path d="M37.5 59.4 L32.5 73 L67.5 73 L62.5 59.4 Z" fill={fill} />
          <path d="M23 79 L27 73 L73 73 L77 79 L79 86.5 L21 86.5 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.15" opacity="0.78" />
          <path d="M42.5 28.5 C39 34 38.5 42 41.5 48.5" fill="none" stroke={edge} strokeWidth="1.35" opacity="0.8" />
        </g>
      );
    case 'q':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="21" cy="27" r="3.4" fill={accent} />
          <circle cx="34.5" cy="19" r="3.6" fill={accent} />
          <circle cx="50" cy="15" r="4.1" fill={accent} />
          <circle cx="65.5" cy="19" r="3.6" fill={accent} />
          <circle cx="79" cy="27" r="3.4" fill={accent} />
          <path
            d="M23 31 L32.5 56 L67.5 56 L77 31 L63.5 44.5 L64.5 23 L54 43 L50 19 L46 43 L35.5 23 L36.5 44.5 Z"
            fill={fill}
          />
          <rect x="29.5" y="56" width="41" height="5.4" rx="2.3" fill={accent} />
          <path d="M33.5 61.4 L30.5 73 L69.5 73 L66.5 61.4 Z" fill={fill} />
          <path d="M22 79 L26.5 73 L73.5 73 L78 79 L80 86.5 L20 86.5 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.15" opacity="0.78" />
          <path d="M37 64.5 L35.5 70" stroke={edge} strokeWidth="1.35" opacity="0.8" />
        </g>
      );
    case 'k':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M47.2 10 H52.8 V16 H59 V21.5 H52.8 V28 H47.2 V21.5 H41 V16 H47.2 Z"
            fill={accent}
          />
          <path
            d="M29 32 C21 32 19.5 47 28.5 56 L71.5 56 C80.5 47 79 32 71 32 C62.5 32 55 36.8 50 42 C45 36.8 37.5 32 29 32 Z"
            fill={fill}
          />
          <line x1="50" y1="28" x2="50" y2="55.5" stroke={detail} strokeWidth="1.8" />
          <rect x="29.5" y="56" width="41" height="5.6" rx="2.4" fill={accent} />
          <path d="M33.5 61.6 L30.5 73 L69.5 73 L66.5 61.6 Z" fill={fill} />
          <path d="M22 79 L26.5 73 L73.5 73 L78 79 L80 86.5 L20 86.5 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.15" opacity="0.78" />
          <path d="M28 39.5 C26 44 27.5 49 32 52.5" fill="none" stroke={edge} strokeWidth="1.35" opacity="0.8" />
        </g>
      );
  }
}

function renderBauhaus(
  type: PieceType,
  fill: string,
  accent: string,
  base: string,
  stroke: string,
  rim: string,
  detail: string,
  edge: string
) {
  switch (type) {
    case 'p':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          <circle cx="50" cy="33" r="12" fill={fill} />
          <rect x="37.5" y="48.5" width="25" height="23.5" rx="3" fill={fill} />
          <rect x="25" y="75" width="50" height="10.5" rx="2" fill={base} />
          <line x1="42" y1="53" x2="42" y2="68" stroke={edge} strokeWidth="1.5" />
          <line x1="28" y1="80" x2="72" y2="80" stroke={rim} strokeWidth="1" opacity="0.7" />
        </g>
      );
    case 'r':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          <rect x="28" y="20" width="44" height="12.5" rx="1.5" fill={accent} />
          <rect x="44" y="20" width="12" height="6.5" fill={stroke} opacity="0.5" />
          <rect x="33.5" y="35.5" width="33" height="36.5" rx="1.5" fill={fill} />
          <rect x="22" y="75" width="56" height="10.5" rx="2" fill={base} />
          <line x1="38.5" y1="40" x2="38.5" y2="68" stroke={edge} strokeWidth="1.5" opacity="0.8" />
          <line x1="25" y1="80" x2="75" y2="80" stroke={rim} strokeWidth="1" opacity="0.7" />
        </g>
      );
    case 'n':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          <polygon points="33,72 33,36 52,17.5 73,30 64.5,44 50,44 64.5,72" fill={fill} />
          <rect x="23" y="75" width="54" height="10.5" rx="2" fill={base} />
          <line x1="38.5" y1="38" x2="52" y2="24.5" stroke={edge} strokeWidth="1.6" />
          <line x1="26" y1="80" x2="74" y2="80" stroke={rim} strokeWidth="1" opacity="0.7" />
        </g>
      );
    case 'b':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          <polygon points="50,15 67,42 58.5,72 41.5,72 33,42" fill={fill} />
          <line x1="42" y1="35" x2="58" y2="49" stroke={detail} strokeWidth="2.1" />
          <circle cx="50" cy="15" r="4.2" fill={accent} />
          <rect x="23" y="75" width="54" height="10.5" rx="2" fill={base} />
          <line x1="26" y1="80" x2="74" y2="80" stroke={rim} strokeWidth="1" opacity="0.7" />
        </g>
      );
    case 'q':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          <polygon points="23,25 38,44 50,17.5 62,44 77,25 69.5,72 30.5,72" fill={fill} />
          <circle cx="50" cy="15.5" r="4.6" fill={accent} />
          <circle cx="23" cy="24" r="3.4" fill={accent} />
          <circle cx="77" cy="24" r="3.4" fill={accent} />
          <rect x="21" y="75" width="58" height="10.5" rx="2" fill={base} />
          <line x1="24" y1="80" x2="76" y2="80" stroke={rim} strokeWidth="1" opacity="0.7" />
        </g>
      );
    case 'k':
      return (
        <g stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          <rect x="47" y="10.5" width="6" height="16.5" fill={accent} />
          <rect x="41" y="15.5" width="18" height="5" fill={accent} />
          <polygon points="29,30 71,30 65.5,72 34.5,72" fill={fill} />
          <line x1="36" y1="45" x2="64" y2="45" stroke={edge} strokeWidth="1.6" />
          <rect x="21" y="75" width="58" height="10.5" rx="2" fill={base} />
          <line x1="24" y1="80" x2="76" y2="80" stroke={rim} strokeWidth="1" opacity="0.7" />
        </g>
      );
  }
}

function renderImperial(
  type: PieceType,
  fill: string,
  accent: string,
  base: string,
  stroke: string,
  rim: string,
  detail: string,
  edge: string
) {
  switch (type) {
    case 'p':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
          <path
            d="M50 18.5 C42.5 18.5 38.5 24.5 38.5 31 C38.5 36 41.5 39 45 41 L34.5 73 L65.5 73 L55 41 C58.5 39 61.5 36 61.5 31 C61.5 24.5 57.5 18.5 50 18.5 Z"
            fill={fill}
          />
          <ellipse cx="50" cy="42" rx="14.5" ry="3.3" fill={accent} />
          <path d="M23 85.5 L27.5 73 L72.5 73 L77 85.5 Z" fill={base} />
          <ellipse cx="50" cy="85.5" rx="27" ry="3" fill={accent} />
          <path d="M44 24 C42.5 27 42.5 32 44 35" fill="none" stroke={edge} strokeWidth="1.2" opacity="0.75" />
        </g>
      );
    case 'r':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
          <path
            d="M30 17.5 H37.5 V24.5 H45 V17.5 H55 V24.5 H62.5 V17.5 H70 V34 L63.5 40 V73 H36.5 V40 L30 34 Z"
            fill={fill}
          />
          <rect x="32.5" y="34" width="35" height="4.8" rx="1.5" fill={accent} />
          <path d="M21 86 L26.5 73 H73.5 L79 86 Z" fill={base} />
          <line x1="43.5" y1="42" x2="43.5" y2="70" stroke={edge} strokeWidth="1.35" opacity="0.78" />
          <line x1="56.5" y1="42" x2="56.5" y2="70" stroke={rim} strokeWidth="1.2" opacity="0.55" />
        </g>
      );
    case 'n':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M31.5 73 C31.5 56 36.5 46 43 41 C37 42 29 44 24.5 40 C21.5 36 26.5 29 33.5 24 C39.5 19 43.5 13 48 11.5 L52 17 C62.5 17 72.5 26 74.5 42 C76.5 55 71.5 66 68.5 73 Z"
            fill={fill}
          />
          <path d="M53 21.5 C63 26 67.5 36 66.5 56" fill="none" stroke={edge} strokeWidth="1.65" />
          <circle cx="38" cy="28" r="2.2" fill={detail} stroke="none" />
          <path d="M21 86 L26.5 73 H73.5 L79 86 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.1" opacity="0.7" />
        </g>
      );
    case 'b':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
          <polygon points="50,10.5 54.5,18 50,22 45.5,18" fill={accent} />
          <path d="M50 21 C35.5 29 32.5 44 38.5 56 H61.5 C67.5 44 64.5 29 50 21 Z" fill={fill} />
          <path d="M43 34 L57 48 M57 34 L43 48" stroke={detail} strokeWidth="1.9" />
          <ellipse cx="50" cy="57" rx="16.5" ry="3.5" fill={accent} />
          <path d="M37.5 60 L32.5 73 H67.5 L62.5 60 Z" fill={fill} />
          <path d="M21 86 L26.5 73 H73.5 L79 86 Z" fill={base} />
          <line x1="25" y1="81" x2="75" y2="81" stroke={rim} strokeWidth="1.1" opacity="0.7" />
        </g>
      );
    case 'q':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
          <polygon points="50,10.5 54.5,17.5 50,21.5 45.5,17.5" fill={accent} />
          <path
            d="M20.5 28.5 L34.5 55 H65.5 L79.5 28.5 L64.5 43 L64.5 21.5 L54 41 L50 19.5 L46 41 L35.5 21.5 L35.5 43 Z"
            fill={fill}
          />
          <ellipse cx="50" cy="56" rx="18.5" ry="3.5" fill={accent} />
          <path d="M33.5 59 L29.5 73 H70.5 L66.5 59 Z" fill={fill} />
          <path d="M20 86 L25.5 73 H74.5 L80 86 Z" fill={base} />
          <line x1="24" y1="81" x2="76" y2="81" stroke={rim} strokeWidth="1.1" opacity="0.7" />
        </g>
      );
    case 'k':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
          <path
            d="M47.2 8.5 H52.8 V14.5 H59.5 V19.5 H52.8 V25.5 H47.2 V19.5 H40.5 V14.5 H47.2 Z"
            fill={accent}
          />
          <path
            d="M50 25.5 C37.5 25.5 23.5 31 23.5 42 C23.5 49 28.5 55 33.5 57 H66.5 C71.5 55 76.5 49 76.5 42 C76.5 31 62.5 25.5 50 25.5 Z"
            fill={fill}
          />
          <path
            d="M39.5 31 C45 36 45 48 42 56 M60.5 31 C55 36 55 48 58 56"
            fill="none"
            stroke={edge}
            strokeWidth="1.5"
          />
          <ellipse cx="50" cy="58" rx="18.5" ry="3.5" fill={accent} />
          <path d="M33.5 61 L29.5 73 H70.5 L66.5 61 Z" fill={fill} />
          <path d="M20 86 L25.5 73 H74.5 L80 86 Z" fill={base} />
          <line x1="24" y1="81" x2="76" y2="81" stroke={rim} strokeWidth="1.1" opacity="0.7" />
        </g>
      );
  }
}
