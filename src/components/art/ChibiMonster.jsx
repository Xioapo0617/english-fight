import React from 'react';

export default function ChibiMonster({ monsterId = 'slime', size = 110, pose = 'idle', className = '' }) {
  const poseClass =
    pose === 'attack' ? 'chibi-monster-attack' : pose === 'hit' ? 'chibi-hit' : 'chibi-idle';

  return (
    <div
      className={`chibi-monster-wrap ${poseClass} ${className}`}
      style={{
        width: size,
        height: size,
        position: 'relative',
        flexShrink: 0,
      }}
      aria-label={monsterId}
    >
      <img
        src={`./assets/monsters/${monsterId}.png`}
        alt={monsterId}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 3px 3px rgba(0,0,0,0.22))',
        }}
      />
    </div>
  );
}
