import React, { useId } from 'react';
import { Team, UnitId } from '../../engine/types';

interface PlanetOfApesIconProps {
  unitId: UnitId;
  team?: Team;
  className?: string;
}

/**
 * Hand-crafted vector portraits for the Planet of the Apes faction (Wave 4 v1.5.0).
 * Every SVG <defs> ID is generated via React useId() (zero static ID collisions).
 */
export const PlanetOfApesIcon: React.FC<PlanetOfApesIconProps> = ({
  unitId,
  team = 'white',
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '_');
  const ringPrimary = team === 'white' ? '#4ade80' : '#f43f5e';
  const ringSecondary = team === 'white' ? '#16a34a' : '#b91c1c';
  const bgInner = team === 'white' ? '#0d2b1d' : '#2d0c18';
  const bgOuter = team === 'white' ? '#071a12' : '#18070f';

  const ringId = `ape-ring-${unitId}-${uid}`;
  const bgId = `ape-bg-${unitId}-${uid}`;
  const accentId = `ape-acc-${unitId}-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringId} x1="0" y1="0" x2="64" y2="64">
          <stop offset="0%" stopColor={ringPrimary} />
          <stop offset="100%" stopColor={ringSecondary} />
        </linearGradient>
        <radialGradient id={bgId} cx="50%" cy="40%" r="58%">
          <stop offset="0%" stopColor={bgInner} />
          <stop offset="100%" stopColor={bgOuter} />
        </radialGradient>
        <linearGradient id={accentId} x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#16a34a" />
        </linearGradient>
      </defs>

      <circle cx="32" cy="32" r="29" fill={`url(#${bgId})`} stroke={`url(#${ringId})`} strokeWidth="2.8" />
      <circle cx="32" cy="32" r="25.5" stroke={ringPrimary} strokeOpacity="0.25" strokeWidth="1" />

      {unitId === 'ape_scout' && (
        <g>
          {/* Wooden spear diagonally behind */}
          <line x1="16" y1="50" x2="49" y2="15" stroke="#92400e" strokeWidth="2.6" strokeLinecap="round" />
          <polygon points="49,15 53,11 45,12" fill="#e2e8f0" />
          {/* Chimp scout ears & dark fur */}
          <circle cx="17" cy="31" r="5" fill="#44403c" stroke="#292524" strokeWidth="1.4" />
          <circle cx="47" cy="31" r="5" fill="#44403c" stroke="#292524" strokeWidth="1.4" />
          <ellipse cx="32" cy="33" rx="14.5" ry="15.5" fill="#292524" stroke="#57534e" strokeWidth="1.4" />
          {/* Face mask */}
          <ellipse cx="32" cy="36" rx="10.5" ry="10" fill="#a8a29e" />
          <path d="M23 28 Q32 24 41 28" stroke="#1c1917" strokeWidth="2.8" strokeLinecap="round" />
          {/* Leaf war paint & focused eyes */}
          <circle cx="27.5" cy="32" r="2" fill="#0c0a09" />
          <circle cx="36.5" cy="32" r="2" fill="#0c0a09" />
          <circle cx="28" cy="31.5" r="0.7" fill="#ffffff" />
          <circle cx="37" cy="31.5" r="0.7" fill="#ffffff" />
          <path d="M22 36 L26 35 M38 35 L42 36" stroke="#22c55e" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M28 41 Q32 43 36 41" stroke="#44403c" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {unitId === 'ape_morris' && (
        <g>
          {/* Wise Orangutan Morris: broad ginger mane + cheek flanges */}
          <ellipse cx="32" cy="34" rx="19" ry="18" fill="#9a3412" stroke="#c2410c" strokeWidth="1.6" />
          <path d="M14 26 Q11 36 16 44 M50 26 Q53 36 48 44" stroke="#ea580c" strokeWidth="3.5" strokeLinecap="round" />
          {/* Broad cheek flanges */}
          <ellipse cx="20" cy="35" rx="5.5" ry="9" fill="#57534e" stroke="#292524" strokeWidth="1.2" />
          <ellipse cx="44" cy="35" rx="5.5" ry="9" fill="#57534e" stroke="#292524" strokeWidth="1.2" />
          {/* Gentle wise face */}
          <ellipse cx="32" cy="35" rx="10.5" ry="11.5" fill="#78716c" />
          <circle cx="27.5" cy="31.5" r="2" fill="#1c1917" />
          <circle cx="36.5" cy="31.5" r="2" fill="#1c1917" />
          <circle cx="28" cy="31" r="0.7" fill="#fef08a" />
          <circle cx="37" cy="31" r="0.7" fill="#fef08a" />
          <ellipse cx="32" cy="37" rx="3.2" ry="1.8" fill="#44403c" />
          <path d="M27.5 41.5 Q32 44 36.5 41.5" stroke="#292524" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {unitId === 'ape_rocket' && (
        <g>
          {/* Loyal Chimp Rocket: scarred fierce grin & bandolier */}
          <circle cx="16.5" cy="30" r="5" fill="#44403c" stroke="#1c1917" strokeWidth="1.3" />
          <circle cx="47.5" cy="30" r="5" fill="#44403c" stroke="#1c1917" strokeWidth="1.3" />
          <ellipse cx="32" cy="33" rx="15" ry="16" fill="#1c1917" stroke="#65a30d" strokeWidth="1.5" />
          <ellipse cx="32" cy="36.5" rx="11" ry="10.5" fill="#a8a29e" />
          {/* Fierce brow */}
          <path d="M22 27 L32 30 L42 27" stroke="#0c0a09" strokeWidth="3" strokeLinecap="round" />
          <circle cx="27" cy="32" r="2.1" fill="#0c0a09" />
          <circle cx="37" cy="32" r="2.1" fill="#0c0a09" />
          <circle cx="27.6" cy="31.5" r="0.8" fill="#bef264" />
          <circle cx="37.6" cy="31.5" r="0.8" fill="#bef264" />
          {/* War stripe + determined mouth */}
          <line x1="21" y1="36" x2="43" y2="36" stroke="#84cc16" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d="M26 42 Q32 39.5 38 42" stroke="#292524" strokeWidth="1.9" strokeLinecap="round" />
        </g>
      )}

      {unitId === 'ape_noa' && (
        <g>
          {/* Soaring golden eagle Sun behind Noa */}
          <path d="M12 20 Q22 12 32 18 Q42 12 52 20 L46 25 Q38 20 32 23 Q26 20 18 25 Z" fill="#f59e0b" stroke="#78350f" strokeWidth="1.2" />
          <polygon points="32,14 34,19 30,19" fill="#fef08a" />
          {/* Young chimp Noa */}
          <circle cx="19" cy="36" r="4.2" fill="#44403c" />
          <circle cx="45" cy="36" r="4.2" fill="#44403c" />
          <ellipse cx="32" cy="38" rx="13" ry="13.5" fill="#292524" stroke="#38bdf8" strokeWidth="1.4" />
          <ellipse cx="32" cy="40.5" rx="9.5" ry="9" fill="#d6d3d1" />
          <circle cx="28" cy="36.5" r="2" fill="#0c0a09" />
          <circle cx="36" cy="36.5" r="2" fill="#0c0a09" />
          <circle cx="28.5" cy="36" r="0.8" fill="#38bdf8" />
          <circle cx="36.5" cy="36" r="0.8" fill="#38bdf8" />
          <path d="M28 45 Q32 47 36 45" stroke="#44403c" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}

      {unitId === 'ape_koba' && (
        <g>
          {/* Koba: scarred bonobo with trophy rifle barrel & ruthless glowing eye */}
          <line x1="12" y1="50" x2="52" y2="44" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="17" cy="30" r="4.8" fill="#292524" />
          <circle cx="47" cy="30" r="4.8" fill="#292524" />
          <ellipse cx="32" cy="31" rx="14.5" ry="15.5" fill="#1c1917" stroke="#ef4444" strokeWidth="1.7" />
          <ellipse cx="32" cy="34" rx="10.5" ry="10.5" fill="#78716c" />
          {/* Signature diagonal facial scar */}
          <path d="M22 23 L30 41" stroke="#dc2626" strokeWidth="2.3" strokeLinecap="round" />
          {/* Blind scarred left eye + furious right eye */}
          <line x1="24.5" y1="29.5" x2="29.5" y2="32.5" stroke="#fca5a5" strokeWidth="1.8" />
          <circle cx="37" cy="30.5" r="2.4" fill="#ef4444" />
          <circle cx="37" cy="30.5" r="1" fill="#fef08a" />
          {/* Snarling fangs */}
          <path d="M25 39 Q32 36 39 39 Q32 44 25 39 Z" fill="#450a0a" stroke="#1c1917" strokeWidth="1.2" />
          <polygon points="27,39 28.5,41.8 30,39" fill="#f8fafc" />
          <polygon points="34,39 35.5,41.8 37,39" fill="#f8fafc" />
        </g>
      )}

      {unitId === 'ape_caesar' && (
        <g>
          {/* Caesar (King): iconic glowing green-gold leader eyes, tribal war paint & golden diamond crest */}
          <polygon points="32,7 36,14 32,17 28,14" fill={`url(#${accentId})`} stroke="#fef08a" strokeWidth="1" />
          <circle cx="16.5" cy="31" r="5.2" fill="#44403c" stroke="#1c1917" strokeWidth="1.4" />
          <circle cx="47.5" cy="31" r="5.2" fill="#44403c" stroke="#1c1917" strokeWidth="1.4" />
          <ellipse cx="32" cy="34" rx="15" ry="16" fill="#1c1917" stroke="#22c55e" strokeWidth="1.8" />
          <ellipse cx="32" cy="37" rx="11" ry="11" fill="#a8a29e" />
          {/* White tribal war paint stripes */}
          <path d="M22 36 L27 37.5 M37 37.5 L42 36" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M29 22 L32 26 L35 22" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          {/* Wise emerald eyes of Caesar */}
          <path d="M22 29 Q32 25 42 29" stroke="#0c0a09" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="27.2" cy="32.2" r="2.5" fill="#15803d" stroke="#052e16" strokeWidth="0.9" />
          <circle cx="36.8" cy="32.2" r="2.5" fill="#15803d" stroke="#052e16" strokeWidth="0.9" />
          <circle cx="27.7" cy="31.6" r="0.9" fill="#fef08a" />
          <circle cx="37.3" cy="31.6" r="0.9" fill="#fef08a" />
          {/* Noble stern expression */}
          <path d="M27 42.5 Q32 41 37 42.5" stroke="#292524" strokeWidth="1.9" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
