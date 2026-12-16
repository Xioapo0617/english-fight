import React from 'react';
import { EQUIPMENT_MAP } from '../../data/equipment.js';

export function EquipIcon({ itemId, size = 44, silhouette = false }) {
  const item = EQUIPMENT_MAP.get(itemId);
  if (!item) return null;

  return (
    <img
      src={`./assets/equip/${item.id}.png`}
      alt={item.name}
      width={size}
      height={size}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
        filter: silhouette ? 'brightness(0) opacity(0.35)' : 'drop-shadow(0 1px 1px rgba(0,0,0,0.18))',
      }}
    />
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
