export const RARITY_META = {
  common: { id: 'common', label: '普通', color: '#64748b', bg: '#f1f5f9', border: '#94a3b8' },
  rare: { id: 'rare', label: '稀有', color: '#2563eb', bg: '#eff6ff', border: '#60a5fa' },
  epic: { id: 'epic', label: '史詩', color: '#7c3aed', bg: '#f5f3ff', border: '#a78bfa' },
  legendary: { id: 'legendary', label: '傳說', color: '#d97706', bg: '#fffbeb', border: '#fbbf24' },
};

export const SLOT_META = {
  weapon: { id: 'weapon', label: '武器' },
  armor: { id: 'armor', label: '防具' },
  accessory: { id: 'accessory', label: '飾品' },
};

export const EQUIPMENT_LIST = [
  // === WEAPONS (10) ===
  {
    id: 'w_wood_sword', slot: 'weapon', rarity: 'common', name: '見習木劍',
    price: 120, atk: 8, hp: 0, dr: 0, goldBonus: 0,
    color: '#a16207', accent: '#fde047', shape: 'sword',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'w_iron_blade', slot: 'weapon', rarity: 'common', name: '精鐵短劍',
    price: 350, atk: 15, hp: 0, dr: 0, goldBonus: 0,
    color: '#94a3b8', accent: '#e2e8f0', shape: 'sword',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'w_hunter_bow', slot: 'weapon', rarity: 'common', name: '獵手長弓',
    price: 680, atk: 22, hp: 0, dr: 0, goldBonus: 0.02,
    color: '#78350f', accent: '#84cc16', shape: 'bow',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'w_steel_katana', slot: 'weapon', rarity: 'rare', name: '蒼藍武士刀',
    price: 1200, atk: 32, hp: 0, dr: 0, goldBonus: 0.03,
    color: '#2563eb', accent: '#93c5fd', shape: 'katana',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'w_emerald_staff', slot: 'weapon', rarity: 'rare', name: '翡翠魔杖',
    price: 1850, atk: 42, hp: 10, dr: 0, goldBonus: 0.04,
    color: '#059669', accent: '#6ee7b7', shape: 'staff',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'w_frost_lance', slot: 'weapon', rarity: 'rare', name: '寒冰騎士槍',
    price: 2600, atk: 54, hp: 15, dr: 0, goldBonus: 0.05,
    color: '#0284c7', accent: '#bae6fd', shape: 'lance',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'w_crimson_axe', slot: 'weapon', rarity: 'epic', name: '緋紅戰斧',
    price: 3500, atk: 68, hp: 20, dr: 0, goldBonus: 0.06,
    color: '#dc2626', accent: '#fca5a5', shape: 'axe',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'w_thunder_blade', slot: 'weapon', rarity: 'epic', name: '雷鳴巨劍',
    price: 4300, atk: 84, hp: 25, dr: 0, goldBonus: 0.08,
    color: '#eab308', accent: '#fef08a', shape: 'greatsword',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'w_starlight_wand', slot: 'weapon', rarity: 'epic', name: '星輝聖杖',
    price: 5200, atk: 98, hp: 35, dr: 0, goldBonus: 0.1,
    color: '#7c3aed', accent: '#ddd6fe', shape: 'staff',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'w_excalibur', slot: 'weapon', rarity: 'legendary', name: '王者誓約聖劍',
    price: null, craftCost: { shards: 30, gold: 4500 },
    atk: 135, hp: 50, dr: 0.05, goldBonus: 0.15,
    color: '#f59e0b', accent: '#fef3c7', shape: 'greatsword',
    obtainDesc: '傳說合成：王核碎片×30 + 4,500 金幣',
  },

  // === ARMORS (10) ===
  {
    id: 'a_cloth_tunic', slot: 'armor', rarity: 'common', name: '棉布旅衣',
    price: 100, atk: 0, hp: 10, dr: 0.08, goldBonus: 0,
    color: '#78716c', accent: '#d6d3d1', style: 'tunic',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'a_leather_vest', slot: 'armor', rarity: 'common', name: '輕革護胸',
    price: 300, atk: 0, hp: 20, dr: 0.14, goldBonus: 0,
    color: '#92400e', accent: '#fcd34d', style: 'leather',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'a_bronze_mail', slot: 'armor', rarity: 'common', name: '青銅鎖甲',
    price: 630, atk: 0, hp: 30, dr: 0.20, goldBonus: 0,
    color: '#b45309', accent: '#fde68a', style: 'mail',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'a_iron_plate', slot: 'armor', rarity: 'rare', name: '精鋼胸甲',
    price: 1150, atk: 2, hp: 45, dr: 0.28, goldBonus: 0,
    color: '#475569', accent: '#cbd5e1', style: 'plate',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'a_ranger_cloak', slot: 'armor', rarity: 'rare', name: '翠綠遊俠裝',
    price: 1700, atk: 5, hp: 55, dr: 0.34, goldBonus: 0.03,
    color: '#15803d', accent: '#86efac', style: 'cloak',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'a_knight_armor', slot: 'armor', rarity: 'rare', name: '銀翼騎士鎧',
    price: 2400, atk: 6, hp: 70, dr: 0.40, goldBonus: 0.04,
    color: '#3b82f6', accent: '#bfdbfe', style: 'plate',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'a_dragon_scale', slot: 'armor', rarity: 'epic', name: '龍鱗鎧',
    price: 3300, atk: 10, hp: 90, dr: 0.46, goldBonus: 0.05,
    color: '#b91c1c', accent: '#fca5a5', style: 'scale',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'a_shadow_robe', slot: 'armor', rarity: 'epic', name: '幻影魔導袍',
    price: 4000, atk: 14, hp: 110, dr: 0.52, goldBonus: 0.06,
    color: '#6d28d9', accent: '#c4b5fd', style: 'robe',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'a_holy_aegis', slot: 'armor', rarity: 'epic', name: '聖光守護鎧',
    price: 4600, atk: 16, hp: 135, dr: 0.58, goldBonus: 0.08,
    color: '#0ea5e9', accent: '#e0f2fe', style: 'plate',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'a_celestial_plate', slot: 'armor', rarity: 'legendary', name: '天界神輝聖鎧',
    price: null, craftCost: { shards: 30, gold: 4500 },
    atk: 25, hp: 180, dr: 0.70, goldBonus: 0.12,
    color: '#f59e0b', accent: '#fef08a', style: 'plate',
    obtainDesc: '傳說合成：王核碎片×30 + 4,500 金幣',
  },

  // === ACCESSORIES (10) ===
  {
    id: 'x_lucky_clover', slot: 'accessory', rarity: 'common', name: '四葉草徽章',
    price: 80, atk: 2, hp: 5, dr: 0, goldBonus: 0.04,
    color: '#22c55e', accent: '#bbf7d0', motif: 'clover',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'x_copper_ring', slot: 'accessory', rarity: 'common', name: '勇氣銅戒',
    price: 220, atk: 5, hp: 10, dr: 0.02, goldBonus: 0.04,
    color: '#d97706', accent: '#fde68a', motif: 'ring',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'x_feather_charm', slot: 'accessory', rarity: 'common', name: '疾風羽毛飾',
    price: 450, atk: 8, hp: 15, dr: 0.03, goldBonus: 0.05,
    color: '#06b6d4', accent: '#cffafe', motif: 'feather',
    obtainDesc: '商店購買／關卡掉落',
  },
  {
    id: 'x_sapphire_orb', slot: 'accessory', rarity: 'rare', name: '蒼藍寶珠',
    price: 800, atk: 12, hp: 25, dr: 0.04, goldBonus: 0.07,
    color: '#2563eb', accent: '#93c5fd', motif: 'orb',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'x_guardian_bell', slot: 'accessory', rarity: 'rare', name: '守護銀鈴',
    price: 1250, atk: 15, hp: 35, dr: 0.06, goldBonus: 0.08,
    color: '#64748b', accent: '#f1f5f9', motif: 'bell',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'x_ruby_pendant', slot: 'accessory', rarity: 'rare', name: '紅寶石墜飾',
    price: 1750, atk: 20, hp: 40, dr: 0.06, goldBonus: 0.10,
    color: '#ef4444', accent: '#fecaca', motif: 'gem',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'x_moon_crest', slot: 'accessory', rarity: 'epic', name: '新月紋章',
    price: 2350, atk: 26, hp: 55, dr: 0.08, goldBonus: 0.12,
    color: '#8b5cf6', accent: '#ede9fe', motif: 'moon',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'x_phoenix_wing', slot: 'accessory', rarity: 'epic', name: '不死鳥之翼',
    price: 2900, atk: 32, hp: 70, dr: 0.10, goldBonus: 0.14,
    color: '#f97316', accent: '#ffedd5', motif: 'wing',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'x_chrono_compass', slot: 'accessory', rarity: 'epic', name: '時光羅盤',
    price: 3300, atk: 38, hp: 85, dr: 0.12, goldBonus: 0.16,
    color: '#0d9488', accent: '#99f6e4', motif: 'compass',
    obtainDesc: '商店購買／Boss 掉落',
  },
  {
    id: 'x_crown_wisdom', slot: 'accessory', rarity: 'legendary', name: '智慧星辰皇冠',
    price: null, craftCost: { shards: 30, gold: 4500 },
    atk: 55, hp: 120, dr: 0.15, goldBonus: 0.25,
    color: '#eab308', accent: '#fef9c3', motif: 'crown',
    obtainDesc: '傳說合成：王核碎片×30 + 4,500 金幣',
  },
];

export const EQUIPMENT_MAP = new Map(EQUIPMENT_LIST.map((e) => [e.id, e]));

export const SHOP_EQUIPMENT = EQUIPMENT_LIST.filter((e) => e.price !== null);
export const LEGENDARY_EQUIPMENT = EQUIPMENT_LIST.filter((e) => e.rarity === 'legendary');

export const CONSUMABLES = [
  { id: 'hint', name: '提示刪除', desc: '刪除兩個錯誤選項', price: 60, color: '#3b82f6' },
  { id: 'potion', name: '治療藥水', desc: '回復最大 HP 50%', price: 80, color: '#ef4444' },
  { id: 'freeze', name: '時間凍結', desc: '本題暫停計時 12 秒', price: 70, color: '#06b6d4' },
  { id: 'double_gold', name: '雙倍金幣', desc: '本場戰鬥金幣獎勵 ×2', price: 110, color: '#eab308' },
  { id: 'feather', name: '免死羽毛', desc: '抵銷一次致命傷害', price: 150, color: '#f97316' },
];
