// js/bgm-manager.js - 3D 英語島智慧背景音樂系統 (預設關閉，手動開啟 + 全平台教學音檔與聽力測驗自動靜音避讓)
(function() {
  const BGM_TRACKS = {
    day: 'assets/audio/bgm/bgm_day.mp3',
    night: 'assets/audio/bgm/bgm_night.mp3',
    quiz: 'assets/audio/bgm/bgm_quiz.mp3'
  };

  // 嚴格壓低背景音樂上限，確保永遠遠低於聽力音檔與外師發音（100%）
  const TARGET_VOLUMES = {
    day: 0.14,   // 3D 大廳白天 14%
    night: 0.12, // 3D 大廳夜晚 12%
    quiz: 0.05   // 測驗練習時僅保留 5% 極輕柔環境音
  };

  // 預設為關閉（true）；唯有使用者曾經手動開啟並記錄為 'false' 時才為開啟狀態
  let isMuted = localStorage.getItem('sf_bgm_muted') !== 'false';
  let currentMode = 'day'; // 'day' | 'night' | 'quiz'
  let manualDuckCount = 0;
  let activeExternalAudioSet = new Set();
  let audioUnlocked = false;
  let fadeTimer = null;

  const players = {};
  const bgmAudioElements = new Set();

  // 偵測裝置是否支援程式調整 audio.volume（iOS Safari 等行動瀏覽器不支援）
  const canAdjustVolume = (function() {
    try {
      const testAudio = new Audio();
      testAudio.volume = 0.5;
      return Math.abs(testAudio.volume - 0.5) < 0.01;
    } catch (e) {
      return false;
    }
  })();

  Object.keys(BGM_TRACKS).forEach(function(key) {
    const a = new Audio(BGM_TRACKS[key]);
    a.loop = true;
    a.volume = 0;
    a.muted = isMuted;
    a.preload = 'none'; // 預設關閉時不預先下載音檔，節省流量與記憶體
    a.dataset.isBgm = 'true';
    players[key] = a;
    bgmAudioElements.add(a);
  });

  function isAnyTeachingAudioPlaying() {
    if (manualDuckCount > 0) return true;
    if (activeExternalAudioSet.size > 0) return true;
    if ('speechSynthesis' in window && window.speechSynthesis.speaking) return true;

    // 檢查 CD 播放器主音軌
    const mainAudio = document.getElementById('main-audio');
    if (mainAudio && !mainAudio.paused && !mainAudio.ended) return true;

    // 檢查是否正在進行正式定期考（考場內全面靜音 BGM）
    const examWrapper = document.getElementById('exam-wrapper');
    if (examWrapper && examWrapper.style.display !== 'none' && examWrapper.style.display !== '') return true;

    return false;
  }

  function getDesiredVolume(trackKey) {
    if (isMuted || !audioUnlocked) return 0;
    if (trackKey !== currentMode) return 0;
    // 只要有任何聽力題目、單字發音、故事連播、CD 音檔或麥克風正在運作，BGM 立即降為 0%
    if (isAnyTeachingAudioPlaying()) return 0;
    return TARGET_VOLUMES[trackKey] || 0.12;
  }

  function startFadeLoop() {
    if (fadeTimer) return;
    fadeTimer = setInterval(function() {
      let allSettled = true;
      const duckNow = isAnyTeachingAudioPlaying();

      Object.keys(players).forEach(function(key) {
        const audio = players[key];
        const target = getDesiredVolume(key);

        // 同步原生 muted 屬性（確保手機端絕對靜音）
        audio.muted = (isMuted || target === 0);

        if (target > 0 && audio.paused && !isMuted && audioUnlocked) {
          audio.play().catch(function() {});
        }

        // 若目標為 0 且（不支援軟體音量調整 或 手動靜音），立即暫停，不等待淡出
        if (target === 0 && (!canAdjustVolume || isMuted)) {
          audio.volume = 0;
          if (!audio.paused) {
            audio.pause();
          }
          return;
        }

        // 不支援音量調整的手機裝置在播放時直接維持預設音量並結束迴圈
        if (!canAdjustVolume) {
          return;
        }

        const diff = target - audio.volume;
        // 避讓時快速淡出（0.45），恢復時柔和淡入（0.15）
        const stepFactor = duckNow ? 0.45 : 0.15;
        if (Math.abs(diff) > 0.006) {
          audio.volume = Math.max(0, Math.min(1, audio.volume + diff * stepFactor));
          allSettled = false;
        } else {
          audio.volume = target;
          if (target === 0 && !audio.paused) {
            audio.pause();
          }
        }
      });

      if (allSettled) {
        clearInterval(fadeTimer);
        fadeTimer = null;
      }
    }, 50);
  }

  function updateToggleButtonUI() {
    const btn = document.getElementById('bgm-toggle-btn');
    if (!btn) return;
    btn.textContent = isMuted ? '🔇' : '🎵';
    btn.title = isMuted ? '背景音樂：已關閉（點擊開啟）' : '背景音樂：已開啟（播放聽力時自動靜音）';
    btn.style.opacity = isMuted ? '0.65' : '1';
  }

  function injectFloatingBgmButton() {
    if (document.getElementById('bgm-toggle-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'bgm-toggle-btn';
    btn.type = 'button';
    btn.style.cssText = [
      'position: fixed;',
      'top: 66px;',
      'right: 14px;',
      'z-index: 9990;',
      'width: 38px;',
      'height: 38px;',
      'border-radius: 999px;',
      'border: 2px solid rgba(255,255,255,0.85);',
      'background: rgba(15, 23, 42, 0.78);',
      'color: #ffffff;',
      'font-size: 17px;',
      'display: flex;',
      'align-items: center;',
      'justify-content: center;',
      'cursor: pointer;',
      'box-shadow: 0 4px 12px rgba(0,0,0,0.22);',
      'backdrop-filter: blur(6px);',
      'transition: transform 0.18s ease, opacity 0.2s ease;'
    ].join('');
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      window.toggleBGM();
    });
    document.body.appendChild(btn);
    updateToggleButtonUI();
  }

  window.unlockAndStartBGM = function() {
    if (!audioUnlocked) audioUnlocked = true;
    // 若預設為靜音，解鎖互動時不啟動播放
    if (isMuted) return;
    startFadeLoop();
  };

  window.toggleBGM = function() {
    isMuted = !isMuted;
    localStorage.setItem('sf_bgm_muted', String(isMuted));
    audioUnlocked = true;

    // 切換靜音時立即強制暫停所有音軌，確保手機端零延遲關閉
    if (isMuted) {
      Object.keys(players).forEach(function(key) {
        players[key].muted = true;
        players[key].volume = 0;
        if (!players[key].paused) {
          players[key].pause();
        }
      });
    } else {
      // 使用者手動開啟時，立即啟動對應情境音軌
      Object.keys(players).forEach(function(key) {
        players[key].muted = (key !== currentMode);
      });
    }

    updateToggleButtonUI();
    startFadeLoop();
  };

  window.setBGMSceneMode = function(mode) {
    if (!BGM_TRACKS[mode] || currentMode === mode) return;
    currentMode = mode;
    if (!isMuted) {
      startFadeLoop();
    }
  };

  window.pushBGMDuck = function() {
    manualDuckCount++;
    if (!isMuted) startFadeLoop();
  };

  window.popBGMDuck = function() {
    manualDuckCount = Math.max(0, manualDuckCount - 1);
    if (!isMuted) startFadeLoop();
  };

  // 全域監聽所有非 BGM 的 HTMLAudioElement 播放事件（涵蓋聽力測驗、故事連播、定期考聽力題、CD 播放器）
  function hookGlobalAudioElements() {
    if (window.__BGM_AUDIO_PROTO_HOOKED__) return;
    window.__BGM_AUDIO_PROTO_HOOKED__ = true;

    const origPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function() {
      const el = this;
      if (!bgmAudioElements.has(el) && el.dataset.isBgm !== 'true') {
        activeExternalAudioSet.add(el);
        if (!isMuted) startFadeLoop();

        const cleanup = function() {
          activeExternalAudioSet.delete(el);
          el.removeEventListener('ended', cleanup);
          el.removeEventListener('pause', cleanup);
          el.removeEventListener('error', cleanup);
          if (!isMuted) {
            setTimeout(startFadeLoop, 250);
          }
        };
        el.addEventListener('ended', cleanup);
        el.addEventListener('pause', cleanup);
        el.addEventListener('error', cleanup);
      }
      return origPlay.apply(this, arguments);
    };
  }

  function getHubDayOrNightMode() {
    const slider = document.getElementById('day-night-slider');
    const h = slider ? parseFloat(slider.value) : (new Date().getHours() + new Date().getMinutes() / 60);
    return (h < 5.5 || h > 18.5) ? 'night' : 'day';
  }

  function hookSystemEvents() {
    // 攔截瀏覽器內建語音合成 (TTS 發音備援)
    if (typeof window.speakText === 'function' && !window.speakText.__bgmHooked) {
      const origSpeakText = window.speakText;
      window.speakText = function(text) {
        window.pushBGMDuck();
        setTimeout(window.popBGMDuck, 2600);
        return origSpeakText.apply(this, arguments);
      };
      window.speakText.__bgmHooked = true;
    }

    // 攔截口說測驗麥克風錄音
    if (typeof window.startGenericRecognition === 'function' && !window.startGenericRecognition.__bgmHooked) {
      const origRec = window.startGenericRecognition;
      window.startGenericRecognition = function(item, feedbackId, onDone) {
        window.pushBGMDuck();
        return origRec.call(this, item, feedbackId, function(passed, reason) {
          window.popBGMDuck();
          if (typeof onDone === 'function') onDone(passed, reason);
        });
      };
      window.startGenericRecognition.__bgmHooked = true;
    }

    // 進入單元關卡時切換為極低音量專注模式 (5%)
    if (typeof window.launchUnitMission === 'function' && !window.launchUnitMission.__bgmHooked) {
      const origLaunch = window.launchUnitMission;
      window.launchUnitMission = function(modeKey) {
        window.setBGMSceneMode('quiz');
        return origLaunch.apply(this, arguments);
      };
      window.launchUnitMission.__bgmHooked = true;
    }

    // 返回 3D 英語島主大廳時恢復日/夜情境配樂
    if (typeof window.renderWorldMapHub === 'function' && !window.renderWorldMapHub.__bgmHooked) {
      const origHub = window.renderWorldMapHub;
      window.renderWorldMapHub = function() {
        window.setBGMSceneMode(getHubDayOrNightMode());
        return origHub.apply(this, arguments);
      };
      window.renderWorldMapHub.__bgmHooked = true;
    }

    // 進入正式定期考時立即刷新靜音狀態
    if (typeof window.startOfficialExam === 'function' && !window.startOfficialExam.__bgmHooked) {
      const origExam = window.startOfficialExam;
      window.startOfficialExam = function() {
        if (!isMuted) setTimeout(startFadeLoop, 60);
        return origExam.apply(this, arguments);
      };
      window.startOfficialExam.__bgmHooked = true;
    }
  }

  function bindSceneObservers() {
    const slider = document.getElementById('day-night-slider');
    if (slider) {
      slider.addEventListener('input', function() {
        if (currentMode !== 'quiz') {
          window.setBGMSceneMode(getHubDayOrNightMode());
        }
      });
    }

    currentMode = getHubDayOrNightMode();

    const unlockHandler = function() {
      window.unlockAndStartBGM();
      document.removeEventListener('pointerdown', unlockHandler);
      document.removeEventListener('keydown', unlockHandler);
    };
    document.addEventListener('pointerdown', unlockHandler);
    document.addEventListener('keydown', unlockHandler);
  }

  hookGlobalAudioElements();

  document.addEventListener('DOMContentLoaded', function() {
    injectFloatingBgmButton();
    bindSceneObservers();
    setTimeout(hookSystemEvents, 500);
  });
})();