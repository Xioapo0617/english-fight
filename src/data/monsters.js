export const MONSTERS = [
  { id: 'slime', name: '果凍史萊姆', tier: 'normal', color: '#22c55e', accent: '#bbf7d0' },
  { id: 'goblin', name: '狡猾哥布林', tier: 'normal', color: '#84cc16', accent: '#fef08a' },
  { id: 'skeleton', name: '骨頭骷髏兵', tier: 'normal', color: '#e2e8f0', accent: '#94a3b8' },
  { id: 'zombie', name: '呆萌小殭屍', tier: 'normal', color: '#4ade80', accent: '#a855f7' },
  { id: 'orc', name: '蠻力獸人', tier: 'elite', color: '#16a34a', accent: '#fca5a5' },
  { id: 'bat', name: '夜翼大蝙蝠', tier: 'normal', color: '#6366f1', accent: '#f43f5e' },
  { id: 'wizard', name: '暗影小巫師', tier: 'elite', color: '#7c3aed', accent: '#fbbf24' },
  { id: 'werewolf', name: '月夜狼人', tier: 'elite', color: '#64748b', accent: '#f97316' },
  { id: 'demon_lord', name: '紅角魔王', tier: 'boss', color: '#dc2626', accent: '#fde047' },
  { id: 'bone_dragon', name: '終焉骨龍 Boss', tier: 'boss', color: '#f1f5f9', accent: '#ef4444' },
];

export const MONSTER_MAP = new Map(MONSTERS.map((m) => [m.id, m]));

const NORMAL_POOL = MONSTERS.filter((m) => m.tier === 'normal');
const ELITE_POOL = MONSTERS.filter((m) => m.tier === 'elite');

export function getWaveMonsters(stage, isBossChallenge = false) {
  if (isBossChallenge) {
    const boss = stage % 2 === 0 ? MONSTER_MAP.get('bone_dragon') : MONSTER_MAP.get('demon_lord');
    return [
      { ...NORMAL_POOL[stage % NORMAL_POOL.length], role: 'normal', waveLabel: '前哨小怪 1/3' },
      { ...ELITE_POOL[stage % ELITE_POOL.length], role: 'elite', waveLabel: '守衛菁英 2/3' },
      { ...boss, role: 'boss', waveLabel: 'Boss 決戰 3/3' },
    ];
  }

  const m1 = NORMAL_POOL[(stage * 3) % NORMAL_POOL.length];
  const m2 = NORMAL_POOL[(stage * 3 + 2) % NORMAL_POOL.length];

  if (stage % 10 === 0) {
    return [
      { ...m1, role: 'normal', waveLabel: '小怪 1/3' },
      { ...m2, role: 'normal', waveLabel: '小怪 2/3' },
      { ...MONSTER_MAP.get('bone_dragon'), role: 'boss', waveLabel: '大 Boss 3/3' },
    ];
  }
  if (stage % 5 === 0) {
    return [
      { ...m1, role: 'normal', waveLabel: '小怪 1/3' },
      { ...m2, role: 'normal', waveLabel: '小怪 2/3' },
      { ...MONSTER_MAP.get('demon_lord'), role: 'miniboss', waveLabel: '小 Boss 3/3' },
    ];
  }
  const elite = ELITE_POOL[stage % ELITE_POOL.length];
  return [
    { ...m1, role: 'normal', waveLabel: '小怪 1/3' },
    { ...m2, role: 'normal', waveLabel: '小怪 2/3' },
    { ...elite, role: 'elite', waveLabel: '菁英怪 3/3' },
  ];
}

export function getStageNodeBoss(stage) {
  if (stage % 10 === 0) return MONSTER_MAP.get('bone_dragon');
  if (stage % 5 === 0) return MONSTER_MAP.get('demon_lord');
  return null;
}
