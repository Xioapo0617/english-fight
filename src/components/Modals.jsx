import React, { useEffect, useState } from 'react';
import ChibiHero, { CAPE_COLORS, HAIR_COLORS } from './art/ChibiHero.jsx';
import { ConsumableIcon, EquipIcon } from './art/EquipIcon.jsx';
import {
  CONSUMABLES,
  EQUIPMENT_LIST,
  RARITY_META,
  SHOP_EQUIPMENT,
} from '../data/equipment.js';
import { ALL_VOCAB, VOCAB_BANDS, VOCAB_BY_BAND, VOCAB_MAP } from '../data/vocab.js';
import { computeHeroStats } from '../engine/damage.js';
import {
  BOSS_DAILY_FREE,
  BOSS_GOLD_EXTRA_COST,
  BOSS_GOLD_EXTRA_LIMIT,
  ENHANCE_MAX,
  getEnhanceCost,
  isBossUnlocked,
  SEVEN_DAY_REWARDS,
} from '../engine/economy.js';
import {
  canEquipRarity,
  EQUIP_REQ_LEVEL,
  getHeroTitle,
  isEnhanceHighUnlocked,
  isLegendaryCraftUnlocked,
} from '../engine/level.js';
import { getDailyTasksProgress, getTodayStr } from '../storage/saveMigration.js';
import { speakWord } from '../audio/sfx.js';
import { BGM_TRACKS } from '../audio/bgm.js';
import {
  buildLeaderboardEntry,
  fetchFriendLeaderboard,
  fetchGlobalLeaderboard,
} from '../services/cloudSync.js';

function ModalFrame({ title, onClose, children, testId }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        data-testid={testId}
      >
        <div className="modal-header">
          <span>{title}</span>
          <button type="button" className="modal-close" onClick={onClose} aria-label="關閉">
            ✕
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function CharacterModal({ account, onSave, onClose, isFirstTime }) {
  const [name, setName] = useState(account.name || '見習勇者');
  const [gender, setGender] = useState(account.gender || 'male');
  const [hairColor, setHairColor] = useState(account.hairColor || HAIR_COLORS[0].hex);
  const [capeColor, setCapeColor] = useState(account.capeColor || CAPE_COLORS[0].hex);

  return (
    <ModalFrame
      title={isFirstTime ? '✨ 歡迎來到單字勇者！建立角色' : '🎨 編輯勇者外觀'}
      onClose={isFirstTime ? undefined : onClose}
      testId="character-modal"
    >
      <div style={{ display: 'flex', justifyContent: 'center', background: '#e0f2fe', borderRadius: 14, padding: 10, border: '2px solid #1e1b18' }}>
        <ChibiHero
          gender={gender}
          hairColor={hairColor}
          capeColor={capeColor}
          equipped={account.equipped}
          size={130}
        />
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>勇者名稱</div>
        <input
          type="text"
          maxLength={14}
          value={name}
          onChange={(e) => setName(e.target.value)}
          data-testid="input-hero-name"
          style={{ width: '100%', padding: '8px 10px', borderRadius: 10, border: '2px solid #1e1b18', fontWeight: 800 }}
        />
      </div>

      <div className="tab-bar">
        <button
          type="button"
          className={`tab-btn ${gender === 'male' ? 'active' : ''}`}
          onClick={() => setGender('male')}
          data-testid="btn-gender-male"
        >
          👦 男勇者
        </button>
        <button
          type="button"
          className={`tab-btn ${gender === 'female' ? 'active' : ''}`}
          onClick={() => setGender('female')}
          data-testid="btn-gender-female"
        >
          👧 女勇者
        </button>
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>髮色（臉部自動保護不染色）</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {HAIR_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setHairColor(c.hex)}
              title={c.label}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: c.hex,
                border: hairColor === c.hex ? '3px solid #f97316' : '2px solid #1e1b18',
                cursor: 'pointer',
              }}
            />
          ))}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>披風配色</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {CAPE_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCapeColor(c.hex)}
              title={c.label}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: c.hex,
                border: capeColor === c.hex ? '3px solid #f97316' : '2px solid #1e1b18',
                cursor: 'pointer',
              }}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        className="btn-primary"
        onClick={() => onSave({ name: name.trim() || '見習勇者', gender, hairColor, capeColor })}
        data-testid="btn-save-character"
      >
        {isFirstTime ? '出發冒險！' : '儲存變更'}
      </button>
    </ModalFrame>
  );
}

export function EquipmentModal({
  account,
  initialSlot = 'weapon',
  onEquip,
  onEnhance,
  onCraftLegendary,
  onClose,
}) {
  const [slot, setSlot] = useState(initialSlot);
  const stats = computeHeroStats(account);
  const owned = new Set(account.inventory || []);
  const items = EQUIPMENT_LIST.filter((e) => e.slot === slot);

  return (
    <ModalFrame title="🛡️ 裝備與強化" onClose={onClose} testId="equipment-modal">
      {/* Fixed Full-Body Hero Preview at top */}
      <div
        style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: 'linear-gradient(180deg, #bae6fd, #dcfce7)',
          border: '2px solid #1e1b18',
          borderRadius: 14,
          padding: '8px 12px',
        }}
      >
        <ChibiHero
          gender={account.gender}
          hairColor={account.hairColor}
          capeColor={account.capeColor}
          equipped={account.equipped}
          size={104}
        />
        <div style={{ fontSize: 12, fontWeight: 800, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div>❤️ 最大 HP：{stats.maxHp}</div>
          <div>⚔️ 攻擊力：{stats.atk}</div>
          <div>🛡️ 面板減傷：{Math.round(stats.rawDR * 100)}%（實效 {Math.round(stats.effectiveDR * 100)}%）</div>
          <div>🔮 王核碎片：{account.shards || 0} · 💎 強化石：{account.stones || 0}</div>
        </div>
      </div>

      <div className="tab-bar">
        {[
          { id: 'weapon', label: '⚔️ 武器' },
          { id: 'armor', label: '🛡️ 防具' },
          { id: 'accessory', label: '💎 飾品' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab-btn ${slot === t.id ? 'active' : ''}`}
            onClick={() => setSlot(t.id)}
            data-testid={`equip-tab-${t.id}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {items.map((item) => {
          const isOwned = owned.has(item.id);
          const isEquipped = account.equipped?.[slot] === item.id;
          const enh = account.enhancements?.[item.id] || 0;
          const enhCost = getEnhanceCost(item.id, enh);
          const rarity = RARITY_META[item.rarity];

          return (
            <div key={item.id} className="list-card" style={{ background: rarity.bg }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <EquipIcon itemId={item.id} size={40} silhouette={!isOwned} />
                <div>
                  <div style={{ fontWeight: 900, fontSize: 13 }}>
                    {item.name} {enh > 0 ? `+${enh}` : ''}
                    <span style={{ fontSize: 10, color: rarity.color, marginLeft: 4 }}>[{rarity.label}]</span>
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', fontWeight: 700 }}>
                    {item.atk > 0 ? `攻+${item.atk} ` : ''}
                    {item.hp > 0 ? `血+${item.hp} ` : ''}
                    {item.dr > 0 ? `減傷+${Math.round(item.dr * 100)}% ` : ''}
                    {item.goldBonus > 0 ? `金幣+${Math.round(item.goldBonus * 100)}%` : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {isOwned ? (
                  <>
                    {!isEquipped && !canEquipRarity(account.level || 1, item.rarity) ? (
                      <button type="button" className="small-btn secondary" disabled data-testid={`btn-equip-${item.id}`}>
                        🔒 Lv.{EQUIP_REQ_LEVEL[item.rarity]}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`small-btn ${isEquipped ? 'secondary' : ''}`}
                        disabled={isEquipped}
                        onClick={() => onEquip(slot, item.id)}
                        data-testid={`btn-equip-${item.id}`}
                      >
                        {isEquipped ? '已裝備' : '裝備'}
                      </button>
                    )}
                    {enh < ENHANCE_MAX && enhCost && (
                      !isEnhanceHighUnlocked(account.level || 1, enh + 1) ? (
                        <button type="button" className="small-btn secondary" disabled data-testid={`btn-enhance-${item.id}`}>
                          🔒 Lv.8 (+{enh + 1})
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="small-btn gold"
                          disabled={account.gold < enhCost.gold || (account.stones || 0) < enhCost.stones}
                          onClick={() => onEnhance(item.id)}
                          data-testid={`btn-enhance-${item.id}`}
                        >
                          強化({enhCost.gold}G+{enhCost.stones}石)
                        </button>
                      )
                    )}
                  </>
                ) : item.rarity === 'legendary' ? (
                  !isLegendaryCraftUnlocked(account.level || 1) ? (
                    <button type="button" className="small-btn secondary" disabled data-testid={`btn-craft-${item.id}`}>
                      🔒 Lv.12 解鎖合成
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="small-btn gold"
                      disabled={(account.shards || 0) < 30 || account.gold < 4500}
                      onClick={() => onCraftLegendary(item.id)}
                      data-testid={`btn-craft-${item.id}`}
                    >
                      合成(30碎+4500G)
                    </button>
                  )
                ) : (
                  <span style={{ fontSize: 10, color: '#64748b', fontWeight: 800 }}>
                    未擁有{EQUIP_REQ_LEVEL[item.rarity] > 1 ? ` · Lv.${EQUIP_REQ_LEVEL[item.rarity]}` : ''}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ModalFrame>
  );
}

export function ShopModal({ account, onBuyEquip, onBuyItem, onClose }) {
  const [tab, setTab] = useState('equip');
  const owned = new Set(account.inventory || []);

  return (
    <ModalFrame title={`🛒 冒險商店（🪙 ${account.gold}）`} onClose={onClose} testId="shop-modal">
      <div className="tab-bar">
        <button type="button" className={`tab-btn ${tab === 'equip' ? 'active' : ''}`} onClick={() => setTab('equip')}>
          裝備（27 件）
        </button>
        <button type="button" className={`tab-btn ${tab === 'consumable' ? 'active' : ''}`} onClick={() => setTab('consumable')}>
          戰鬥道具
        </button>
      </div>

      {tab === 'equip' ? (
        SHOP_EQUIPMENT.map((item) => {
          const isOwned = owned.has(item.id);
          const rarity = RARITY_META[item.rarity];
          return (
            <div key={item.id} className="list-card" style={{ background: rarity.bg }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <EquipIcon itemId={item.id} size={38} />
                <div>
                  <div style={{ fontWeight: 900, fontSize: 13 }}>
                    {item.name} <span style={{ fontSize: 10, color: rarity.color }}>[{rarity.label}]</span>
                  </div>
                  <div style={{ fontSize: 11, color: '#475569', fontWeight: 700 }}>
                    {item.atk > 0 ? `攻+${item.atk} ` : ''}
                    {item.hp > 0 ? `血+${item.hp} ` : ''}
                    {item.dr > 0 ? `減傷+${Math.round(item.dr * 100)}% ` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={`small-btn ${isOwned ? 'secondary' : ''}`}
                disabled={isOwned || account.gold < item.price}
                onClick={() => onBuyEquip(item.id)}
                data-testid={`btn-buy-${item.id}`}
              >
                {isOwned ? '已擁有' : `${item.price} G`}
              </button>
            </div>
          );
        })
      ) : (
        CONSUMABLES.map((c) => (
          <div key={c.id} className="list-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ConsumableIcon id={c.id} size={30} />
              <div>
                <div style={{ fontWeight: 900, fontSize: 13 }}>
                  {c.name}（持有 {account.items?.[c.id] || 0}）
                </div>
                <div style={{ fontSize: 11, color: '#475569' }}>{c.desc}</div>
              </div>
            </div>
            <button
              type="button"
              className="small-btn"
              disabled={account.gold < c.price}
              onClick={() => onBuyItem(c.id)}
              data-testid={`btn-buy-item-${c.id}`}
            >
              {c.price} G
            </button>
          </div>
        ))
      )}
    </ModalFrame>
  );
}

export function CodexModal({ account, onClose }) {
  const [tab, setTab] = useState('vocab');
  const [filter, setFilter] = useState('all');

  const learnedMap = account.learned || {};
  const learnedCount = Object.keys(learnedMap).filter((k) => learnedMap[k]?.seen > 0).length;
  const ownedSet = new Set(account.inventory || []);

  const filteredVocab = ALL_VOCAB.filter((w) => {
    const rec = learnedMap[w.id];
    if (filter === 'learned') return rec && rec.seen > 0;
    if (filter === 'unlearned') return !rec || rec.seen === 0;
    if (filter === 'mastered') return rec && rec.correct >= 3;
    return true;
  }).slice(0, 120);

  return (
    <ModalFrame title="📖 冒險圖鑑" onClose={onClose} testId="codex-modal">
      <div className="tab-bar">
        <button type="button" className={`tab-btn ${tab === 'vocab' ? 'active' : ''}`} onClick={() => setTab('vocab')}>
          單字圖鑑 ({learnedCount}/{ALL_VOCAB.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'equip' ? 'active' : ''}`} onClick={() => setTab('equip')}>
          裝備圖鑑 ({ownedSet.size}/{EQUIPMENT_LIST.length})
        </button>
      </div>

      {tab === 'vocab' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {Object.values(VOCAB_BANDS).map((b) => {
              const total = VOCAB_BY_BAND[b.id].length;
              const got = VOCAB_BY_BAND[b.id].filter((w) => learnedMap[w.id]?.seen > 0).length;
              return (
                <div key={b.id} className="list-card" style={{ padding: '5px 8px', fontSize: 11, fontWeight: 800 }}>
                  <span>{b.label}</span>
                  <span>{got}/{total}</span>
                </div>
              );
            })}
          </div>
          <div className="tab-bar">
            {[
              { id: 'all', label: '全部' },
              { id: 'learned', label: '已學' },
              { id: 'mastered', label: '精熟' },
              { id: 'unlearned', label: '未學' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                className={`tab-btn ${filter === f.id ? 'active' : ''}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          {filteredVocab.map((w) => {
            const rec = learnedMap[w.id];
            const isSeen = rec && rec.seen > 0;
            return (
              <div
                key={w.id}
                className="list-card"
                style={{ opacity: isSeen ? 1 : 0.5, background: isSeen ? '#fff' : '#f1f5f9' }}
              >
                <div>
                  <div style={{ fontWeight: 900, fontSize: 13 }}>{isSeen ? w.word : '???（未解鎖）'}</div>
                  <div style={{ fontSize: 11, color: '#475569' }}>{isSeen ? w.zh : VOCAB_BANDS[w.band].label}</div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 800 }}>
                  {isSeen ? `對 ${rec.correct}/${rec.seen}` : '未學'}
                </span>
              </div>
            );
          })}
        </>
      ) : (
        EQUIPMENT_LIST.map((item) => {
          const isOwned = ownedSet.has(item.id);
          return (
            <div key={item.id} className="list-card" style={{ opacity: isOwned ? 1 : 0.65 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <EquipIcon itemId={item.id} size={38} silhouette={!isOwned} />
                <div>
                  <div style={{ fontWeight: 900, fontSize: 13 }}>{isOwned ? item.name : '？？？'}</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>{item.obtainDesc}</div>
                </div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 900 }}>{isOwned ? '✓ 已收錄' : '未獲得'}</span>
            </div>
          );
        })
      )}
    </ModalFrame>
  );
}

export function WrongPoolModal({ account, onClose }) {
  const entries = Object.entries(account.wrongPool || {});
  return (
    <ModalFrame title={`📝 錯題池（${entries.length} 字）`} onClose={onClose} testId="wrong-pool-modal">
      <div style={{ fontSize: 12, color: '#475569', fontWeight: 700 }}>
        錯題會自動混入關卡複習，累計答對 3 次自動放行！
      </div>
      {entries.length === 0 ? (
        <div className="list-card">目前沒有錯題，繼續保持！</div>
      ) : (
        entries.map(([id, info]) => {
          const w = VOCAB_MAP.get(id);
          if (!w) return null;
          return (
            <div key={id} className="list-card">
              <div>
                <div style={{ fontWeight: 900 }}>{w.word}</div>
                <div style={{ fontSize: 12, color: '#475569' }}>{w.zh}</div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#ea580c' }}>
                放行進度 {info.streak || 0}/3
              </span>
            </div>
          );
        })
      )}
    </ModalFrame>
  );
}

export function BossModal({ account, onStartBoss, onAddAttemptTicket, onAddAttemptGold, onClose }) {
  const unlocked = isBossUnlocked(account);
  const clearedStages = Math.max(0, (account.maxStage || 1) - 1);
  const freeLeft = Math.max(0, BOSS_DAILY_FREE - (account.daily?.bossFreeUsed || 0));
  const goldExtraUsed = account.daily?.bossGoldExtraUsed || 0;

  return (
    <ModalFrame title="🐉 Boss 討伐挑戰" onClose={onClose} testId="boss-modal">
      {!unlocked && (
        <div
          className="list-card"
          style={{ background: '#fef2f2', borderColor: '#dc2626', color: '#991b1b', fontWeight: 900 }}
          data-testid="boss-lock-banner"
        >
          <span>🔒 通關第 5 關或達 Lv.5 解鎖（目前：已過 {clearedStages}/5 關 · Lv.{account.level || 1}）</span>
        </div>
      )}
      <div className="list-card">
        <span>今日免費挑戰剩餘</span>
        <b>{freeLeft} / {BOSS_DAILY_FREE}</b>
      </div>
      <div className="list-card">
        <span>持有挑戰券（每日任務 30 題送）</span>
        <b>{account.tickets || 0} 張</b>
      </div>
      <div className="list-card">
        <span>必掉獎勵</span>
        <b>王核碎片 + 強化石 · 10%+ 掉裝</b>
      </div>

      <button
        type="button"
        className="btn-primary"
        disabled={!unlocked || freeLeft <= 0}
        onClick={onStartBoss}
        data-testid="btn-boss-fight-free"
      >
        {!unlocked
          ? '🔒 通關第 5 關後解鎖'
          : freeLeft > 0
          ? `立即挑戰 Boss（免費 ${freeLeft} 次）`
          : '今日免費次數已用完'}
      </button>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button
          type="button"
          className="small-btn gold"
          disabled={!unlocked || (account.tickets || 0) <= 0}
          onClick={onAddAttemptTicket}
          data-testid="btn-boss-use-ticket"
        >
          🎫 挑戰券加次 ({account.tickets || 0})
        </button>
        <button
          type="button"
          className="small-btn"
          disabled={!unlocked || goldExtraUsed >= BOSS_GOLD_EXTRA_LIMIT || account.gold < BOSS_GOLD_EXTRA_COST}
          onClick={onAddAttemptGold}
          data-testid="btn-boss-buy-attempt"
        >
          🪙 {BOSS_GOLD_EXTRA_COST}G 加次 ({goldExtraUsed}/{BOSS_GOLD_EXTRA_LIMIT})
        </button>
      </div>
    </ModalFrame>
  );
}

export function DailyTasksModal({ account, onClaimTask, onClose }) {
  const tasks = getDailyTasksProgress(account.daily);
  return (
    <ModalFrame title="📅 每日任務（隔日重置）" onClose={onClose} testId="daily-modal">
      {tasks.map((t) => (
        <div key={t.id} className="list-card">
          <div>
            <div style={{ fontWeight: 900, fontSize: 13 }}>{t.title}</div>
            <div style={{ fontSize: 11, color: '#475569' }}>
              進度 {t.current}/{t.target} · 獎勵 {t.reward.gold}G + 20 EXP
              {t.reward.stones ? ` + ${t.reward.stones}石` : ''}
              {t.reward.shards ? ` + ${t.reward.shards}碎` : ''}
              {t.reward.tickets ? ` + ${t.reward.tickets}券` : ''}
            </div>
          </div>
          <button
            type="button"
            className={`small-btn ${t.claimed ? 'secondary' : 'gold'}`}
            disabled={!t.completed || t.claimed}
            onClick={() => onClaimTask(t.id)}
            data-testid={`btn-claim-task-${t.id}`}
          >
            {t.claimed ? '已領取' : t.completed ? '領獎' : '未完成'}
          </button>
        </div>
      ))}
    </ModalFrame>
  );
}

export function LoginShareModal({
  store,
  account,
  cloudUser,
  syncStatus,
  syncError,
  isOnline,
  firebaseReady,
  onGoogleLogin,
  onGoogleLogout,
  onSyncNow,
  onClaimDailyLogin,
  onRedeemCode,
  onSwitchAccount,
  onCreateAccount,
  onEditCharacter,
  onClose,
}) {
  const [codeInput, setCodeInput] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [msg, setMsg] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const today = getTodayStr();
  const canClaimToday = account.login?.lastClaimDate !== today;
  const streak = account.login?.streak || 0;

  const syncLabelMap = {
    local: '本機遊玩中（未登入）',
    offline: '離線模式（待連線自動同步）',
    syncing: '雲端同步中...',
    synced: '已與雲端同步',
    conflict: '發現存檔衝突，請選擇保留版本',
    error: syncError ? `雲端同步失敗（${syncError}）` : '雲端同步失敗（稍後自動重試）',
  };

  return (
    <ModalFrame title="🎁 登入獎勵、分享與雲端帳號" onClose={onClose} testId="login-share-modal">
      {/* Cloud Account */}
      <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch', background: '#eff6ff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 900, fontSize: 13 }}>☁️ 跨裝置雲端存檔</span>
          <span style={{ fontSize: 11, fontWeight: 800, color: isOnline ? '#15803d' : '#b45309' }}>
            {isOnline ? '線上' : '離線'} · {syncLabelMap[syncStatus] || syncStatus}
          </span>
        </div>
        {cloudUser ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 800 }}>
              已登入：{cloudUser.displayName || cloudUser.email || cloudUser.uid.slice(0, 8)}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="small-btn"
                disabled={!isOnline || syncStatus === 'syncing'}
                onClick={() => onSyncNow?.()}
                data-testid="btn-sync-now"
              >
                立即同步
              </button>
              <button
                type="button"
                className="small-btn secondary"
                onClick={() => onGoogleLogout?.()}
                data-testid="btn-google-logout"
              >
                登出
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11, color: '#475569', fontWeight: 700 }}>
              未登入也可繼續本機遊玩；登入 Google 後可跨裝置同步、使用真實分享代碼與好友排行榜。
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={!firebaseReady || !isOnline || busy}
              onClick={async () => {
                setBusy(true);
                setAuthMsg('');
                const res = await onGoogleLogin?.();
                setBusy(false);
                if (res && !res.ok && res.error) setAuthMsg(res.error);
              }}
              data-testid="btn-google-login"
            >
              {firebaseReady ? (busy ? '登入中...' : '🔵 Google 帳號登入並同步') : '尚未設定 Firebase 環境變數'}
            </button>
            {authMsg && <div style={{ fontSize: 11, fontWeight: 800, color: '#dc2626' }}>{authMsg}</div>}
          </div>
        )}
      </div>

      {/* 7-day login */}
      <div style={{ fontWeight: 900, fontSize: 13 }}>
        七日連續登入（目前連簽 {streak} 天 · 掉率 +{Math.min(10, Math.max(0, streak - 1))}%）
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
        {SEVEN_DAY_REWARDS.map((r) => {
          const claimed = (account.login?.claimedDays || []).includes(r.day);
          return (
            <div
              key={r.day}
              style={{
                border: '2px solid #1e1b18',
                borderRadius: 8,
                padding: 4,
                textAlign: 'center',
                fontSize: 10,
                fontWeight: 800,
                background: claimed ? '#bbf7d0' : '#fff',
              }}
            >
              <div>第{r.day}天</div>
              <div>{r.gold}G</div>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="btn-primary"
        disabled={!canClaimToday}
        onClick={onClaimDailyLogin}
        data-testid="btn-claim-login"
      >
        {canClaimToday ? '領取今日登入獎勵' : '今日已領取'}
      </button>

      {/* Share Code */}
      <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 900, fontSize: 13 }}>我的分享代碼：{account.shareCode}</span>
          <button
            type="button"
            className="small-btn secondary"
            onClick={() => {
              navigator.clipboard?.writeText(account.shareCode).catch(() => {});
              setMsg('已複製分享代碼！');
            }}
          >
            複製
          </button>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            placeholder="輸入朋友代碼領 30 金幣"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            data-testid="input-friend-code"
            style={{ flex: 1, padding: '6px 8px', borderRadius: 8, border: '2px solid #1e1b18', fontSize: 12 }}
          />
          <button
            type="button"
            className="small-btn gold"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const res = await onRedeemCode(codeInput);
              setBusy(false);
              setMsg(res.ok ? res.message : res.error);
            }}
            data-testid="btn-redeem-code"
          >
            領取 30G
          </button>
        </div>
        {msg && <div style={{ fontSize: 11, fontWeight: 800, color: '#ea580c' }} data-testid="share-msg">{msg}</div>}
      </div>

      {/* Multi-account & edit */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 900, fontSize: 13 }}>本機帳號切換</span>
        <button type="button" className="small-btn" onClick={onEditCharacter}>
          編輯外觀
        </button>
      </div>
      {store.accounts.map((a) => (
        <div key={a.id} className="list-card">
          <span style={{ fontWeight: 800, fontSize: 12 }}>
            {a.name}（第 {a.stage} 關 · 🪙{a.gold}）
          </span>
          <button
            type="button"
            className={`small-btn ${a.id === account.id ? 'secondary' : ''}`}
            disabled={a.id === account.id}
            onClick={() => onSwitchAccount(a.id)}
          >
            {a.id === account.id ? '使用中' : '切換'}
          </button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          type="text"
          placeholder="新帳號暱稱"
          value={newAccName}
          onChange={(e) => setNewAccName(e.target.value)}
          data-testid="input-new-account"
          style={{ flex: 1, padding: '6px 8px', borderRadius: 8, border: '2px solid #1e1b18', fontSize: 12 }}
        />
        <button
          type="button"
          className="small-btn"
          onClick={() => {
            if (!newAccName.trim()) return;
            onCreateAccount(newAccName.trim());
            setNewAccName('');
          }}
          data-testid="btn-create-account"
        >
          新增帳號
        </button>
      </div>
    </ModalFrame>
  );
}

export function LeaderboardModal({
  store,
  account,
  cloudUser,
  isOnline,
  firebaseReady,
  onAddFriendByCode,
  onClose,
}) {
  const [tab, setTab] = useState('friends'); // 'friends' | 'global'
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friendMsg, setFriendMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [friendRows, setFriendRows] = useState([]);
  const [globalRows, setGlobalRows] = useState([]);

  const loadFriends = async () => {
    setLoading(true);
    try {
      if (firebaseReady && isOnline) {
        const list = await fetchFriendLeaderboard(
          cloudUser?.uid || null,
          account,
          account.friends || []
        );
        setFriendRows(list);
      } else {
        const localRows = store.accounts.map((a) => ({
          ...buildLeaderboardEntry(a.uid || a.id, a),
          isSelf: a.id === account.id,
        }));
        setFriendRows(
          localRows.sort(
            (a, b) =>
              (b.maxStage || 1) - (a.maxStage || 1) ||
              (b.level || 1) - (a.level || 1) ||
              (b.learnedCount || 0) - (a.learnedCount || 0)
          )
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const loadGlobal = async () => {
    setLoading(true);
    try {
      if (firebaseReady && isOnline) {
        const list = await fetchGlobalLeaderboard(50);
        setGlobalRows(list);
      } else {
        setGlobalRows([]);
      }
    } catch {
      setGlobalRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'friends') {
      loadFriends();
    } else {
      loadGlobal();
    }
  }, [tab, account.friends?.length, cloudUser?.uid, isOnline]);

  const rows = tab === 'friends' ? friendRows : globalRows;

  return (
    <ModalFrame title="🏆 勇者排行榜" onClose={onClose} testId="leaderboard-modal">
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          className={`small-btn ${tab === 'friends' ? '' : 'secondary'}`}
          style={{ flex: 1 }}
          onClick={() => setTab('friends')}
          data-testid="tab-friends-lb"
        >
          👥 朋友排行
        </button>
        <button
          type="button"
          className={`small-btn ${tab === 'global' ? '' : 'secondary'}`}
          style={{ flex: 1 }}
          onClick={() => setTab('global')}
          data-testid="tab-global-lb"
        >
          🌍 全服前 50
        </button>
      </div>

      {tab === 'friends' && (
        <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type="text"
              placeholder="輸入朋友代碼加好友"
              value={friendCodeInput}
              onChange={(e) => setFriendCodeInput(e.target.value)}
              data-testid="input-add-friend-code"
              style={{ flex: 1, padding: '6px 8px', borderRadius: 8, border: '2px solid #1e1b18', fontSize: 12 }}
            />
            <button
              type="button"
              className="small-btn"
              onClick={async () => {
                const res = await onAddFriendByCode?.(friendCodeInput);
                if (res) {
                  setFriendMsg(res.ok ? res.message : res.error);
                  if (res.ok) setFriendCodeInput('');
                }
              }}
              data-testid="btn-add-friend"
            >
              加好友
            </button>
          </div>
          {friendMsg && (
            <div style={{ fontSize: 11, fontWeight: 800, color: '#ea580c' }} data-testid="friend-lb-msg">
              {friendMsg}
            </div>
          )}
        </div>
      )}

      {loading && <div style={{ fontSize: 12, textAlign: 'center', fontWeight: 800 }}>載入排行榜中...</div>}

      {!loading && tab === 'global' && (!firebaseReady || !isOnline) && (
        <div className="list-card" style={{ justifyContent: 'center', fontSize: 12, fontWeight: 800, color: '#64748b' }}>
          {isOnline ? '尚未設定 Firebase 雲端連線，無法載入全服排行。' : '目前為離線狀態，連線後即可查看全服前 50 名。'}
        </div>
      )}

      {!loading && tab === 'global' && firebaseReady && isOnline && rows.length === 0 && (
        <div className="list-card" style={{ justifyContent: 'center', fontSize: 12, fontWeight: 800, color: '#64748b' }}>
          目前尚無全服排行榜資料，登入後即可搶先上榜！
        </div>
      )}

      {!loading &&
        rows.map((a, i) => (
          <div
            key={a.uid || a.id || i}
            className="list-card"
            style={a.isSelf || (cloudUser && a.uid === cloudUser.uid) ? { background: '#fef3c7' } : undefined}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontWeight: 900, fontSize: 13 }}>
                #{i + 1} {a.name}{' '}
                <span style={{ fontSize: 11, color: '#ea580c' }}>[{a.title || getHeroTitle(a.level || 1)}]</span>
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#475569' }}>
                已學單字：{a.learnedCount ?? Object.keys(a.learned || {}).length} 字
              </span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap' }}>
              Lv.{a.level || 1} · 第 {a.maxStage || 1} 關
            </span>
          </div>
        ))}
    </ModalFrame>
  );
}

export function CloudConflictModal({ localAccount, cloudAccount, onChooseCloud, onChooseLocal }) {
  const localLearned = Object.keys(localAccount?.learned || {}).length;
  const cloudLearned = Object.keys(cloudAccount?.learned || {}).length;

  return (
    <ModalFrame title="⚠️ 偵測到雲端與本機存檔不同" onClose={onChooseCloud} testId="cloud-conflict-modal">
      <div style={{ fontSize: 12, fontWeight: 800, color: '#475569' }}>
        為避免覆蓋您的進度，請選擇要保留哪一份存檔：
      </div>
      <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch', background: '#eff6ff' }}>
        <div style={{ fontWeight: 900, fontSize: 13 }}>☁️ 雲端存檔</div>
        <div style={{ fontSize: 12, fontWeight: 700 }}>
          {cloudAccount?.name} · Lv.{cloudAccount?.level || 1} · 最高第 {cloudAccount?.maxStage || 1} 關 · 🪙{cloudAccount?.gold ?? 0} · 已學 {cloudLearned} 字
        </div>
        <button type="button" className="btn-primary" onClick={onChooseCloud} data-testid="btn-keep-cloud">
          保留雲端存檔
        </button>
      </div>
      <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch', background: '#fef3c7' }}>
        <div style={{ fontWeight: 900, fontSize: 13 }}>📱 本機存檔</div>
        <div style={{ fontSize: 12, fontWeight: 700 }}>
          {localAccount?.name} · Lv.{localAccount?.level || 1} · 最高第 {localAccount?.maxStage || 1} 關 · 🪙{localAccount?.gold ?? 0} · 已學 {localLearned} 字
        </div>
        <button type="button" className="btn-primary" style={{ background: '#ea580c' }} onClick={onChooseLocal} data-testid="btn-keep-local">
          保留本機存檔（覆蓋雲端）
        </button>
      </div>
    </ModalFrame>
  );
}

export function SettingsModal({ settings, onChangeSettings, onClose }) {
  const [showGuide, setShowGuide] = useState(false);
  return (
    <ModalFrame title="⚙️ 遊戲設定" onClose={onClose} testId="settings-modal">
      <label className="list-card">
        <span style={{ fontWeight: 800 }}>🎵 背景音樂</span>
        <input
          type="checkbox"
          checked={settings.bgmEnabled ?? true}
          onChange={(e) => onChangeSettings({ bgmEnabled: e.target.checked })}
          data-testid="toggle-bgm"
        />
      </label>
      <div className="list-card">
        <span style={{ fontWeight: 800 }}>🎼 音樂音量</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={settings.bgmVolume ?? 0.45}
          onChange={(e) => onChangeSettings({ bgmVolume: parseFloat(e.target.value) })}
          data-testid="slider-bgm-volume"
        />
        <span style={{ fontSize: 11, fontWeight: 800, minWidth: 34, textAlign: 'right' }}>
          {Math.round((settings.bgmVolume ?? 0.45) * 100)}%
        </span>
      </div>
      <label className="list-card">
        <span style={{ fontWeight: 800 }}>🔊 遊戲音效</span>
        <input
          type="checkbox"
          checked={settings.sfxEnabled}
          onChange={(e) => onChangeSettings({ sfxEnabled: e.target.checked })}
          data-testid="toggle-sfx"
        />
      </label>
      <label className="list-card">
        <span style={{ fontWeight: 800 }}>🗣️ 聽力題語音合成</span>
        <input
          type="checkbox"
          checked={settings.ttsEnabled}
          onChange={(e) => onChangeSettings({ ttsEnabled: e.target.checked })}
          data-testid="toggle-tts"
        />
      </label>
      <div className="list-card">
        <span style={{ fontWeight: 800 }}>🎚️ 語音音量</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.1"
          value={settings.ttsVolume}
          onChange={(e) => onChangeSettings({ ttsVolume: parseFloat(e.target.value) })}
        />
        <button
          type="button"
          className="small-btn"
          onClick={() => speakWord('adventure', { enabled: true, volume: settings.ttsVolume })}
        >
          試聽
        </button>
      </div>
      <label className="list-card">
        <span style={{ fontWeight: 800 }}>📳 手機震動</span>
        <input
          type="checkbox"
          checked={settings.vibrationEnabled}
          onChange={(e) => onChangeSettings({ vibrationEnabled: e.target.checked })}
          data-testid="toggle-vibration"
        />
      </label>
      <button type="button" className="small-btn secondary" onClick={() => setShowGuide((g) => !g)} data-testid="btn-toggle-guide">
        {showGuide ? '收起玩法說明與音樂授權' : '📖 查看玩法說明與音樂授權'}
      </button>
      {showGuide && (
        <div style={{ fontSize: 12, lineHeight: 1.5, background: '#f8fafc', padding: 10, borderRadius: 10, border: '1.5px solid #cbd5e1' }} data-testid="guide-content">
          <b>玩法說明：</b><br />
          1. 每關三波怪物，五種英文題型輪替挑戰。<br />
          2. 連連看需 5 組全部連完才結算，連錯扣 3 秒並挨打。<br />
          3. 聽力題可點「跳過換題」，不扣分且保留連擊。<br />
          4. 錯題答對 3 次放行；Boss 掉落王核碎片可合成傳說裝備。<br />
          <hr style={{ margin: '8px 0', borderColor: '#cbd5e1' }} />
          <b>背景音樂授權標示（OpenGameArt CC0）：</b><br />
          {Object.values(BGM_TRACKS).map((t) => (
            <div key={t.id} style={{ fontSize: 11, marginTop: 2 }}>
              • {t.title} — {t.author}（{t.license}）
            </div>
          ))}
        </div>
      )}
    </ModalFrame>
  );
}

export function LevelUpModal({ data, onClose }) {
  if (!data) return null;
  const totalGold = data.rewards.reduce((s, r) => s + r.gold, 0);
  const totalStones = data.rewards.reduce((s, r) => s + r.stones, 0);
  const totalTickets = data.rewards.reduce((s, r) => s + r.tickets, 0);
  const newTitles = data.rewards.map((r) => r.newTitle).filter(Boolean);

  return (
    <ModalFrame title="🎉 等級提升！" onClose={onClose} testId="level-up-modal">
      <div style={{ textAlign: 'center', fontWeight: 900, fontSize: 18, color: '#ea580c' }}>
        升級至 Lv.{data.newLevel}（{getHeroTitle(data.newLevel)}）
      </div>
      <div className="list-card">
        <span>❤️ 生命狀態</span>
        <b>HP 全滿回復！</b>
      </div>
      <div className="list-card">
        <span>🪙 升級金幣</span>
        <b>+{totalGold}</b>
      </div>
      <div className="list-card">
        <span>💎 強化石</span>
        <b>+{totalStones}</b>
      </div>
      {totalTickets > 0 && (
        <div className="list-card" style={{ background: '#fffbeb' }}>
          <span>🎫 里程碑挑戰券</span>
          <b>+{totalTickets}</b>
        </div>
      )}
      {newTitles.length > 0 && (
        <div className="list-card" style={{ background: '#eff6ff' }}>
          <span>🏅 獲得新稱號</span>
          <b>{newTitles.join('、')}</b>
        </div>
      )}
      <button type="button" className="btn-primary" onClick={onClose} data-testid="btn-levelup-ok">
        太棒了！
      </button>
    </ModalFrame>
  );
}

export function LegacyCompModal({ comp, onClose }) {
  if (!comp) return null;
  return (
    <ModalFrame title="🎁 舊玩家等級里程碑補發" onClose={onClose} testId="legacy-comp-modal">
      <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.5 }}>
        歡迎回來！系統已為您補發已達成的 5 級里程碑（Lv.{comp.milestones.join('、')}）一次性獎勵，目前稱號為「{comp.title}」：
      </div>
      <div className="list-card">
        <span>🪙 補發金幣</span>
        <b>+{comp.gold}</b>
      </div>
      <div className="list-card">
        <span>💎 強化石</span>
        <b>+{comp.stones}</b>
      </div>
      <div className="list-card">
        <span>🎫 Boss 挑戰券</span>
        <b>+{comp.tickets}</b>
      </div>
      <button type="button" className="btn-primary" onClick={onClose} data-testid="btn-legacy-comp-ok">
        收下獎勵
      </button>
    </ModalFrame>
  );
}
