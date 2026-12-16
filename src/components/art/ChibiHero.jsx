import React from 'react';
import { EQUIPMENT_MAP } from '../../data/equipment.js';

export const HAIR_COLORS = [
  { id: 'chestnut', label: '栗子棕', hex: '#7c4a2d' },
  { id: 'obsidian', label: '夜空黑', hex: '#27272a' },
  { id: 'amber', label: '陽光金', hex: '#f59e0b' },
  { id: 'crimson', label: '火焰紅', hex: '#dc2626' },
  { id: 'cobalt', label: '寶石藍', hex: '#2563eb' },
  { id: 'sakura', label: '櫻花粉', hex: '#ec4899' },
  { id: 'emerald', label: '森林綠', hex: '#10b981' },
  { id: 'silver', label: '銀月白', hex: '#cbd5e1' },
];

export const CAPE_COLORS = [
  { id: 'royal_red', label: '勇者紅', hex: '#ef4444' },
  { id: 'ocean_blue', label: '騎士藍', hex: '#3b82f6' },
  { id: 'forest_green', label: '游俠綠', hex: '#22c55e' },
  { id: 'violet', label: '魔導紫', hex: '#8b5cf6' },
  { id: 'gold', label: '榮耀金', hex: '#eab308' },
  { id: 'teal', label: '碧海青', hex: '#14b8a6' },
];

function renderWeaponInHand(weapon) {
  if (!weapon) return null;
  const c = weapon.color || '#a16207';
  const a = weapon.accent || '#fde047';
  const outline = '#1e1b18';

  // Fist center is at (96, 102)
  switch (weapon.shape) {
    case 'bow':
      return (
        <g transform="translate(96, 102)">
          <path d="M2,-26 Q18,0 2,26" fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" />
          <path d="M2,-26 Q18,0 2,26" fill="none" stroke={outline} strokeWidth="2" />
          <line x1="2" y1="-24" x2="2" y2="24" stroke="#f8fafc" strokeWidth="1.5" />
          <line x1="-6" y1="0" x2="18" y2="0" stroke={a} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'staff':
      return (
        <g transform="translate(96, 102) rotate(-18)">
          <rect x="-3" y="-34" width="6" height="52" rx="3" fill={c} stroke={outline} strokeWidth="2.8" />
          <circle cx="0" cy="-38" r="9" fill={a} stroke={outline} strokeWidth="2.8" />
          <circle cx="-2" cy="-40" r="3" fill="#ffffff" opacity="0.8" />
        </g>
      );
    case 'axe':
      return (
        <g transform="translate(96, 102) rotate(-20)">
          <rect x="-2.5" y="-32" width="5" height="46" rx="2.5" fill="#78350f" stroke={outline} strokeWidth="2.5" />
          <path d="M2,-30 Q18,-36 16,-18 Q8,-14 2,-20 Z" fill={c} stroke={outline} strokeWidth="2.8" />
          <path d="M12,-30 Q16,-24 14,-19" fill="none" stroke={a} strokeWidth="2" />
        </g>
      );
    case 'lance':
      return (
        <g transform="translate(96, 102) rotate(-22)">
          <rect x="-2.5" y="-26" width="5" height="48" rx="2.5" fill="#94a3b8" stroke={outline} strokeWidth="2.5" />
          <polygon points="0,-48 -8,-24 8,-24" fill={c} stroke={outline} strokeWidth="2.8" />
          <polygon points="0,-42 -3,-26 3,-26" fill={a} />
        </g>
      );
    case 'katana':
      return (
        <g transform="translate(96, 102) rotate(-28)">
          <rect x="-2.5" y="-4" width="5" height="16" rx="2" fill="#1e293b" stroke={outline} strokeWidth="2.5" />
          <rect x="-6" y="-6" width="12" height="4" rx="1.5" fill={a} stroke={outline} strokeWidth="2" />
          <path d="M-2,-6 Q-4,-28 2,-46 Q6,-28 3,-6 Z" fill={c} stroke={outline} strokeWidth="2.5" />
          <path d="M1,-40 Q3,-24 1,-8" fill="none" stroke={a} strokeWidth="1.8" />
        </g>
      );
    case 'greatsword':
      return (
        <g transform="translate(96, 102) rotate(-25)">
          <rect x="-3" y="-4" width="6" height="16" rx="2" fill="#78350f" stroke={outline} strokeWidth="2.5" />
          <rect x="-10" y="-7" width="20" height="5" rx="2" fill={a} stroke={outline} strokeWidth="2.5" />
          <polygon points="-6,-7 6,-7 5,-40 0,-48 -5,-40" fill={c} stroke={outline} strokeWidth="2.8" />
          <line x1="0" y1="-10" x2="0" y2="-40" stroke={a} strokeWidth="2.5" />
        </g>
      );
    case 'sword':
    default:
      return (
        <g transform="translate(96, 102) rotate(-24)">
          <rect x="-2.5" y="-4" width="5" height="14" rx="2" fill="#78350f" stroke={outline} strokeWidth="2.5" />
          <rect x="-8" y="-6" width="16" height="4.5" rx="2" fill={a} stroke={outline} strokeWidth="2.2" />
          <polygon points="-4.5,-6 4.5,-6 4,-34 0,-41 -4,-34" fill={c} stroke={outline} strokeWidth="2.6" />
          <line x1="0" y1="-9" x2="0" y2="-33" stroke={a} strokeWidth="1.8" />
        </g>
      );
  }
}

function renderFloatingAccessory(accessory) {
  if (!accessory) return null;
  const c = accessory.color || '#eab308';
  const a = accessory.accent || '#fef9c3';
  const outline = '#1e1b18';

  return (
    <g className="chibi-float-acc" transform="translate(22, 66)">
      <circle cx="0" cy="0" r="13" fill={a} opacity="0.45" />
      <circle cx="0" cy="0" r="9" fill={c} stroke={outline} strokeWidth="2.4" />
      <circle cx="-2.5" cy="-2.5" r="2.5" fill="#ffffff" opacity="0.85" />
    </g>
  );
}

export default function ChibiHero({
  gender = 'male',
  hairColor = '#7c4a2d',
  capeColor = '#ef4444',
  equipped = {},
  size = 120,
  pose = 'idle',
  bustOnly = false,
  className = '',
}) {
  const weapon = equipped.weapon ? EQUIPMENT_MAP.get(equipped.weapon) : null;
  const armor = equipped.armor ? EQUIPMENT_MAP.get(equipped.armor) : null;
  const accessory = equipped.accessory ? EQUIPMENT_MAP.get(equipped.accessory) : null;

  const armorMain = armor?.color || '#3b82f6';
  const armorTrim = armor?.accent || '#93c5fd';
  const outline = '#1e1b18';
  const skin = '#fde2c4';
  const blush = '#fda4af';

  const viewBox = bustOnly ? '18 8 84 74' : '0 0 128 140';
  const poseClass =
    pose === 'attack' ? 'chibi-attack' : pose === 'hit' ? 'chibi-hit' : 'chibi-idle';

  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={size}
      className={`chibi-hero-svg ${poseClass} ${className}`}
      style={{ overflow: 'visible', display: 'block' }}
      aria-label="Q版勇者"
    >
      {/* Back Cape */}
      {!bustOnly && (
        <path
          d="M36,80 Q24,108 26,124 L94,124 Q96,108 84,80 Z"
          fill={capeColor}
          stroke={outline}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      )}

      {/* Back Hair (female long hair) */}
      {gender === 'female' && (
        <path
          d="M28,44 Q22,74 30,88 L90,88 Q98,74 92,44 Z"
          fill={hairColor}
          stroke={outline}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      )}

      {/* Body & Armor */}
      {!bustOnly && (
        <g>
          {/* Legs & Boots */}
          <rect x="43" y="108" width="12" height="18" rx="5" fill="#475569" stroke={outline} strokeWidth="3" />
          <rect x="65" y="108" width="12" height="18" rx="5" fill="#475569" stroke={outline} strokeWidth="3" />
          <path d="M40,122 Q49,122 55,122 L56,128 Q47,130 39,128 Z" fill="#78350f" stroke={outline} strokeWidth="2.8" />
          <path d="M64,122 Q73,122 79,122 L81,128 Q72,130 64,128 Z" fill="#78350f" stroke={outline} strokeWidth="2.8" />

          {/* Torso Armor */}
          <path
            d="M38,80 Q60,74 82,80 L86,110 Q60,114 34,110 Z"
            fill={armorMain}
            stroke={outline}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Armor Texture / Trim */}
          {armor?.style === 'scale' && (
            <path d="M44,90 Q52,96 60,90 Q68,96 76,90 M46,100 Q53,105 60,100 Q67,105 74,100" fill="none" stroke={armorTrim} strokeWidth="2.5" strokeLinecap="round" />
          )}
          {armor?.style === 'plate' && (
            <path d="M44,83 L60,95 L76,83" fill="none" stroke={armorTrim} strokeWidth="3" strokeLinecap="round" />
          )}
          {armor?.style === 'robe' && (
            <polygon points="60,82 52,108 68,108" fill={armorTrim} opacity="0.8" />
          )}
          {/* Belt */}
          <rect x="37" y="102" width="46" height="6" rx="2" fill="#451a03" stroke={outline} strokeWidth="2.4" />
          <rect x="55" y="101" width="10" height="8" rx="2" fill={armorTrim} stroke={outline} strokeWidth="2" />

          {/* Left Arm */}
          <path d="M38,83 Q26,93 30,103" fill="none" stroke={armorMain} strokeWidth="9" strokeLinecap="round" />
          <path d="M38,83 Q26,93 30,103" fill="none" stroke={outline} strokeWidth="3" strokeLinecap="round" />
          <circle cx="30" cy="103" r="6" fill={skin} stroke={outline} strokeWidth="2.6" />
        </g>
      )}

      {/* Protected Head & Face Layer (Never tinted by hair/cape/armor!) */}
      <g>
        <ellipse cx="60" cy="50" rx="29" ry="27" fill={skin} stroke={outline} strokeWidth="3.4" />
        {/* Cheeks */}
        <ellipse cx="42" cy="57" rx="4.5" ry="2.5" fill={blush} opacity="0.7" />
        <ellipse cx="78" cy="57" rx="4.5" ry="2.5" fill={blush} opacity="0.7" />
        {/* Eyes */}
        <circle cx="48" cy="50" r="4.2" fill={outline} />
        <circle cx="72" cy="50" r="4.2" fill={outline} />
        <circle cx="46.8" cy="48.5" r="1.5" fill="#ffffff" />
        <circle cx="70.8" cy="48.5" r="1.5" fill="#ffffff" />
        {gender === 'female' && (
          <>
            <line x1="43" y1="46" x2="45" y2="48" stroke={outline} strokeWidth="2" strokeLinecap="round" />
            <line x1="77" y1="46" x2="75" y2="48" stroke={outline} strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {/* Mouth */}
        <path d="M55,59 Q60,63 65,59" fill="none" stroke={outline} strokeWidth="2.4" strokeLinecap="round" />
      </g>

      {/* Front Hair Bangs */}
      <path
        d={
          gender === 'female'
            ? 'M30,45 Q32,20 60,20 Q88,20 90,45 Q78,34 68,42 Q60,30 50,42 Q40,34 30,45 Z'
            : 'M30,44 Q33,18 60,18 Q87,18 90,44 Q77,32 66,41 Q58,28 48,40 Q38,32 30,44 Z'
        }
        fill={hairColor}
        stroke={outline}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Right Arm + Fist + Weapon (aligned to fist center 96,102) */}
      {!bustOnly && (
        <g>
          <path d="M82,84 Q93,92 96,102" fill="none" stroke={armorMain} strokeWidth="9" strokeLinecap="round" />
          <path d="M82,84 Q93,92 96,102" fill="none" stroke={outline} strokeWidth="3" strokeLinecap="round" />
          {renderWeaponInHand(weapon)}
          <circle cx="96" cy="102" r="6.5" fill={skin} stroke={outline} strokeWidth="2.8" />
        </g>
      )}

      {/* Floating Shoulder Accessory */}
      {!bustOnly && renderFloatingAccessory(accessory)}
    </svg>
  );
}
