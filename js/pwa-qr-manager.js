// js/pwa-qr-manager.js - 一鍵安裝主畫面 (PWA) + 課堂掃碼 QR Code 智慧連結系統
(function() {
  let deferredInstallPrompt = null;
  let pendingDeepLink = null;

  // =========================================================================
  // 1. 解析 URL 課堂參數 (?school=...&class=...&unit=...&mode=...)
  // =========================================================================
  function parseClassroomDeepLink() {
    try {
      const params = new URLSearchParams(window.location.search);
      const qSchool = params.get('school') || '';
      const qClass = params.get('class') || params.get('gradeClass') || '';
      const qUnit = params.get('unit') || '';
      const qMode = params.get('mode') || '';
      if (qSchool || qClass || qUnit || qMode) {
        pendingDeepLink = { school: qSchool.trim(), gradeClass: qClass.trim(), unit: qUnit.trim(), mode: qMode.trim() };
      }
    } catch (e) {}
  }

  function applyPrefillToLoginForm() {
    const schoolEl = document.getElementById('school-select');
    const classEl = document.getElementById('class-select');
    const numEl = document.getElementById('number-input');
    const nameEl = document.getElementById('name-input');
    const rememberChk = document.getElementById('remember-student-chk');

    // 1) 恢復本機記憶的學生座號與姓名
    try {
      const saved = JSON.parse(localStorage.getItem('sf_saved_student_login') || 'null');
      if (saved) {
        if (classEl && saved.gradeClass && [...classEl.options].some(o => o.value === saved.gradeClass)) {
          classEl.value = saved.gradeClass;
        }
        if (numEl && saved.number) numEl.value = saved.number;
        if (nameEl && saved.name) nameEl.value = saved.name;
      }
    } catch (e) {}

    // 2) URL QR Code 參數優先覆蓋班級與提示橫幅
    if (pendingDeepLink) {
      if (schoolEl && pendingDeepLink.school && [...schoolEl.options].some(o => o.value === pendingDeepLink.school)) {
        schoolEl.value = pendingDeepLink.school;
      }
      if (classEl && pendingDeepLink.gradeClass && [...classEl.options].some(o => o.value === pendingDeepLink.gradeClass)) {
        classEl.value = pendingDeepLink.gradeClass;
      }
      if (pendingDeepLink.gradeClass || pendingDeepLink.unit) {
        const banner = document.getElementById('qr-classroom-banner');
        const textEl = document.getElementById('qr-classroom-banner-text');
        if (banner && textEl) {
          const parts = [];
          if (pendingDeepLink.gradeClass) parts.push(pendingDeepLink.gradeClass);
          if (pendingDeepLink.unit) parts.push(`指定任務：${pendingDeepLink.unit}`);
          textEl.textContent = `📷 已掃描上課連結（${parts.join('｜')}），請確認座號姓名後登島！`;
          banner.style.display = 'block';
        }
      }
    }

    if (rememberChk) {
      rememberChk.checked = localStorage.getItem('sf_remember_login_enabled') !== 'false';
    }
  }

  window.saveStudentLoginMemory = function(school, gradeClass, number, name) {
    const chk = document.getElementById('remember-student-chk');
    const enabled = chk ? chk.checked : true;
    localStorage.setItem('sf_remember_login_enabled', String(enabled));
    if (enabled) {
      try {
        localStorage.setItem('sf_saved_student_login', JSON.stringify({ school, gradeClass, number, name }));
      } catch (e) {}
    } else {
      localStorage.removeItem('sf_saved_student_login');
    }
  };

  window.executePendingClassroomDeepLink = function() {
    if (!pendingDeepLink || (!pendingDeepLink.unit && !pendingDeepLink.mode)) return;
    const targetUnit = pendingDeepLink.unit;
    const targetMode = pendingDeepLink.mode;
    pendingDeepLink = null; // 僅執行一次

    setTimeout(function() {
      const catalog = (typeof currentBook !== 'undefined' && currentBook && currentBook.unitCatalog) ? currentBook.unitCatalog : [];
      if (!catalog.length) return;
      const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
      const tNorm = norm(targetUnit);
      const foundUnit = catalog.find(u => norm(u.id) === tNorm || norm(u.title) === tNorm)
        || catalog.find(u => tNorm && (norm(u.title).includes(tNorm) || tNorm.includes(norm(u.title))));

      if (foundUnit && typeof window.enterWorldStation === 'function') {
        window.enterWorldStation(foundUnit.id);
        if (targetMode && typeof window.launchUnitMission === 'function') {
          setTimeout(function() {
            window.launchUnitMission(targetMode);
          }, 180);
        }
      }
    }, 350);
  };

  // =========================================================================
  // 2. PWA 一鍵安裝到主畫面（支援 Android/Chrome 原生安裝 + iOS Safari 引導）
  // =========================================================================
  function isStandaloneApp() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }

  function isIOSDevice() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  }

  function updateInstallButtonsVisibility() {
    const btns = document.querySelectorAll('.pwa-install-trigger-btn');
    const installed = isStandaloneApp();
    btns.forEach(btn => {
      btn.style.display = installed ? 'none' : 'flex';
    });
  }

  window.triggerPWAInstall = function() {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then(function(choice) {
        if (choice.outcome === 'accepted') {
          deferredInstallPrompt = null;
          updateInstallButtonsVisibility();
        }
      });
      return;
    }
    const modal = document.getElementById('pwaInstallGuideModal');
    const iosBox = document.getElementById('pwa-ios-guide');
    const androidBox = document.getElementById('pwa-android-guide');
    if (modal) {
      if (iosBox) iosBox.style.display = isIOSDevice() ? 'block' : 'none';
      if (androidBox) androidBox.style.display = isIOSDevice() ? 'none' : 'block';
      modal.style.display = 'flex';
    }
  };

  window.closePWAInstallGuideModal = function() {
    const modal = document.getElementById('pwaInstallGuideModal');
    if (modal) modal.style.display = 'none';
  };

  window.addEventListener('beforeinstallprompt', function(e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButtonsVisibility();
  });

  window.addEventListener('appinstalled', function() {
    deferredInstallPrompt = null;
    updateInstallButtonsVisibility();
  });

  // =========================================================================
  // 3. 老師端：一鍵產生「上課專屬 QR Code 投影卡」
  // =========================================================================
  window.openClassroomQRModal = function() {
    const modal = document.getElementById('classroomQRModal');
    if (!modal) return;
    const classSel = document.getElementById('qrGenClassSelect');
    if (classSel && classSel.options.length <= 1 && typeof ACTIVE_SCHOOL !== 'undefined' && Array.isArray(ACTIVE_SCHOOL.classes)) {
      classSel.innerHTML = '<option value="">-- 全部班級（學生自行選班） --</option>' +
        ACTIVE_SCHOOL.classes.map(c => `<option value="${c}">${c}</option>`).join('');
    }
    updateClassroomQRPreview();
    modal.style.display = 'flex';
  };

  window.closeClassroomQRModal = function() {
    const modal = document.getElementById('classroomQRModal');
    if (modal) modal.style.display = 'none';
  };

  window.onQRClassChange = function() {
    const classVal = document.getElementById('qrGenClassSelect')?.value || '';
    const unitSel = document.getElementById('qrGenUnitSelect');
    if (!unitSel) return;
    unitSel.innerHTML = '<option value="">-- 進入 3D 英語島主大廳（不限單元） --</option>';

    if (classVal && typeof resolveBookForStudent === 'function') {
      const schoolVal = (typeof ACTIVE_SCHOOL !== 'undefined') ? ACTIVE_SCHOOL.schoolValue : '';
      const res = resolveBookForStudent(schoolVal, classVal);
      const catalog = (res && res.ok && res.book && res.book.unitCatalog) ? res.book.unitCatalog : [];
      catalog.forEach(u => {
        const opt = document.createElement('option');
        opt.value = u.id;
        opt.textContent = `${u.badgeIcon || '🏝️'} ${u.title}`;
        unitSel.appendChild(opt);
      });
    }
    updateClassroomQRPreview();
  };

  window.updateClassroomQRPreview = function() {
    const baseUrl = window.location.href.split('?')[0].split('#')[0];
    const urlObj = new URL(baseUrl);
    const schoolVal = (typeof ACTIVE_SCHOOL !== 'undefined') ? ACTIVE_SCHOOL.schoolValue : '';
    const classVal = document.getElementById('qrGenClassSelect')?.value || '';
    const unitVal = document.getElementById('qrGenUnitSelect')?.value || '';
    const modeVal = document.getElementById('qrGenModeSelect')?.value || '';

    if (schoolVal) urlObj.searchParams.set('school', schoolVal);
    if (classVal) urlObj.searchParams.set('class', classVal);
    if (unitVal) urlObj.searchParams.set('unit', unitVal);
    if (modeVal && unitVal) urlObj.searchParams.set('mode', modeVal);

    const finalUrl = urlObj.toString();
    const urlInput = document.getElementById('qrGenResultUrl');
    const qrImg = document.getElementById('qrGenImage');
    const captionEl = document.getElementById('qrGenCaption');

    if (urlInput) urlInput.value = finalUrl;
    if (qrImg) {
      qrImg.src = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(finalUrl)}`;
    }
    if (captionEl) {
      const title = (typeof ACTIVE_SCHOOL !== 'undefined') ? ACTIVE_SCHOOL.schoolFullName : 'Super Fun 3D 英語島';
      captionEl.textContent = `${title}${classVal ? '｜' + classVal : ''}${unitVal ? '｜指定單元直達' : '｜掃碼登島上課'}`;
    }
  };

  window.copyClassroomQRUrl = function() {
    const urlInput = document.getElementById('qrGenResultUrl');
    if (!urlInput) return;
    urlInput.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(urlInput.value).then(() => alert('✅ 上課連結已複製到剪貼簿！'));
    } else {
      document.execCommand('copy');
      alert('✅ 上課連結已複製到剪貼簿！');
    }
  };

  // =========================================================================
  // 4. 註冊 Service Worker
  // =========================================================================
  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('./sw.js').catch(function(err) {
        console.warn('SW registration skipped:', err);
      });
    });
  }

  parseClassroomDeepLink();
  document.addEventListener('DOMContentLoaded', function() {
    setTimeout(applyPrefillToLoginForm, 80);
    updateInstallButtonsVisibility();
  });
})();
