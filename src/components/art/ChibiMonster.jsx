import React from 'react';

export default function ChibiMonster({ monsterId = 'slime', size = 110, pose = 'idle', className = '' }) {
  const o = '#1e1b18';
  const poseClass =
    pose === 'attack' ? 'chibi-monster-attack' : pose === 'hit' ? 'chibi-hit' : 'chibi-idle';

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={`chibi-monster-svg ${poseClass} ${className}`}
      style={{ overflow: 'visible', display: 'block' }}
      aria-label={monsterId}
    >
      {monsterId === 'slime' && (
        <g>
          <path d="M22,86 Q20,38 60,34 Q100,38 98,86 Q96,100 60,100 Q24,100 22,86 Z" fill="#22c55e" stroke={o} strokeWidth="3.5" />
          <ellipse cx="46" cy="52" rx="10" ry="6" fill="#bbf7d0" opacity="0.8" transform="rotate(-20 46 52)" />
          <circle cx="46" cy="70" r="5" fill={o} />
          <circle cx="74" cy="70" r="5" fill={o} />
          <circle cx="44.5" cy="68.5" r="1.8" fill="#fff" />
          <circle cx="72.5" cy="68.5" r="1.8" fill="#fff" />
          <path d="M53,80 Q60,85 67,80" fill="none" stroke={o} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}

      {monsterId === 'goblin' && (
        <g>
          <polygon points="22,42 4,34 26,56" fill="#84cc16" stroke={o} strokeWidth="3.2" strokeLinejoin="round" />
          <polygon points="98,42 116,34 94,56" fill="#84cc16" stroke={o} strokeWidth="3.2" strokeLinejoin="round" />
          <rect x="40" y="72" width="40" height="30" rx="10" fill="#78350f" stroke={o} strokeWidth="3.2" />
          <circle cx="60" cy="50" r="26" fill="#84cc16" stroke={o} strokeWidth="3.4" />
          <circle cx="49" cy="48" r="5" fill="#fef08a" stroke={o} strokeWidth="2" />
          <circle cx="71" cy="48" r="5" fill="#fef08a" stroke={o} strokeWidth="2" />
          <circle cx="49" cy="48" r="2.2" fill={o} />
          <circle cx="71" cy="48" r="2.2" fill={o} />
          <path d="M48,62 Q60,57 72,62" fill="none" stroke={o} strokeWidth="2.8" strokeLinecap="round" />
          <polygon points="52,61 55,66 58,61" fill="#fff" stroke={o} strokeWidth="1.5" />
        </g>
      )}

      {monsterId === 'skeleton' && (
        <g>
          <rect x="44" y="72" width="32" height="28" rx="8" fill="#e2e8f0" stroke={o} strokeWidth="3.2" />
          <line x1="48" y1="80" x2="72" y2="80" stroke={o} strokeWidth="2.5" />
          <line x1="48" y1="88" x2="72" y2="88" stroke={o} strokeWidth="2.5" />
          <circle cx="60" cy="48" r="26" fill="#f8fafc" stroke={o} strokeWidth="3.4" />
          <circle cx="49" cy="46" r="6" fill={o} />
          <circle cx="71" cy="46" r="6" fill={o} />
          <circle cx="50" cy="45" r="2" fill="#ef4444" />
          <circle cx="70" cy="45" r="2" fill="#ef4444" />
          <rect x="48" y="61" width="24" height="8" rx="3" fill="#fff" stroke={o} strokeWidth="2.4" />
          <line x1="54" y1="61" x2="54" y2="69" stroke={o} strokeWidth="2" />
          <line x1="60" y1="61" x2="60" y2="69" stroke={o} strokeWidth="2" />
          <line x1="66" y1="61" x2="66" y2="69" stroke={o} strokeWidth="2" />
        </g>
      )}

      {monsterId === 'zombie' && (
        <g>
          <rect x="38" y="72" width="44" height="30" rx="10" fill="#6b21a8" stroke={o} strokeWidth="3.2" />
          <circle cx="60" cy="48" r="26" fill="#4ade80" stroke={o} strokeWidth="3.4" />
          <path d="M68,30 L76,38 M76,30 L68,38" stroke="#166534" strokeWidth="3" strokeLinecap="round" />
          <circle cx="48" cy="48" r="5" fill="#fef08a" stroke={o} strokeWidth="2" />
          <circle cx="72" cy="48" r="4" fill={o} />
          <path d="M50,62 L56,59 L62,63 L70,59" fill="none" stroke={o} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}

      {monsterId === 'orc' && (
        <g>
          <rect x="34" y="70" width="52" height="34" rx="12" fill="#7c2d12" stroke={o} strokeWidth="3.4" />
          <circle cx="60" cy="48" r="28" fill="#16a34a" stroke={o} strokeWidth="3.5" />
          <path d="M42,38 L52,43 M78,38 L68,43" stroke={o} strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="48" cy="48" r="4.2" fill="#ef4444" stroke={o} strokeWidth="1.8" />
          <circle cx="72" cy="48" r="4.2" fill="#ef4444" stroke={o} strokeWidth="1.8" />
          <polygon points="44,64 49,54 54,64" fill="#fef9c3" stroke={o} strokeWidth="2" />
          <polygon points="66,64 71,54 76,64" fill="#fef9c3" stroke={o} strokeWidth="2" />
        </g>
      )}

      {monsterId === 'bat' && (
        <g>
          <path d="M36,54 Q10,32 8,62 Q22,68 38,66 Z" fill="#4338ca" stroke={o} strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M84,54 Q110,32 112,62 Q98,68 82,66 Z" fill="#4338ca" stroke={o} strokeWidth="3.2" strokeLinejoin="round" />
          <polygon points="40,34 34,16 50,28" fill="#6366f1" stroke={o} strokeWidth="3" />
          <polygon points="80,34 86,16 70,28" fill="#6366f1" stroke={o} strokeWidth="3" />
          <circle cx="60" cy="56" r="24" fill="#6366f1" stroke={o} strokeWidth="3.4" />
          <circle cx="50" cy="54" r="4.5" fill="#fb7185" stroke={o} strokeWidth="1.8" />
          <circle cx="70" cy="54" r="4.5" fill="#fb7185" stroke={o} strokeWidth="1.8" />
          <polygon points="52,64 55,71 58,64" fill="#fff" stroke={o} strokeWidth="1.6" />
          <polygon points="62,64 65,71 68,64" fill="#fff" stroke={o} strokeWidth="1.6" />
        </g>
      )}

      {monsterId === 'wizard' && (
        <g>
          <path d="M38,72 L82,72 L90,104 L30,104 Z" fill="#5b21b6" stroke={o} strokeWidth="3.2" strokeLinejoin="round" />
          <circle cx="60" cy="52" r="22" fill="#ddd6fe" stroke={o} strokeWidth="3.2" />
          <polygon points="26,38 94,38 60,8" fill="#7c3aed" stroke={o} strokeWidth="3.4" strokeLinejoin="round" />
          <rect x="44" y="33" width="32" height="5" fill="#fbbf24" stroke={o} strokeWidth="2" />
          <circle cx="51" cy="52" r="4" fill="#fbbf24" stroke={o} strokeWidth="2" />
          <circle cx="69" cy="52" r="4" fill="#fbbf24" stroke={o} strokeWidth="2" />
          <path d="M53,62 Q60,67 67,62" fill="none" stroke={o} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {monsterId === 'werewolf' && (
        <g>
          <rect x="36" y="72" width="48" height="30" rx="10" fill="#475569" stroke={o} strokeWidth="3.2" />
          <polygon points="36,36 30,14 50,28" fill="#64748b" stroke={o} strokeWidth="3" />
          <polygon points="84,36 90,14 70,28" fill="#64748b" stroke={o} strokeWidth="3" />
          <circle cx="60" cy="50" r="26" fill="#64748b" stroke={o} strokeWidth="3.4" />
          <ellipse cx="60" cy="58" rx="14" ry="10" fill="#cbd5e1" stroke={o} strokeWidth="2.4" />
          <circle cx="49" cy="45" r="4.2" fill="#f97316" stroke={o} strokeWidth="1.8" />
          <circle cx="71" cy="45" r="4.2" fill="#f97316" stroke={o} strokeWidth="1.8" />
          <polygon points="57,54 63,54 60,59" fill={o} />
        </g>
      )}

      {monsterId === 'demon_lord' && (
        <g>
          <path d="M32,74 L88,74 L94,106 L26,106 Z" fill="#7f1d1d" stroke={o} strokeWidth="3.4" strokeLinejoin="round" />
          <path d="M38,34 Q24,14 34,12 Q42,20 46,28 Z" fill="#fbbf24" stroke={o} strokeWidth="3" />
          <path d="M82,34 Q96,14 86,12 Q78,20 74,28 Z" fill="#fbbf24" stroke={o} strokeWidth="3" />
          <circle cx="60" cy="50" r="27" fill="#dc2626" stroke={o} strokeWidth="3.6" />
          <circle cx="49" cy="48" r="4.8" fill="#fde047" stroke={o} strokeWidth="2" />
          <circle cx="71" cy="48" r="4.8" fill="#fde047" stroke={o} strokeWidth="2" />
          <path d="M47,62 Q60,56 73,62" fill="none" stroke={o} strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {monsterId === 'bone_dragon' && (
        <g>
          <path d="M26,56 L6,30 L16,64 L32,68 Z" fill="#cbd5e1" stroke={o} strokeWidth="3" strokeLinejoin="round" />
          <path d="M94,56 L114,30 L104,64 L88,68 Z" fill="#cbd5e1" stroke={o} strokeWidth="3" strokeLinejoin="round" />
          <rect x="38" y="72" width="44" height="32" rx="10" fill="#e2e8f0" stroke={o} strokeWidth="3.4" />
          <polygon points="36,34 26,14 48,26" fill="#f8fafc" stroke={o} strokeWidth="3" />
          <polygon points="84,34 94,14 72,26" fill="#f8fafc" stroke={o} strokeWidth="3" />
          <path d="M32,48 Q32,22 60,22 Q88,22 88,48 Q86,70 60,72 Q34,70 32,48 Z" fill="#f8fafc" stroke={o} strokeWidth="3.6" />
          <circle cx="48" cy="46" r="5.5" fill={o} />
          <circle cx="72" cy="46" r="5.5" fill={o} />
          <circle cx="48" cy="46" r="2.5" fill="#ef4444" />
          <circle cx="72" cy="46" r="2.5" fill="#ef4444" />
          <path d="M45,62 L51,67 L57,62 L63,67 L69,62 L75,67" fill="none" stroke={o} strokeWidth="2.6" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
