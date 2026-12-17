import React from 'react';
import ChibiHero from './art/ChibiHero.jsx';

export default function WelcomeScreen({
  onGoogleLogin,
  onGuestLogin,
  authBusy = false,
  authError = '',
  isOnline = true,
  firebaseReady = false,
}) {
  return (
    <div
      className="welcome-screen"
      style={{ backgroundImage: "url('./assets/bg_map.jpg')" }}
      data-testid="welcome-screen"
    >
      <div className="welcome-scrim" aria-hidden="true" />
      <div className="welcome-content">
        <div className="welcome-header">
          <div className="welcome-badge">⚔️ TOEIC 單字冒險 RPG</div>
          <h1 className="welcome-title" data-testid="welcome-title">
            歡迎來到單字勇者
          </h1>
        </div>

        <div className="welcome-heroes" data-testid="welcome-heroes">
          <div className="welcome-hero-slot">
            <ChibiHero
              gender="male"
              hairColor="#7c4a2d"
              capeColor="#ef4444"
              equipped={{ weapon: 'w_wood_sword', armor: 'a_cloth_tunic', accessory: null }}
              size={136}
              pose="idle"
            />
          </div>
          <div className="welcome-hero-slot">
            <ChibiHero
              gender="female"
              hairColor="#f59e0b"
              capeColor="#3b82f6"
              equipped={{ weapon: 'w_starlight_wand', armor: 'a_cloth_tunic', accessory: null }}
              size={136}
              pose="idle"
            />
          </div>
        </div>

        <div className="welcome-actions">
          <button
            type="button"
            className="welcome-btn welcome-btn-google"
            onClick={onGoogleLogin}
            disabled={authBusy}
            data-testid="btn-welcome-google"
          >
            <span className="welcome-btn-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
            </span>
            <span>{authBusy ? '登入與載入中...' : 'Google 登入'}</span>
          </button>

          <button
            type="button"
            className="welcome-btn welcome-btn-guest"
            onClick={onGuestLogin}
            disabled={authBusy}
            data-testid="btn-welcome-guest"
          >
            <span className="welcome-btn-icon" aria-hidden="true">⚔️</span>
            <span>訪客登入</span>
          </button>

          {authError && (
            <div className="welcome-error" role="alert" data-testid="welcome-auth-error">
              {authError}
            </div>
          )}

          {!isOnline && !authError && (
            <div className="welcome-hint">目前為離線狀態，Google 登入需連線後使用</div>
          )}

          {isOnline && !firebaseReady && !authError && (
            <div className="welcome-hint">本機模式（尚未設定 Firebase 雲端連線）</div>
          )}

          <p className="welcome-warning" data-testid="welcome-guest-warning">
            訪客資料只存在這台裝置，不會同步，換裝置或清除瀏覽資料進度會不見
          </p>
        </div>
      </div>
    </div>
  );
}
