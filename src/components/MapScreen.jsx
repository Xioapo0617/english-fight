import React, { useEffect, useRef, useState } from 'react';
import ChibiHero from './art/ChibiHero.jsx';
import ChibiMonster from './art/ChibiMonster.jsx';
import { EquipIcon } from './art/EquipIcon.jsx';
import { EQUIPMENT_MAP } from '../data/equipment.js';
import { getStageNodeBoss } from '../data/monsters.js';
import { BOSS_DAILY_FREE, isBossUnlocked } from '../engine/economy.js';
import { isJumpTenUnlocked } from '../engine/level.js';
import { VOCAB_TOPICS } from '../data/vocab.js';

const NODE_STEP_Y = 76;

export default function MapScreen({
  account,
  onStartStage,
  onOpenBoss,
  onOpenEquip,
  onOpenModal,
  onJumpTen,
}) {
  const scrollRef = useRef(null);
  const currentStage = account.stage || 1;
  const maxStage = account.maxStage || currentStage;
  const [visibleMax, setVisibleMax] = useState(Math.max(25, maxStage + 15));

  // Keep visibleMax ahead of maxStage
  useEffect(() => {
    if (maxStage + 12 > visibleMax) {
      setVisibleMax(maxStage + 15);
    }
  }, [maxStage, visibleMax]);

  // Auto-scroll to current stage on mount or stage change
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const totalHeight = visibleMax * NODE_STEP_Y + 100;
    const currentY = totalHeight - currentStage * NODE_STEP_Y;
    el.scrollTop = Math.max(0, currentY - el.clientHeight * 0.55);
  }, [currentStage]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    // Scrolling upwards (towards higher stages) triggers infinite node generation
    if (el.scrollTop < 180) {
      const prevScrollHeight = el.scrollHeight;
      setVisibleMax((prev) => prev + 15);
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop += scrollRef.current.scrollHeight - prevScrollHeight;
        }
      });
    }
  };

  const totalHeight = visibleMax * NODE_STEP_Y + 100;
  const stages = [];
  for (let s = 1; s <= visibleMax; s++) {
    const xPct = 50 + Math.sin(s * 0.75) * 26;
    const y = totalHeight - s * NODE_STEP_Y;
    stages.push({ stage: s, xPct, y });
  }

  // Build SVG winding road path
  const roadPath = stages
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.xPct * 3.2} ${pt.y}`)
    .join(' ');

  const bossFreeLeft = Math.max(0, BOSS_DAILY_FREE - (account.daily?.bossFreeUsed || 0));
  const bossUnlocked = isBossUnlocked(account);
  const jumpUnlocked = isJumpTenUnlocked(account.level || 1);
  const wrongCount = Object.keys(account.wrongPool || {}).length;
  const goalTopics = Array.isArray(account.dailyGoal?.topics) ? account.dailyGoal.topics : [];
  const goalTopicText =
    goalTopics.length > 0
      ? goalTopics
          .map((id) => VOCAB_TOPICS.find((t) => t.id === id)?.label)
          .filter(Boolean)
          .join('·')
      : '全部主題';

  return (
    <div className="home-body" style={{ backgroundImage: "url('./assets/bg_map.jpg')" }}>
      {/* Winding Map */}
      <div
        ref={scrollRef}
        className="map-scroll"
        onScroll={handleScroll}
        data-testid="map-scroll"
      >
        <div className="map-canvas" style={{ height: `${totalHeight}px` }}>
          {/* Bright Village-to-Castle Winding Road SVG */}
          <svg
            viewBox={`0 0 320 ${totalHeight}`}
            preserveAspectRatio="none"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
          >
            <path d={roadPath} fill="none" stroke="#92400e" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" opacity="0.35" />
            <path d={roadPath} fill="none" stroke="#fde68a" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
            <path d={roadPath} fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="8 8" strokeLinecap="round" />
          </svg>

          {stages.map(({ stage, xPct, y }) => {
            const isCleared = stage < maxStage;
            const isCurrent = stage === currentStage;
            const isLocked = stage > maxStage;
            const bossMeta = getStageNodeBoss(stage);

            return (
              <div
                key={stage}
                className="stage-node-wrap"
                style={{ left: `${xPct}%`, top: `${y}px` }}
              >
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => onStartStage(stage)}
                  className={`stage-node ${isCleared ? 'cleared' : ''} ${isCurrent ? 'current' : ''} ${bossMeta ? 'boss-node' : ''}`}
                  aria-label={`第 ${stage} 關`}
                  data-testid={`stage-node-${stage}`}
                >
                  {bossMeta ? (
                    <ChibiMonster monsterId={bossMeta.id} size={38} />
                  ) : isCleared ? (
                    '✓'
                  ) : (
                    stage
                  )}
                </button>
                <span className="stage-label">
                  {bossMeta ? `${stage}關 ${bossMeta.name}` : `第 ${stage} 關`}
                </span>
              </div>
            );
          })}

          {(() => {
            const currentNode = stages.find((s) => s.stage === currentStage);
            if (!currentNode) return null;
            const nextNode = stages.find((s) => s.stage === currentStage + 1);
            let sideDir = 1;
            if (currentNode.xPct > 65) {
              sideDir = -1;
            } else if (currentNode.xPct < 35) {
              sideDir = 1;
            } else if (nextNode) {
              sideDir = nextNode.xPct < currentNode.xPct ? 1 : -1;
            }
            const offsetX = sideDir * 44;
            return (
              <div
                className="map-hero-anchor"
                data-testid="map-hero-anchor"
                style={{
                  left: `${currentNode.xPct}%`,
                  top: `${currentNode.y}px`,
                  transform: `translate(calc(-50% + ${offsetX}px), calc(-50% - 26px))`,
                }}
              >
                <ChibiHero
                  gender={account.gender}
                  hairColor={account.hairColor}
                  capeColor={account.capeColor}
                  equipped={account.equipped}
                  size={62}
                  pose="idle"
                />
              </div>
            );
          })()}
        </div>
      </div>

      {/* Daily Learning Goal Pill */}
      <button
        type="button"
        onClick={() => onOpenModal('dailyGoal')}
        data-testid="btn-daily-goal"
        style={{
          position: 'absolute',
          top: 8,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 8,
          maxWidth: 'calc(100% - 124px)',
          padding: '5px 12px',
          borderRadius: 999,
          border: '2px solid var(--ink)',
          background: goalTopics.length > 0 ? 'rgba(254, 243, 199, 0.96)' : 'rgba(255, 253, 247, 0.94)',
          color: '#0f172a',
          fontSize: 12,
          fontWeight: 900,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          boxShadow: '0 2px 0 rgba(30,27,24,0.2)',
          cursor: 'pointer',
        }}
      >
        🎯 今日目的：{goalTopicText}
      </button>

      {/* Left & Right Mobile-Style Function Rails (No left equip button!) */}
      <div className="side-rail left">
        <button type="button" className="rail-btn" onClick={() => onOpenModal('shop')} data-testid="btn-shop">
          <span className="emoji-ico">🛒</span>
          <span>商店</span>
        </button>
        <button type="button" className="rail-btn" style={{ position: 'relative' }} onClick={() => onOpenModal('wrongPool')} data-testid="btn-wrong-pool">
          <span className="emoji-ico">📝</span>
          <span>錯題池</span>
          {wrongCount > 0 && <span className="rail-badge">{wrongCount}</span>}
        </button>
        <button type="button" className="rail-btn" onClick={() => onOpenModal('codex')} data-testid="btn-codex">
          <span className="emoji-ico">📖</span>
          <span>圖鑑</span>
        </button>
        <button type="button" className="rail-btn" onClick={() => onOpenModal('leaderboard')} data-testid="btn-leaderboard">
          <span className="emoji-ico">🏆</span>
          <span>排行</span>
        </button>
      </div>

      <div className="side-rail right">
        <button type="button" className="rail-btn" onClick={() => onOpenModal('daily')} data-testid="btn-daily">
          <span className="emoji-ico">📅</span>
          <span>任務</span>
        </button>
        <button type="button" className="rail-btn" onClick={() => onOpenModal('loginShare')} data-testid="btn-login-share">
          <span className="emoji-ico">🎁</span>
          <span>登入分享</span>
        </button>
        <button
          type="button"
          className="rail-btn"
          disabled={!jumpUnlocked}
          onClick={onJumpTen}
          style={!jumpUnlocked ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
          data-testid="btn-jump-10"
        >
          <span className="emoji-ico">{jumpUnlocked ? '⚡' : '🔒'}</span>
          <span>{jumpUnlocked ? '跳+10關' : 'Lv.3跳關'}</span>
        </button>
        <button type="button" className="rail-btn" onClick={() => onOpenModal('friends')} data-testid="btn-friends">
          <span className="emoji-ico">🤝</span>
          <span>朋友</span>
        </button>
      </div>

      {/* Bottom Dock: 3 Equipment Slots + Start Adventure + Boss Challenge */}
      <div className="home-dock">
        <div className="equip-strip">
          {[
            { slot: 'weapon', label: '武器' },
            { slot: 'armor', label: '防具' },
            { slot: 'accessory', label: '飾品' },
          ].map(({ slot, label }) => {
            const id = account.equipped?.[slot];
            const item = id ? EQUIPMENT_MAP.get(id) : null;
            return (
              <button
                key={slot}
                type="button"
                className="equip-slot-btn"
                onClick={() => onOpenEquip(slot)}
                data-testid={`dock-equip-${slot}`}
              >
                {id ? <EquipIcon itemId={id} size={28} /> : <span style={{ fontSize: 16 }}>➕</span>}
                <div className="equip-slot-info">
                  <span className="equip-slot-type">{label}</span>
                  <span className="equip-slot-name">{item ? item.name : '未裝備'}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="cta-row">
          <button
            type="button"
            className="btn-primary"
            onClick={() => onStartStage(currentStage)}
            data-testid="btn-start-adventure"
          >
            ⚔️ 開始冒險（第 {currentStage} 關）
          </button>
          <button
            type="button"
            className="btn-boss"
            onClick={onOpenBoss}
            style={!bossUnlocked ? { opacity: 0.78 } : undefined}
            data-testid="btn-boss-entry"
          >
            <span>{bossUnlocked ? '🐉 Boss 挑戰' : '🔒 Boss 挑戰'}</span>
            <span style={{ fontSize: 10, opacity: 0.92 }}>
              {bossUnlocked
                ? `免費 ${bossFreeLeft}/3 · 券 ${account.tickets || 0}`
                : '過5關/Lv.5解鎖'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
