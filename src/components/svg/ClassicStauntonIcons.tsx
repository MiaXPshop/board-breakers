import React, { useId } from 'react';
import { ClassicColor, ClassicPieceKind } from '../../engine/classicChess';

interface ClassicStauntonIconProps {
  kind: ClassicPieceKind;
  color: ClassicColor;
  className?: string;
}

/**
 * High-contrast, sculpted vector Staunton chess pieces for Secret Mode #1 («Обычные шахматы»).
 * - Black pieces feature a crisp bright rim halo (`paintOrder="stroke"`) + luminous internal details
 *   so they stay razor-sharp on dark tiles in Slate, Neon, and Wood themes.
 * - White pieces feature warm ivory-marble shading + dark charcoal outline.
 * - Strictly uses React `useId()` for all <defs> IDs.
 */
export const ClassicStauntonIcon: React.FC<ClassicStauntonIconProps> = ({
  kind,
  color,
  className = 'h-full w-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const fillGradId = `staunton-fill-${kind}-${color}-${uid}`;
  const sheenGradId = `staunton-sheen-${kind}-${color}-${uid}`;
  const shadowGradId = `staunton-shadow-${kind}-${color}-${uid}`;

  const isWhite = color === 'white';
  const stopTop = isWhite ? '#ffffff' : '#525c70';
  const stopMid = isWhite ? '#f1ede4' : '#262c38';
  const stopBot = isWhite ? '#d5cec0' : '#10141c';
  const stroke = isWhite ? '#1b202b' : '#f1f5f9';
  const innerStroke = isWhite ? '#334155' : '#dbe4f0';
  const strokeWidth = isWhite ? '1.8' : '2.1';

  const renderShape = () => {
    switch (kind) {
      case 'king':
        return (
          <>
            <path d="M22.5 11.6V5.8" stroke={stroke} strokeWidth={strokeWidth} />
            <path d="M19.8 8.2h5.4" stroke={stroke} strokeWidth={strokeWidth} />
            <path
              d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path d="M11.5 30c5.5-2.8 15.5-2.8 21 0" stroke={innerStroke} strokeWidth="1.25" />
            <path d="M11.5 33.5c5.5-2.8 15.5-2.8 21 0" stroke={innerStroke} strokeWidth="1.25" />
            <path d="M11.5 36.8c5.5-2.6 15.5-2.6 21 0" stroke={innerStroke} strokeWidth="1.25" />
          </>
        );

      case 'queen':
        return (
          <>
            <circle cx="6.2" cy="12" r="2.2" fill={`url(#${fillGradId})`} stroke={stroke} strokeWidth={strokeWidth} style={{ paintOrder: 'stroke' }} />
            <circle cx="14" cy="9" r="2.2" fill={`url(#${fillGradId})`} stroke={stroke} strokeWidth={strokeWidth} style={{ paintOrder: 'stroke' }} />
            <circle cx="22.5" cy="8" r="2.2" fill={`url(#${fillGradId})`} stroke={stroke} strokeWidth={strokeWidth} style={{ paintOrder: 'stroke' }} />
            <circle cx="31" cy="9" r="2.2" fill={`url(#${fillGradId})`} stroke={stroke} strokeWidth={strokeWidth} style={{ paintOrder: 'stroke' }} />
            <circle cx="38.8" cy="12" r="2.2" fill={`url(#${fillGradId})`} stroke={stroke} strokeWidth={strokeWidth} style={{ paintOrder: 'stroke' }} />
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path
              d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path d="M11.5 30c3.5-1 18.5-1 22 0" stroke={innerStroke} strokeWidth="1.25" />
            <path d="M12 33.5c6-1 15-1 21 0" stroke={innerStroke} strokeWidth="1.25" />
            <path d="M11.5 36.8c6.5-1 15.5-1 22 0" stroke={innerStroke} strokeWidth="1.15" />
          </>
        );

      case 'rook':
        return (
          <>
            <path
              d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path
              d="M34 14l-3 3H14l-3-3"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path
              d="M31 17v12.5H14V17"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path
              d="M31 29.5l1.5 2.5h-20l1.5-2.5"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path d="M14 17h17M14 29.5h17M12.5 35.8h20" stroke={innerStroke} strokeWidth="1.25" />
          </>
        );

      case 'bishop':
        return (
          <>
            <path
              d="M9 36c3.4-.97 10.1.43 13.5-2 3.4 2.43 10.1 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.4-.97-10.1.46-13.5-1-3.4 1.46-10.1.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.46 3-2 3-2z"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path
              d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <circle
              cx="22.5"
              cy="8"
              r="2.3"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" stroke={innerStroke} strokeWidth="1.35" />
          </>
        );

      case 'knight':
        return (
          <>
            <path
              d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path
              d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <circle cx="15.5" cy="15.5" r="1.35" fill={innerStroke} stroke="none" />
            <path d="M24.5 14c4.5 2.5 8 7.5 8.5 17" stroke={`url(#${sheenGradId})`} strokeWidth="1.3" opacity="0.7" />
            <path d="M12.5 38.2h25" stroke={innerStroke} strokeWidth="1.25" />
          </>
        );

      case 'pawn':
        return (
          <>
            <path
              d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
              fill={`url(#${fillGradId})`}
              stroke={stroke}
              strokeWidth={strokeWidth}
              style={{ paintOrder: 'stroke' }}
            />
            <path d="M14 36.2h17" stroke={innerStroke} strokeWidth="1.25" />
            <path d="M18.5 26.2h8" stroke={innerStroke} strokeWidth="1.15" />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={fillGradId} x1="8" y1="6" x2="36" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={stopTop} />
          <stop offset="52%" stopColor={stopMid} />
          <stop offset="100%" stopColor={stopBot} />
        </linearGradient>
        <linearGradient id={sheenGradId} x1="14" y1="10" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
        </linearGradient>
        <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Subtle grounded contact shadow */}
      <ellipse cx="22.5" cy="40.5" rx="14.5" ry="2.8" fill={`url(#${shadowGradId})`} />

      <g strokeLinecap="round" strokeLinejoin="round">{renderShape()}</g>
    </svg>
  );
};
