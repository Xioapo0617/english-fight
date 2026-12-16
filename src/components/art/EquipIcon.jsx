import React from 'react';
import { EQUIPMENT_MAP } from '../../data/equipment.js';

export function EquipIcon({ itemId, size = 44, silhouette = false }) {
  const item = EQUIPMENT_MAP.get(itemId);
  if (!item) return null;
  const c = silhouette ? '#94a3b8' : item.color;
  const a = silhouette ? '#cbd5e1' : item.accent;
  const o = silhouette ? '#64748b' : '#1e1b18';

  return (
    <svg viewBox="0 0 48 48" width={size} height={size} style={{ display: 'block' }} aria-label={item.name}>
      {item.slot === 'weapon' && (
        <g transform="translate(24,24) rotate(35)">
          {item.shape === 'bow' ? (
            <>
              <path d="M-4,-15 Q12,0 -4,15" fill="none" stroke={c} strokeWidth="4.5" strokeLinecap="round" />
              <line x1="-4" y1="-14" x2="-4" y2="14" stroke="#f8fafc" strokeWidth="1.5" />
              <line x1="-10" y1="0" x2="12" y2="0" stroke={a} strokeWidth="2.5" />
            </>
          ) : item.shape === 'staff' ? (
            <>
              <rect x="-2.5" y="-8" width="5" height="24" rx="2" fill={c} stroke={o} strokeWidth="2" />
              <circle cx="0" cy="-12" r="7" fill={a} stroke={o} strokeWidth="2.2" />
            </>
          ) : item.shape === 'axe' ? (
            <>
              <rect x="-2" y="-12" width="4" height="28" rx="2" fill="#78350f" stroke={o} strokeWidth="2" />
              <path d="M2,-14 Q14,-16 12,-2 Q6,2 2,-4 Z" fill={c} stroke={o} strokeWidth="2.2" />
            </>
          ) : (
            <>
              <rect x="-2" y="6" width="4" height="10" rx="1.5" fill="#78350f" stroke={o} strokeWidth="2" />
              <rect x="-7" y="4" width="14" height="4" rx="1.5" fill={a} stroke={o} strokeWidth="2" />
              <polygon points="-4,4 4,4 3,-14 0,-19 -3,-14" fill={c} stroke={o} strokeWidth="2.2" />
            </>
          )}
        </g>
      )}

      {item.slot === 'armor' && (
        <g>
          <path
            d="M12,12 L18,9 L24,13 L30,9 L36,12 L40,20 L34,22 L34,39 L14,39 L14,22 L8,20 Z"
            fill={c}
            stroke={o}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M18,16 L24,23 L30,16" fill="none" stroke={a} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="14" y="30" width="20" height="4" fill={a} stroke={o} strokeWidth="1.6" />
        </g>
      )}

      {item.slot === 'accessory' && (
        <g>
          <circle cx="24" cy="24" r="13" fill={a} opacity="0.5" />
          <circle cx="24" cy="24" r="10" fill={c} stroke={o} strokeWidth="2.6" />
          <polygon points="24,16 27,22 33,24 27,26 24,32 21,26 15,24 21,22" fill={a} stroke={o} strokeWidth="1.4" />
        </g>
      )}
    </svg>
  );
}

export function ConsumableIcon({ id, size = 26 }) {
  const o = '#1e1b18';
  if (id === 'potion') {
    return (
      <svg viewBox="0 0 32 32" width={size} height={size}>
        <rect x="12" y="4" width="8" height="5" rx="1.5" fill="#a16207" stroke={o} strokeWidth="2" />
        <path d="M12,9 L20,9 L24,17 Q26,27 16,27 Q6,27 8,17 Z" fill="#ef4444" stroke={o} strokeWidth="2.2" />
        <circle cx="13" cy="18" r="2.2" fill="#fecaca" />
      </svg>
    );
  }
  if (id === 'hint') {
    return (
      <svg viewBox="0 0 32 32" width={size} height={size}>
        <circle cx="16" cy="14" r="9" fill="#fde047" stroke={o} strokeWidth="2.2" />
        <rect x="12" y="23" width="8" height="5" rx="2" fill="#94a3b8" stroke={o} strokeWidth="2" />
      </svg>
    );
  }
  if (id === 'freeze') {
    return (
      <svg viewBox="0 0 32 32" width={size} height={size}>
        <circle cx="16" cy="16" r="11" fill="#cffafe" stroke={o} strokeWidth="2.2" />
        <path d="M16,8 L16,24 M8,16 L24,16 M10,10 L22,22 M22,10 L10,22" stroke="#0284c7" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'double_gold') {
    return (
      <svg viewBox="0 0 32 32" width={size} height={size}>
        <circle cx="16" cy="16" r="11" fill="#facc15" stroke={o} strokeWidth="2.2" />
        <text x="16" y="20" textAnchor="middle" fontSize="11" fontWeight="900" fill={o}>2×G</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" width={size} height={size}>
      <path d="M7,25 Q10,8 26,6 Q24,20 12,23 Z" fill="#fb923c" stroke={o} strokeWidth="2.2" />
      <line x1="7" y1="25" x2="22" y2="10" stroke="#fff7ed" strokeWidth="2" />
    </svg>
  );
}
