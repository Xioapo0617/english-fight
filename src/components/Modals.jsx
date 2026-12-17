import React, { useEffect, useState } from 'react';
import ChibiHero, { CAPE_COLORS, HAIR_COLORS } from './art/ChibiHero.jsx';
import { ConsumableIcon, EquipIcon } from './art/EquipIcon.jsx';
import {
  CONSUMABLES,
  EQUIPMENT_LIST,
  RARITY_META,
  SHOP_EQUIPMENT,
} from '../data/equipment.js';
import { ALL_VOCAB, VOCAB_BANDS, VOCAB_BY_BAND, VOCAB_MAP, VOCAB_TOPICS } from '../data/vocab.js';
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
import { pickRandomHeroName } from '../data/heroNames.js';
import {
  buildLeaderboardEntry,
  fetchFriendLeaderboard,
  fetchGlobalLeaderboard,
} from '../services/cloudSync.js';
import {
  ASSESSMENT_START_BAND_INDEX,
  ASSESSMENT_TOTAL_QUESTIONS,
  BAND_LABELS,
  evaluateAssessment,
  generateAssessmentBank,
  pickNextAssessmentQuestion,
} from '../engine/assessment.js';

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

export function CharacterModal({
  account,
  onSave,
  onClose,
  isFirstTime,
  cloudUser,
  syncStatus,
  syncError,
  isOnline = true,
  firebaseReady = false,
  onGoogleLogin,
  onSyncNow,
  onOpenFeedback,
  onDevLogout,
  onDevResetLocal,
  onDevClearCloud,
}) {
  const [name, setName] = useState(account.name || '見習勇者');
  const [gender, setGender] = useState(account.gender || 'male');
  const [hairColor, setHairColor] = useState(account.hairColor || HAIR_COLORS[0].hex);
  const [capeColor, setCapeColor] = useState(account.capeColor || CAPE_COLORS[0].hex);
  const [confirmPending, setConfirmPending] = useState(false);
  const [devTapCount, setDevTapCount] = useState(0);
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const [devResetConfirm, setDevResetConfirm] = useState(false);
  const [devClearCloudConfirm, setDevClearCloudConfirm] = useState(false);
  const [devCloudBusy, setDevCloudBusy] = useState(false);
  const [devNotice, setDevNotice] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [syncGuide, setSyncGuide] = useState('');

  const handleRollRandomName = () => {
    if (confirmPending) return;
    setName((prev) => pickRandomHeroName(prev));
  };

  const handleDevShieldTap = () => {
    if (devPanelOpen) return;
    setDevTapCount((prev) => {
      const next = prev + 1;
      if (next >= 7) {
        setDevPanelOpen(true);
        return 0;
      }
      return next;
    });
  };

  const syncLabel =
    syncStatus === 'synced'
      ? '☁️ 已同步'
      : syncStatus === 'syncing'
      ? '🔄 同步中'
      : syncStatus === 'offline'
      ? '📡 離線'
      : syncStatus === 'conflict'
      ? '⚠️ 衝突'
      : syncStatus === 'error'
      ? `⚠️ ${syncError || '同步失敗'}`
      : '💾 僅本機';

  if (!isFirstTime) {
    return (
      <ModalFrame
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              onClick={handleDevShieldTap}
              data-testid="dev-shield-trigger"
              style={{ cursor: 'default', userSelect: 'none' }}
            >
              🛡️
            </span>
            <span>勇者資料</span>
          </span>
        }
        onClose={onClose}
        testId="character-modal"
      >
        <div style={{ display: 'flex', justifyContent: 'center', background: '#e0f2fe', borderRadius: 14, padding: 10, border: '2px solid #1e1b18' }}>
          <ChibiHero
            gender={account.gender}
            hairColor={account.hairColor}
            capeColor={account.capeColor}
            equipped={account.equipped}
            size={120}
          />
        </div>

        <div className="list-card" data-testid="hero-name-row">
          <span style={{ fontWeight: 800 }}>勇者名稱</span>
          <span style={{ fontWeight: 900 }} data-testid="readonly-hero-name">{account.name}</span>
        </div>

        <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 800 }}>登入方式</span>
            <span style={{ fontWeight: 900, textAlign: 'right' }} data-testid="character-login-method">
              {cloudUser
                ? `Google 帳號（${cloudUser.displayName || cloudUser.email || '已登入'}）`
                : '未登入'}
            </span>
          </div>
          {!cloudUser && (
            <>
              <button
                type="button"
                className="btn-primary"
                disabled={!firebaseReady || !isOnline || authBusy}
                onClick={async () => {
                  setAuthBusy(true);
                  setAuthError('');
                  setSyncGuide('');
                  const res = await onGoogleLogin?.();
                  if (!res?.redirecting) {
                    setAuthBusy(false);
                  }
                  if (res && !res.ok && res.error) setAuthError(res.error);
                }}
                data-testid="btn-character-google-login"
                style={{ padding: '9px 12px', fontSize: 13 }}
              >
                {firebaseReady
                  ? authBusy
                    ? '登入中...'
                    : '🔵 使用 Google 登入'
                  : '尚未設定 Firebase 環境變數'}
              </button>
              {authError && (
                <div style={{ fontSize: 11, fontWeight: 800, color: '#dc2626' }}>
                  {authError}
                </div>
              )}
            </>
          )}
        </div>

        <div className="list-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontWeight: 800 }}>同步狀況</span>
              <span style={{ fontSize: 12, fontWeight: 900, color: '#334155' }} data-testid="character-sync-status">
                {syncLabel}
              </span>
            </div>
            <button
              type="button"
              className="small-btn"
              disabled={syncStatus === 'syncing' || syncStatus === 'offline'}
              onClick={() => {
                if (!cloudUser) {
                  setSyncGuide('💡 目前為僅本機存檔，請先點擊上方「使用 Google 登入」即可同步雲端進度。');
                  return;
                }
                setSyncGuide('');
                onSyncNow?.();
              }}
              data-testid="btn-character-sync-now"
            >
              立即同步
            </button>
          </div>
          {syncGuide && !cloudUser && (
            <div
              data-testid="character-sync-guide"
              style={{
                fontSize: 11,
                fontWeight: 800,
                color: '#b45309',
                background: '#fef3c7',
                border: '1.5px solid #f59e0b',
                borderRadius: 8,
                padding: '6px 8px',
                lineHeight: 1.4,
              }}
            >
              {syncGuide}
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn-primary"
          onClick={onOpenFeedback}
          data-testid="btn-open-feedback"
          style={{ background: '#3b82f6', color: '#fff', padding: '12px 14px', fontSize: 15 }}
        >
          💬 意見回饋（回報 Bug / 建議）
        </button>

        {devPanelOpen && (
          <div
            data-testid="dev-panel"
            style={{
              background: '#f8fafc',
              border: '2px dashed #64748b',
              borderRadius: 12,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 900, color: '#334155' }}>
              🛠️ 開發者模式
            </div>
            {devNotice && (
              <div style={{ fontSize: 12, fontWeight: 800, color: '#0369a1' }} data-testid="dev-notice">
                {devNotice}
              </div>
            )}
            <button
              type="button"
              className="small-btn secondary"
              onClick={async () => {
                await onDevLogout?.();
                setDevNotice('已登出帳號（本機進度已保留，可登入其他帳號）');
              }}
              data-testid="btn-dev-logout"
            >
              🚪 登出帳號（保留本機進度）
            </button>
            {!devResetConfirm ? (
              <button
                type="button"
                className="small-btn"
                style={{ background: '#ef4444', color: '#fff', borderColor: '#1e1b18' }}
                onClick={() => {
                  setDevClearCloudConfirm(false);
                  setDevResetConfirm(true);
                }}
                data-testid="btn-dev-reset-local"
              >
                🗑️ 重置本機存檔
              </button>
            ) : (
              <div
                data-testid="dev-reset-confirm-box"
                style={{
                  background: '#fee2e2',
                  border: '2px solid #dc2626',
                  borderRadius: 10,
                  padding: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, color: '#991b1b', lineHeight: 1.4 }}>
                  ⚠️ 確定要重置本機存檔嗎？僅清除本機進度並回到歡迎畫面，雲端存檔不受影響。
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="small-btn secondary"
                    style={{ flex: 1 }}
                    onClick={() => setDevResetConfirm(false)}
                    data-testid="btn-dev-cancel-reset"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="small-btn"
                    style={{ flex: 1, background: '#dc2626', color: '#fff', borderColor: '#1e1b18' }}
                    onClick={() => onDevResetLocal?.()}
                    data-testid="btn-dev-confirm-reset"
                  >
                    確定重置
                  </button>
                </div>
              </div>
            )}
            {!devClearCloudConfirm ? (
              <button
                type="button"
                className="small-btn"
                disabled={!cloudUser || devCloudBusy}
                style={{
                  background: cloudUser ? '#991b1b' : '#cbd5e1',
                  color: cloudUser ? '#fff' : '#64748b',
                  borderColor: '#1e1b18',
                  opacity: cloudUser && !devCloudBusy ? 1 : 0.7,
                  cursor: cloudUser && !devCloudBusy ? 'pointer' : 'not-allowed',
                }}
                onClick={() => {
                  if (!cloudUser) return;
                  setDevResetConfirm(false);
                  setDevNotice('');
                  setDevClearCloudConfirm(true);
                }}
                data-testid="btn-dev-clear-cloud"
              >
                ☁️ 清除雲端存檔{cloudUser ? '' : '（僅已登入可用）'}
              </button>
            ) : (
              <div
                data-testid="dev-clear-cloud-confirm-box"
                style={{
                  background: '#fee2e2',
                  border: '2px solid #991b1b',
                  borderRadius: 10,
                  padding: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 800, color: '#7f1d1d', lineHeight: 1.4 }}>
                  ⚠️ 危險操作！確定要刪除 Firestore 雲端存檔與排行榜資料嗎？雲端進度將永久刪除且無法復原，本機也會一併重置回歡迎畫面。
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="small-btn secondary"
                    style={{ flex: 1 }}
                    disabled={devCloudBusy}
                    onClick={() => setDevClearCloudConfirm(false)}
                    data-testid="btn-dev-cancel-clear-cloud"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="small-btn"
                    style={{ flex: 1, background: '#991b1b', color: '#fff', borderColor: '#1e1b18' }}
                    disabled={devCloudBusy}
                    onClick={async () => {
                      setDevCloudBusy(true);
                      try {
                        const res = await onDevClearCloud?.();
                        if (res && !res.ok) {
                          setDevNotice(res.error || '清除雲端存檔失敗');
                          setDevClearCloudConfirm(false);
                        }
                      } finally {
                        setDevCloudBusy(false);
                      }
                    }}
                    data-testid="btn-dev-confirm-clear-cloud"
                  >
                    {devCloudBusy ? '刪除中...' : '確定刪除雲端'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          className="small-btn secondary"
          onClick={onClose}
          data-testid="btn-close-character-readonly"
          style={{ padding: '10px 14px', fontSize: 13 }}
        >
          關閉
        </button>
      </ModalFrame>
    );
  }

  return (
    <ModalFrame
      title="✨ 歡迎來到單字勇者！建立角色"
      onClose={undefined}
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
        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          <input
            type="text"
            maxLength={14}
            value={name}
            disabled={confirmPending}
            onChange={(e) => setName(e.target.value)}
            data-testid="input-hero-name"
            style={{
              flex: 1,
              minWidth: 0,
              padding: '8px 10px',
              borderRadius: 10,
              border: '2px solid #1e1b18',
              fontWeight: 800,
            }}
          />
          <button
            type="button"
            disabled={confirmPending}
            onClick={handleRollRandomName}
            data-testid="btn-random-hero-name"
            aria-label="隨機產生搞笑名字"
            title="隨機產生搞笑名字"
            style={{
              width: 44,
              flexShrink: 0,
              borderRadius: 10,
              border: '2px solid #1e1b18',
              background: '#fef08a',
              boxShadow: '0 2px 0 #1e1b18',
              fontSize: 20,
              lineHeight: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: confirmPending ? 'not-allowed' : 'pointer',
            }}
          >
            🎲
          </button>
        </div>
      </div>

      <div className="tab-bar">
        <button
          type="button"
          className={`tab-btn ${gender === 'male' ? 'active' : ''}`}
          disabled={confirmPending}
          onClick={() => setGender('male')}
          data-testid="btn-gender-male"
        >
          👦 男勇者
        </button>
        <button
          type="button"
          className={`tab-btn ${gender === 'female' ? 'active' : ''}`}
          disabled={confirmPending}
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
              disabled={confirmPending}
              onClick={() => setHairColor(c.hex)}
              title={c.label}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: c.hex,
                border: hairColor === c.hex ? '3px solid #f97316' : '2px solid #1e1b18',
                cursor: confirmPending ? 'not-allowed' : 'pointer',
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
              disabled={confirmPending}
              onClick={() => setCapeColor(c.hex)}
              title={c.label}
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: c.hex,
                border: capeColor === c.hex ? '3px solid #f97316' : '2px solid #1e1b18',
                cursor: confirmPending ? 'not-allowed' : 'pointer',
              }}
            />
          ))}
        </div>
      </div>

      {confirmPending ? (
        <div
          data-testid="character-lock-warning"
          style={{
            background: '#fef2f2',
            border: '2px solid #ef4444',
            borderRadius: 12,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 900, color: '#b91c1c', textAlign: 'center' }}>
            ⚠️ 確認後不能更改造型與名稱
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#7f1d1d', textAlign: 'center' }}>
            確定要以「{name.trim() || '見習勇者'}」開始冒險嗎？請再按一次確定。
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="small-btn secondary"
              style={{ flex: 1 }}
              onClick={() => setConfirmPending(false)}
              data-testid="btn-cancel-create-character"
            >
              返回修改
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ flex: 1 }}
              onClick={() => onSave({ name: name.trim() || '見習勇者', gender, hairColor, capeColor })}
              data-testid="btn-confirm-create-character"
            >
              確定建立
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="btn-primary"
          onClick={() => setConfirmPending(true)}
          data-testid="btn-save-character"
        >
          出發冒險！
        </button>
      )}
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

async function copyTextToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to execCommand fallback
    }
  }
  if (typeof document !== 'undefined') {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
  return false;
}

function buildShareContent(shareCode) {
  const code = String(shareCode || '').trim();
  const url = `https://playtoeic.vercel.app/?code=${encodeURIComponent(code)}`;
  const title = '單字勇者 TOEIC RPG';
  const text = `來玩《單字勇者 TOEIC RPG》！我的分享代碼：${code}，輸入代碼雙方各領 30 金幣！`;
  return {
    title,
    text,
    url,
    fullText: `${text}\n${url}`,
  };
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
  initialShareCode = '',
  onSwitchAccount,
  onCreateAccount,
  onEditCharacter,
  onClose,
}) {
  const [codeInput, setCodeInput] = useState(() => {
    if (!initialShareCode || account.redeemedFriendCode) return '';
    if (initialShareCode.toUpperCase() === String(account.shareCode || '').toUpperCase()) return '';
    return initialShareCode;
  });
  const [newAccName, setNewAccName] = useState('');
  const [msg, setMsg] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!initialShareCode || account.redeemedFriendCode) return;
    if (initialShareCode.toUpperCase() === String(account.shareCode || '').toUpperCase()) return;
    setCodeInput((prev) => (prev ? prev : initialShareCode));
  }, [initialShareCode, account.redeemedFriendCode, account.shareCode]);

  const handleShare = async () => {
    const { title, text, url, fullText } = buildShareContent(account.shareCode);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') {
          return;
        }
      }
    }
    const copied = await copyTextToClipboard(fullText);
    setMsg(copied ? '已複製分享內容！' : '複製失敗，請手動複製分享代碼');
  };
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
                if (!res?.redirecting) {
                  setBusy(false);
                }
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 900, fontSize: 13, minWidth: 0 }}>我的分享代碼：{account.shareCode}</span>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="small-btn secondary"
              style={{ whiteSpace: 'nowrap' }}
              data-testid="btn-copy-share-code"
              onClick={async () => {
                const copied = await copyTextToClipboard(account.shareCode);
                setMsg(copied ? '已複製分享代碼！' : '複製失敗，請手動複製分享代碼');
              }}
            >
              複製
            </button>
            <button
              type="button"
              className="small-btn"
              style={{ whiteSpace: 'nowrap' }}
              data-testid="btn-native-share"
              onClick={handleShare}
            >
              分享
            </button>
          </div>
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
        <button type="button" className="small-btn secondary" onClick={onEditCharacter} data-testid="btn-view-character">
          查看造型（唯讀）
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
  const globalLeaderboardEnabled = store?.settings?.globalLeaderboardEnabled ?? true;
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
    if (!globalLeaderboardEnabled && tab !== 'friends') {
      setTab('friends');
      return;
    }
    if (tab === 'friends') {
      loadFriends();
    } else {
      loadGlobal();
    }
  }, [tab, globalLeaderboardEnabled, account.friends?.length, cloudUser?.uid, isOnline]);

  const activeTab = globalLeaderboardEnabled ? tab : 'friends';
  const rows = activeTab === 'friends' ? friendRows : globalRows;

  return (
    <ModalFrame title="🏆 勇者排行榜" onClose={onClose} testId="leaderboard-modal">
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          className={`small-btn ${activeTab === 'friends' ? '' : 'secondary'}`}
          style={{ flex: 1 }}
          onClick={() => setTab('friends')}
          data-testid="tab-friends-lb"
        >
          👥 朋友排行
        </button>
        {globalLeaderboardEnabled && (
          <button
            type="button"
            className={`small-btn ${activeTab === 'global' ? '' : 'secondary'}`}
            style={{ flex: 1 }}
            onClick={() => setTab('global')}
            data-testid="tab-global-lb"
          >
            🌍 全服前 50
          </button>
        )}
      </div>

      {!globalLeaderboardEnabled && (
        <div
          style={{ fontSize: 11, fontWeight: 800, color: '#64748b', textAlign: 'center' }}
          data-testid="leaderboard-global-disabled-hint"
        >
          已於設定關閉全服排行榜，目前僅顯示好友排行
        </div>
      )}

      {activeTab === 'friends' && (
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

      {!loading && activeTab === 'global' && (!firebaseReady || !isOnline) && (
        <div className="list-card" style={{ justifyContent: 'center', fontSize: 12, fontWeight: 800, color: '#64748b' }}>
          {isOnline ? '尚未設定 Firebase 雲端連線，無法載入全服排行。' : '目前為離線狀態，連線後即可查看全服前 50 名。'}
        </div>
      )}

      {!loading && activeTab === 'global' && firebaseReady && isOnline && rows.length === 0 && (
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

export function SettingsModal({
  settings,
  onChangeSettings,
  onClose,
}) {
  const [showGuide, setShowGuide] = useState(false);

  return (
    <ModalFrame title="⚙️ 遊戲設定" onClose={onClose} testId="settings-modal">
      <label className="list-card">
        <span style={{ fontWeight: 800 }}>🌍 全服排行榜</span>
        <input
          type="checkbox"
          checked={settings.globalLeaderboardEnabled ?? true}
          onChange={(e) => onChangeSettings({ globalLeaderboardEnabled: e.target.checked })}
          data-testid="toggle-global-leaderboard"
        />
      </label>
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <button type="button" className="small-btn secondary" onClick={() => setShowGuide((g) => !g)} data-testid="btn-toggle-guide">
          {showGuide ? '收起玩法說明與音樂授權' : '📖 查看玩法說明與音樂授權'}
        </button>
      </div>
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

export function AssessmentModal({ isRetest = false, onComplete, onClose }) {
  const [quizState, setQuizState] = useState(() => {
    const bank = generateAssessmentBank();
    const first = pickNextAssessmentQuestion(bank, ASSESSMENT_START_BAND_INDEX, true, new Set());
    return {
      step: 'quiz', // 'quiz' | 'result'
      bank,
      usedIds: new Set(first ? [first.question.id] : []),
      currentBandIdx: first ? first.bandIndex : ASSESSMENT_START_BAND_INDEX,
      currentQ: first ? first.question : null,
      answers: [],
      result: null,
    };
  });

  const { step, bank, usedIds, currentBandIdx, currentQ, answers, result } = quizState;

  const handleAnswer = (optId) => {
    if (!currentQ) return;
    const isCorrect = optId === currentQ.wordObj.id;
    const nextAnswers = [
      ...answers,
      { band: currentQ.band, isCorrect, bandIndex: currentBandIdx },
    ];
    const nextBand = isCorrect
      ? Math.min(3, currentBandIdx + 1)
      : Math.max(0, currentBandIdx - 1);

    if (nextAnswers.length >= ASSESSMENT_TOTAL_QUESTIONS) {
      const evalRes = evaluateAssessment({
        answers: nextAnswers,
        finalBandIndex: nextBand,
      });
      setQuizState((prev) => ({
        ...prev,
        step: 'result',
        answers: nextAnswers,
        result: evalRes,
      }));
      return;
    }

    const nextUsed = new Set(usedIds);
    nextUsed.add(currentQ.id);
    const nextPick = pickNextAssessmentQuestion(bank, nextBand, isCorrect, nextUsed);
    if (!nextPick) {
      const evalRes = evaluateAssessment({
        answers: nextAnswers,
        finalBandIndex: nextBand,
      });
      setQuizState((prev) => ({
        ...prev,
        step: 'result',
        answers: nextAnswers,
        result: evalRes,
      }));
      return;
    }
    nextUsed.add(nextPick.question.id);
    setQuizState((prev) => ({
      ...prev,
      usedIds: nextUsed,
      answers: nextAnswers,
      currentBandIdx: nextPick.bandIndex,
      currentQ: nextPick.question,
    }));
  };

  return (
    <ModalFrame
      title={
        step === 'quiz'
          ? `📝 英語程度快速測驗（${answers.length + 1}/${ASSESSMENT_TOTAL_QUESTIONS}）`
          : '🎉 程度評估完成'
      }
      onClose={isRetest && step === 'quiz' ? onClose : undefined}
      testId="assessment-modal"
    >
      {step === 'quiz' && currentQ && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 800 }}>
            <span data-testid="assessment-band-badge">程度帶：{BAND_LABELS[currentQ.band]}</span>
            <span>第 {answers.length + 1} / {ASSESSMENT_TOTAL_QUESTIONS} 題</span>
          </div>
          <div style={{ height: 8, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden', border: '1.5px solid #1e1b18' }}>
            <div
              style={{
                width: `${((answers.length + 1) / ASSESSMENT_TOTAL_QUESTIONS) * 100}%`,
                height: '100%',
                background: '#38bdf8',
                transition: 'width 0.2s',
              }}
            />
          </div>
          <div
            style={{
              background: '#f8fafc',
              border: '2px solid #1e1b18',
              borderRadius: 12,
              padding: '14px 12px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 22, fontWeight: 900, color: '#0f172a' }} data-testid="assessment-word">
              {currentQ.wordObj.word}
            </div>
            {currentQ.wordObj.phonetic && (
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {currentQ.wordObj.phonetic}
              </div>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {currentQ.options.map((opt, idx) => (
              <button
                key={opt.id}
                type="button"
                className="small-btn secondary"
                style={{ padding: '10px 8px', fontSize: 13, fontWeight: 800 }}
                onClick={() => handleAnswer(opt.id)}
                data-testid={`assessment-opt-${idx}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </>
      )}

      {step === 'result' && result && (
        <>
          <div
            data-testid="assessment-result-summary"
            style={{
              background: '#ecfdf5',
              border: '2px solid #10b981',
              borderRadius: 12,
              padding: 12,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 800, color: '#047857' }}>判定起始程度帶</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: '#065f46', margin: '4px 0' }}>
              {result.assessedLabel}（第 {result.startVocabStage} 關詞彙難度）
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#065f46' }}>
              測驗答對 {result.totalCorrect} / {result.totalQuestions} 題
            </div>
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.5, color: '#475569', fontWeight: 700 }}>
            • 地圖關卡進度與獎勵不跳關發放，維持從目前關卡冒險。<br />
            • 太基礎的詞彙已自動標記為已學，戰鬥中不會再出現。<br />
            • 戰鬥中連續快速答對會自動提升詞彙難度，連錯則自動降低。
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() => onComplete(result)}
            data-testid="btn-finish-assessment"
          >
            開始冒險！
          </button>
        </>
      )}
    </ModalFrame>
  );
}

const FEEDBACK_TYPES = ['bug', '太簡單', '太難', '建議', '其他'];

export function FeedbackModal({ account, onSubmit, onClose }) {
  const [type, setType] = useState('bug');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const screenSize =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';

  const handleSend = async () => {
    setSubmitting(true);
    const res = await onSubmit({
      type,
      message,
      stage: account.stage || 1,
      level: account.level || 1,
      screenSize,
    });
    setSubmitting(false);
    setResult(res);
  };

  return (
    <ModalFrame title="💬 意見回饋" onClose={onClose} testId="feedback-modal">
      {result?.ok ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div
            data-testid="feedback-success"
            style={{
              background: '#dcfce7',
              border: '2px solid #16a34a',
              borderRadius: 12,
              padding: 12,
              fontSize: 13,
              fontWeight: 800,
              color: '#166534',
              textAlign: 'center',
              lineHeight: 1.6,
            }}
          >
            🙏 感謝您的寶貴意見！<br />
            回饋編號：<b data-testid="feedback-id">{result.feedbackId}</b>
          </div>
          <button type="button" className="btn-primary" onClick={onClose} data-testid="btn-feedback-done">
            完成
          </button>
        </div>
      ) : (
        <>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>回饋類型</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {FEEDBACK_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`small-btn ${type === t ? '' : 'secondary'}`}
                  onClick={() => setType(t)}
                  data-testid={`feedback-type-${t}`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>說明內容</div>
            <textarea
              rows={4}
              maxLength={600}
              placeholder="請描述您遇到的問題或建議..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              data-testid="input-feedback-message"
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: 10,
                border: '2px solid #1e1b18',
                fontWeight: 700,
                fontSize: 13,
                resize: 'vertical',
              }}
            />
          </div>
          <div
            data-testid="feedback-meta"
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: '#475569',
              background: '#f1f5f9',
              padding: '6px 10px',
              borderRadius: 8,
            }}
          >
            自動附帶資訊：第 {account.stage || 1} 關 · Lv.{account.level || 1} · 畫面 {screenSize}
          </div>
          {result?.error && (
            <div
              data-testid="feedback-error"
              style={{ fontSize: 12, fontWeight: 800, color: '#dc2626' }}
            >
              {result.error}
            </div>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={submitting || !message.trim()}
            onClick={handleSend}
            data-testid="btn-submit-feedback"
          >
            {submitting ? '送出中...' : '送出回饋'}
          </button>
        </>
      )}
    </ModalFrame>
  );
}

export function DailyGoalModal({ account, onSave, onClose }) {
  const prevTopics = Array.isArray(account?.dailyGoal?.topics) ? account.dailyGoal.topics : [];
  const [selected, setSelected] = useState(prevTopics);

  const toggleTopic = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  };

  const learned = account?.learned || {};
  const topicStats = VOCAB_TOPICS.map((t) => {
    const words = ALL_VOCAB.filter((w) => w.topics?.includes(t.id));
    const remaining = words.filter((w) => !learned[w.id]?.seen && !learned[w.id]?.autoMastered).length;
    return { ...t, total: words.length, remaining };
  });

  return (
    <ModalFrame title="🎯 學習主題（可複選）" onClose={onClose} testId="daily-goal-modal">
      <div style={{ fontSize: 12, color: '#475569', fontWeight: 700, lineHeight: 1.5 }}>
        選擇想加強的主題（選過後會長期沿用，可隨時於主畫面切換；抽題權重：<b>選定主題新字 70%</b> · 錯題複習 20% · 其他 10%，主題字學完自動補其他）。
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {topicStats.map((t) => {
          const active = selected.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => toggleTopic(t.id)}
              data-testid={`daily-goal-topic-${t.id}`}
              aria-pressed={active}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 2,
                padding: '10px 10px',
                borderRadius: 12,
                border: active ? '2px solid #d97706' : '2px solid #cbd5e1',
                background: active ? '#fef3c7' : '#ffffff',
                color: '#0f172a',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <span style={{ fontSize: 14, fontWeight: 900 }}>
                  {t.icon} {t.label}
                </span>
                <span style={{ fontSize: 13, fontWeight: 900, color: active ? '#b45309' : '#94a3b8' }}>
                  {active ? '✓' : ''}
                </span>
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>
                未學 {t.remaining} / {t.total} 字
              </span>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
        {selected.length > 0 && (
          <button
            type="button"
            className="small-btn secondary"
            onClick={() => setSelected([])}
            data-testid="btn-clear-daily-goal"
          >
            不限主題
          </button>
        )}
        <button
          type="button"
          className="btn-primary"
          style={{ flex: 1 }}
          onClick={() => onSave(selected)}
          data-testid="btn-save-daily-goal"
        >
          {selected.length > 0
            ? `確認今日目的（${selected.length} 項）`
            : '不限主題（全部混抽）'}
        </button>
      </div>
    </ModalFrame>
  );
}
