import React, { useEffect, useState } from 'react';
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

// Fist center in normalized hero image coordinates (x, y) and fist overlay clip box
const FIST_ANCHOR = {
  male: { x: 29.5, y: 58.5, clip: 'polygon(18% 51%, 36% 51%, 36% 66%, 18% 66%)' },
  female: { x: 26.5, y: 59.5, clip: 'polygon(16% 52%, 34% 52%, 34% 67%, 16% 67%)' },
};

// Per-weapon grip point (gx%, gy%) inside weapon 256x256 PNG so the fist covers the handle middle
// and the pommel peeks out below the fist.
const WEAPON_GRIPS = {
  w_wood_sword: { gx: 26, gy: 74, rot: -52, scale: 0.48 },
  w_iron_blade: { gx: 26, gy: 74, rot: -52, scale: 0.48 },
  w_hunter_bow: { gx: 52, gy: 52, rot: -22, scale: 0.48 },
  w_steel_katana: { gx: 24, gy: 76, rot: -50, scale: 0.50 },
  w_emerald_staff: { gx: 36, gy: 64, rot: -48, scale: 0.52 },
  w_frost_lance: { gx: 28, gy: 72, rot: -52, scale: 0.50 },
  w_crimson_axe: { gx: 34, gy: 66, rot: -48, scale: 0.50 },
  w_thunder_blade: { gx: 26, gy: 74, rot: -52, scale: 0.50 },
  w_starlight_wand: { gx: 35, gy: 65, rot: -48, scale: 0.50 },
  w_excalibur: { gx: 26, gy: 74, rot: -52, scale: 0.52 },
};

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const recolorCache = new Map();

function recolorHeroImage(img, gender, hairColor, capeColor, armorColor) {
  const key = `${gender}|${hairColor}|${capeColor}|${armorColor}`;
  if (recolorCache.has(key)) return recolorCache.get(key);

  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const [hr, hg, hb] = hexToRgb(hairColor);
  const [cr, cg, cb] = hexToRgb(capeColor);
  const [ar, ag, ab] = hexToRgb(armorColor);

  const isDefaultHair = hairColor.toLowerCase() === '#7c4a2d';
  const isDefaultCape = capeColor.toLowerCase() === '#ef4444';
  const isDefaultArmor = armorColor.toLowerCase() === '#3b82f6';

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a < 20) continue;

      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (lum < 0.14 || lum > 0.95) continue;

      // Face Protection Zone: oval over center face & eyes (never tint face!)
      const fx = (nx - 0.5) / 0.19;
      const fy = (ny - 0.36) / 0.13;
      const inFaceProtection = fx * fx + fy * fy < 1.0 && r > 180 && g > 130 && b > 95;
      if (inFaceProtection) continue;

      if (!isDefaultHair && ny < 0.62 && r > g + 12 && g >= b + 8 && lum < 0.72) {
        const factor = Math.min(1.35, lum / 0.38);
        data[idx] = Math.min(255, Math.round(hr * factor));
        data[idx + 1] = Math.min(255, Math.round(hg * factor));
        data[idx + 2] = Math.min(255, Math.round(hb * factor));
        continue;
      }

      if (!isDefaultCape && ny > 0.48 && r > 125 && r > g * 1.45 && r > b * 1.45) {
        const factor = Math.min(1.35, lum / 0.36);
        data[idx] = Math.min(255, Math.round(cr * factor));
        data[idx + 1] = Math.min(255, Math.round(cg * factor));
        data[idx + 2] = Math.min(255, Math.round(cb * factor));
        continue;
      }

      if (!isDefaultArmor && ny > 0.50 && ny < 0.84 && b > r + 24 && b > g + 10) {
        const factor = Math.min(1.35, lum / 0.42);
        data[idx] = Math.min(255, Math.round(ar * factor));
        data[idx + 1] = Math.min(255, Math.round(ag * factor));
        data[idx + 2] = Math.min(255, Math.round(ab * factor));
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const url = canvas.toDataURL('image/png');
  recolorCache.set(key, url);
  return url;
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
  const baseSrc = gender === 'female' ? './assets/hero_female.png' : './assets/hero_male.png';
  const weapon = equipped.weapon ? EQUIPMENT_MAP.get(equipped.weapon) : null;
  const armor = equipped.armor ? EQUIPMENT_MAP.get(equipped.armor) : null;
  const accessory = equipped.accessory ? EQUIPMENT_MAP.get(equipped.accessory) : null;
  const armorColor = armor?.color || '#3b82f6';

  const [heroSrc, setHeroSrc] = useState(baseSrc);

  useEffect(() => {
    let active = true;
    const isDefault =
      hairColor.toLowerCase() === '#7c4a2d' &&
      capeColor.toLowerCase() === '#ef4444' &&
      armorColor.toLowerCase() === '#3b82f6';

    if (isDefault) {
      setHeroSrc(baseSrc);
      return;
    }

    const cacheKey = `${gender}|${hairColor}|${capeColor}|${armorColor}`;
    if (recolorCache.has(cacheKey)) {
      setHeroSrc(recolorCache.get(cacheKey));
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      try {
        const recolored = recolorHeroImage(img, gender, hairColor, capeColor, armorColor);
        setHeroSrc(recolored);
      } catch {
        setHeroSrc(baseSrc);
      }
    };
    img.src = baseSrc;
    return () => {
      active = false;
    };
  }, [baseSrc, gender, hairColor, capeColor, armorColor]);

  const poseClass =
    pose === 'attack' ? 'chibi-attack' : pose === 'hit' ? 'chibi-hit' : 'chibi-idle';

  if (bustOnly) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          overflow: 'hidden',
          position: 'relative',
          background: '#bae6fd',
          flexShrink: 0,
        }}
        className={className}
      >
        <img
          src={heroSrc}
          alt="勇者頭像"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '50% 10%',
            transform: 'scale(1.42)',
            display: 'block',
          }}
        />
      </div>
    );
  }

  const anchor = FIST_ANCHOR[gender] || FIST_ANCHOR.male;
  const grip = weapon ? WEAPON_GRIPS[weapon.id] || { gx: 26, gy: 74, rot: -52, scale: 0.48 } : null;

  return (
    <div
      className={`chibi-hero-wrap ${poseClass} ${className}`}
      style={{
        width: size,
        height: size,
        position: 'relative',
        flexShrink: 0,
        userSelect: 'none',
      }}
      aria-label="Q版勇者"
    >
      {/* Layer 1: Base Recolored Chibi Hero Sprite */}
      <img
        src={heroSrc}
        alt="Q版勇者"
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          position: 'relative',
          zIndex: 1,
          display: 'block',
          filter: 'drop-shadow(0 3px 3px rgba(0,0,0,0.22))',
        }}
      />

      {/* Layer 2: Equipped Weapon anchored so grip center = hero fist center */}
      {weapon && grip && (
        <img
          src={`./assets/equip/${weapon.id}.png`}
          alt={weapon.name}
          className={pose === 'attack' ? 'chibi-weapon-slash' : ''}
          style={{
            position: 'absolute',
            left: `${anchor.x - grip.gx * grip.scale}%`,
            top: `${anchor.y - grip.gy * grip.scale}%`,
            width: `${grip.scale * 100}%`,
            height: `${grip.scale * 100}%`,
            objectFit: 'contain',
            transform: `rotate(${grip.rot}deg)`,
            transformOrigin: `${grip.gx}% ${grip.gy}%`,
            '--weapon-rot': `${grip.rot}deg`,
            zIndex: 2,
            pointerEvents: 'none',
            filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.22))',
          }}
        />
      )}

      {/* Layer 3: Extracted Fist Overlay covering middle of weapon grip (pommel peeks out below!) */}
      {weapon && (
        <img
          src={heroSrc}
          alt=""
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            clipPath: anchor.clip,
            zIndex: 3,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Equipped Armor Chest Emblem Badge (for visual tier distinction) */}
      {armor && armor.rarity !== 'common' && (
        <img
          src={`./assets/equip/${armor.id}.png`}
          alt={armor.name}
          style={{
            position: 'absolute',
            left: '40%',
            top: '59%',
            width: '22%',
            height: '22%',
            objectFit: 'contain',
            zIndex: 3,
            pointerEvents: 'none',
            opacity: 0.92,
          }}
        />
      )}

      {/* Equipped Accessory Floating Beside Shoulder */}
      {accessory && (
        <img
          src={`./assets/equip/${accessory.id}.png`}
          alt={accessory.name}
          className="chibi-acc-float"
          style={{
            position: 'absolute',
            right: '-4%',
            top: '26%',
            width: '32%',
            height: '32%',
            objectFit: 'contain',
            zIndex: 4,
            pointerEvents: 'none',
            filter: `drop-shadow(0 0 6px ${accessory.accent || '#fde047'})`,
          }}
        />
      )}
    </div>
  );
}
