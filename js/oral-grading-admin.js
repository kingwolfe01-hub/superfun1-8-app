// js/oral-grading-admin.js
// 3D 英語島：教師端「🎧 口說錄音閱卷」＋ 連續閱卷 ＋ Gemini AI 初評 ＋ 全班成績匯出／A4 省墨總表

window.OralGradingAdmin = (function () {
  let allOralRecords = [];
  let filteredRecords = [];
  let currentFilteredIdx = -1;
  let currentRecord = null;
  let currentAudioUrl = null;
  let keyBound = false;

  const HIGHLIGHT_OPTIONS = [
    '單字發音準確',
    '字尾音(-s/-ed)清晰',
    '句型唸讀完整',
    '語速平穩流暢',
    '聲音宏亮有自信',
    '語調自然生動'
  ];

  const SUGGESTION_OPTIONS = [
    '特定單字發音待修正',
    '字尾音(-s/-ed)易漏唸',
    '有漏字或跳字情形',
    '句中停頓較多需多跟讀',
    '音量偏小建議放大聲',
    '語速偏快建議放慢'
  ];

  function safeEscape(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getTeacherPasscode() {
    return (typeof currentTeacher !== 'undefined' && currentTeacher && currentTeacher.passcode)
      ? currentTeacher.passcode : '';
  }

  function getActiveSchool() {
    return (typeof ACTIVE_SCHOOL !== 'undefined' && ACTIVE_SCHOOL && ACTIVE_SCHOOL.schoolValue)
      ? ACTIVE_SCHOOL.schoolValue : '';
  }

  function bindShortcuts() {
    if (keyBound) return;
    keyBound = true;
    document.addEventListener('keydown', (e) => {
      const modal = document.getElementById('oralGradingModal');
      if (!modal || modal.style.display === 'none' || !currentRecord) return;
      const tag = (e.target && e.target.tagName || '').toLowerCase();
      const inText = tag === 'textarea' || (tag === 'input' && e.target.type === 'text');

      if (e.code === 'Space' && !inText) {
        e.preventDefault();
        const playerEl = document.getElementById('oralModalAudioPlayer');
        if (playerEl && playerEl.src) {
          if (playerEl.paused) playerEl.play().catch(() => {});
          else playerEl.pause();
        }
      } else if (e.key === 'Enter' && !e.shiftKey && tag !== 'textarea') {
        e.preventDefault();
        saveScore(true);
      } else if (e.key === 'ArrowRight' && !inText) {
        if (currentFilteredIdx < filteredRecords.length - 1) openGradingModal(currentFilteredIdx + 1);
      } else if (e.key === 'ArrowLeft' && !inText) {
        if (currentFilteredIdx > 0) openGradingModal(currentFilteredIdx - 1);
      }
    });
  }

  function initCheckboxes() {
    const hBox = document.getElementById('oralGradeHighlightsBox');
    const sBox = document.getElementById('oralGradeSuggestionsBox');
    if (hBox && !hBox.dataset.inited) {
      hBox.dataset.inited = '1';
      hBox.innerHTML = HIGHLIGHT_OPTIONS.map(label => `
        <label class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-900 cursor-pointer">
          <input type="checkbox" class="oral-hl-chk accent-emerald-600" value="${safeEscape(label)}" />
          ${safeEscape(label)}
        </label>
      `).join('');
    }
    if (sBox && !sBox.dataset.inited) {
      sBox.dataset.inited = '1';
      sBox.innerHTML = SUGGESTION_OPTIONS.map(label => `
        <label class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-lg text-xs font-bold text-amber-900 cursor-pointer">
          <input type="checkbox" class="oral-sg-chk accent-amber-600" value="${safeEscape(label)}" />
          ${safeEscape(label)}
        </label>
      `).join('');
    }
  }

  function fetchRecords() {
    initCheckboxes();
    bindShortcuts();
    const tbody = document.getElementById('oralRecordsTbody');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 font-bold text-slate-500">⏳ 正在同步雲端口說錄音名單...</td></tr>';

    const passcode = getTeacherPasscode();
    if (!passcode) return;

    fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'getOralRecords',
        passcode: passcode,
        school: getActiveSchool()
      })
    })
      .then(r => r.json())
      .then(data => {
        if (data.status === 'success') {
          let list = data.records || [];
          if (typeof isClassAllowedForTeacher === 'function' && typeof currentTeacher !== 'undefined') {
            list = list.filter(r => isClassAllowedForTeacher(r.studentClass, currentTeacher));
          }
          allOralRecords = list;
          populateFilters();
          renderTable();
        } else {
          if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-rose-600 font-bold">❌ 讀取失敗：${safeEscape(data.message || '')}</td></tr>`;
        }
      })
      .catch(() => {
        if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-rose-600 font-bold">⚠️ 連線失敗，請檢查網路狀態</td></tr>';
      });
  }

  function populateFilters() {
    const examSel = document.getElementById('oralFilterExam');
    const clsSel = document.getElementById('oralFilterClass');

    if (examSel) {
      const prev = examSel.value;
      const exams = [...new Set(allOralRecords.map(r => r.examTitle).filter(Boolean))].sort();
      examSel.innerHTML = '<option value="ALL">全部考卷</option>' +
        exams.map(e => `<option value="${safeEscape(e)}">${safeEscape(e)}</option>`).join('');
      if (exams.includes(prev)) examSel.value = prev;
    }
    if (clsSel) {
      const prev = clsSel.value;
      const classes = [...new Set(allOralRecords.map(r => r.studentClass).filter(Boolean))].sort();
      clsSel.innerHTML = '<option value="ALL">全部班級</option>' +
        classes.map(c => `<option value="${safeEscape(c)}">${safeEscape(c)}</option>`).join('');
      if (classes.includes(prev)) clsSel.value = prev;
    }
  }

  function renderTable() {
    const examFilter = document.getElementById('oralFilterExam')?.value || 'ALL';
    const clsFilter = document.getElementById('oralFilterClass')?.value || 'ALL';
    const statusFilter = document.getElementById('oralFilterStatus')?.value || 'ALL';
    const tbody = document.getElementById('oralRecordsTbody');
    const countBadge = document.getElementById('oralRecordCountBadge');

    filteredRecords = allOralRecords.filter(r => {
      if (examFilter !== 'ALL' && r.examTitle !== examFilter) return false;
      if (clsFilter !== 'ALL' && r.studentClass !== clsFilter) return false;
      const isGraded = r.totalScore !== '' && r.totalScore !== null && r.totalScore !== undefined;
      if (statusFilter === 'ungraded' && isGraded) return false;
      if (statusFilter === 'graded' && !isGraded) return false;
      return true;
    }).sort((a, b) => {
      const c = String(a.studentClass || '').localeCompare(String(b.studentClass || ''), 'zh-Hant');
      if (c !== 0) return c;
      return (parseInt(a.studentSeat, 10) || 0) - (parseInt(b.studentSeat, 10) || 0);
    });

    if (countBadge) {
      const gradedCount = filteredRecords.filter(r => r.totalScore !== '' && r.totalScore !== null && r.totalScore !== undefined).length;
      countBadge.textContent = `共 ${filteredRecords.length} 筆（已評分 ${gradedCount} / 未評分 ${filteredRecords.length - gradedCount}）`;
    }

    if (!tbody) return;
    if (!filteredRecords.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="text-center py-6 font-bold text-slate-400">尚無符合條件的口說錄音紀錄</td></tr>';
      return;
    }

    tbody.innerHTML = filteredRecords.map((r, idx) => {
      const isGraded = r.totalScore !== '' && r.totalScore !== null && r.totalScore !== undefined;
      const badge = isGraded
        ? `<span class="inline-block bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-xs font-black">${safeEscape(r.totalScore)} 分 (${safeEscape(r.level || '')})</span>`
        : `<span class="inline-block bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-xs font-black">待評分</span>`;
      return `<tr>
        <td class="text-xs">${safeEscape(r.time)}</td>
        <td><strong>${safeEscape(r.studentClass)}</strong></td>
        <td>${safeEscape(r.studentSeat)} 號</td>
        <td><strong>${safeEscape(r.studentName)}</strong></td>
        <td class="text-xs">${safeEscape(r.examTitle)}<br><span class="text-slate-500">${safeEscape(r.questionLabel)}</span></td>
        <td>${badge}</td>
        <td>
          <div class="flex flex-wrap gap-1">
            <button type="button" onclick="window.OralGradingAdmin.openGradingModal(${idx})" class="px-2.5 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg cursor-pointer">${isGraded ? '✏️ 修改評分' : '🎧 聽音評分'}</button>
            <button type="button" onclick="window.OralGradingAdmin.deleteSingle(${idx})" class="px-2 py-1 bg-rose-100 text-rose-700 text-xs font-bold rounded-lg cursor-pointer">🗑</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  function openGradingModal(filteredIdx) {
    initCheckboxes();
    bindShortcuts();
    const rec = filteredRecords[filteredIdx];
    if (!rec) return;
    currentFilteredIdx = filteredIdx;
    currentRecord = rec;

    const modal = document.getElementById('oralGradingModal');
    if (modal) modal.style.display = 'flex';

    document.getElementById('oralModalStudentMeta').textContent = `[${filteredIdx + 1}/${filteredRecords.length}] ${rec.studentClass} ${rec.studentSeat}號 ${rec.studentName} ｜ ${rec.examTitle} (${rec.questionLabel})`;
    document.getElementById('oralModalPromptText').textContent = rec.promptText || '(無指定題目文字)';

    cleanupAudio();
    const statusEl = document.getElementById('oralModalAudioStatus');
    const playerEl = document.getElementById('oralModalAudioPlayer');
    if (statusEl) statusEl.textContent = '⏳ 正在從 Google Drive 載入學生錄音...';
    if (playerEl) { playerEl.style.display = 'none'; playerEl.src = ''; }

    const pInput = document.getElementById('oralScorePron');
    const fInput = document.getElementById('oralScoreFlue');
    const iInput = document.getElementById('oralScoreInto');
    const cInput = document.getElementById('oralGradeComment');
    const aiMsg = document.getElementById('oralAiStatusMsg');

    if (pInput) pInput.value = rec.scorePronunciation !== '' ? rec.scorePronunciation : '';
    if (fInput) fInput.value = rec.scoreFluency !== '' ? rec.scoreFluency : '';
    if (iInput) iInput.value = rec.scoreIntonation !== '' ? rec.scoreIntonation : '';
    if (cInput) cInput.value = rec.comment || '';
    if (aiMsg) aiMsg.textContent = '';

    const savedHl = String(rec.highlights || '').split(/[、,，]/).map(s => s.trim()).filter(Boolean);
    const savedSg = String(rec.suggestions || '').split(/[、,，]/).map(s => s.trim()).filter(Boolean);
    document.querySelectorAll('.oral-hl-chk').forEach(chk => { chk.checked = savedHl.includes(chk.value); });
    document.querySelectorAll('.oral-sg-chk').forEach(chk => { chk.checked = savedSg.includes(chk.value); });
    recalcTotal();

    fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'getOralAudio',
        passcode: getTeacherPasscode(),
        fileId: rec.fileId
      })
    })
      .then(r => r.json())
      .then(data => {
        if (currentRecord !== rec) return;
        if (data.status === 'success' && data.base64) {
          const byteChars = atob(data.base64);
          const byteNumbers = new Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
          const blob = new Blob([new Uint8Array(byteNumbers)], { type: data.mimeType || 'audio/mp4' });
          currentAudioUrl = URL.createObjectURL(blob);
          if (playerEl) {
            playerEl.src = currentAudioUrl;
            playerEl.style.display = 'block';
          }
          if (statusEl) statusEl.textContent = '✅ 音檔載入完成（按空白鍵可播放／暫停）：';
        } else {
          if (statusEl) statusEl.textContent = '❌ 音檔載入失敗：' + (data.message || '');
        }
      })
      .catch(() => {
        if (currentRecord === rec && statusEl) statusEl.textContent = '⚠️ 音檔連線異常，請重試。';
      });
  }

  function cleanupAudio() {
    const playerEl = document.getElementById('oralModalAudioPlayer');
    if (playerEl) {
      try { playerEl.pause(); } catch (e) {}
      playerEl.src = '';
    }
    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = null;
    }
  }

  function closeGradingModal() {
    cleanupAudio();
    const modal = document.getElementById('oralGradingModal');
    if (modal) modal.style.display = 'none';
    currentRecord = null;
    currentFilteredIdx = -1;
  }

  function recalcTotal() {
    const p = Math.min(40, Math.max(0, Number(document.getElementById('oralScorePron')?.value || 0)));
    const f = Math.min(30, Math.max(0, Number(document.getElementById('oralScoreFlue')?.value || 0)));
    const iScore = Math.min(30, Math.max(0, Number(document.getElementById('oralScoreInto')?.value || 0)));
    const total = p + f + iScore;

    let level = '需複習加強';
    if (total >= 90) level = '精熟優異';
    else if (total >= 70) level = '達標通過';

    const totalEl = document.getElementById('oralModalTotalScore');
    const levelEl = document.getElementById('oralModalLevelBadge');
    if (totalEl) totalEl.textContent = `${total} 分`;
    if (levelEl) {
      levelEl.textContent = level;
      levelEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-black ' +
        (total >= 90 ? 'bg-emerald-100 text-emerald-800' : (total >= 70 ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'));
    }
    return { p, f, iScore, total, level };
  }

  function runAiGrade() {
    if (!currentRecord) return;
    const btn = document.getElementById('oralAiGradeBtn');
    const msg = document.getElementById('oralAiStatusMsg');
    if (btn) btn.disabled = true;
    if (msg) {
      msg.className = 'text-xs font-bold text-indigo-700 mt-1';
      msg.textContent = '✨ Gemini AI 正在聆聽學生錄音並產生初評，請稍候...';
    }

    const targetRec = currentRecord;
    fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'aiGradeOralAudio',
        passcode: getTeacherPasscode(),
        fileId: targetRec.fileId,
        promptText: targetRec.promptText || '',
        studentName: targetRec.studentName || ''
      })
    })
      .then(r => r.json())
      .then(data => {
        if (currentRecord !== targetRec) return;
        if (data.status === 'success' && data.aiResult) {
          const ai = data.aiResult;
          const pInput = document.getElementById('oralScorePron');
          const fInput = document.getElementById('oralScoreFlue');
          const iInput = document.getElementById('oralScoreInto');
          const cInput = document.getElementById('oralGradeComment');

          if (pInput) pInput.value = Number(ai.scorePronunciation || 0);
          if (fInput) fInput.value = Number(ai.scoreFluency || 0);
          if (iInput) iInput.value = Number(ai.scoreIntonation || 0);
          if (cInput) cInput.value = String(ai.comment || '');

          const hlArr = Array.isArray(ai.highlights) ? ai.highlights : [];
          const sgArr = Array.isArray(ai.suggestions) ? ai.suggestions : [];
          document.querySelectorAll('.oral-hl-chk').forEach(chk => { chk.checked = hlArr.includes(chk.value); });
          document.querySelectorAll('.oral-sg-chk').forEach(chk => { chk.checked = sgArr.includes(chk.value); });
          recalcTotal();

          if (msg) {
            msg.className = 'text-xs font-bold text-emerald-700 mt-1';
            msg.textContent = '✅ AI 初評完成！確認或微調後按 Enter 即可儲存並跳下一筆。';
          }
        } else {
          if (msg) {
            msg.className = 'text-xs font-bold text-rose-600 mt-1';
            msg.textContent = '❌ AI 初評失敗：' + (data.message || '請確認 GEMINI_API_KEY 與網路狀態');
          }
        }
      })
      .catch(() => {
        if (msg) {
          msg.className = 'text-xs font-bold text-rose-600 mt-1';
          msg.textContent = '⚠️ AI 連線逾時或失敗，請稍後重試。';
        }
      })
      .finally(() => {
        if (btn) btn.disabled = false;
      });
  }

  function saveScore(goNext) {
    if (!currentRecord) return;
    const { p, f, iScore, total, level } = recalcTotal();
    const highlights = Array.from(document.querySelectorAll('.oral-hl-chk:checked')).map(c => c.value).join('、');
    const suggestions = Array.from(document.querySelectorAll('.oral-sg-chk:checked')).map(c => c.value).join('、');
    const comment = (document.getElementById('oralGradeComment')?.value || '').trim();
    const btn1 = document.getElementById('oralSaveScoreBtn');
    const btn2 = document.getElementById('oralSaveAndNextBtn');
    if (btn1) btn1.disabled = true;
    if (btn2) btn2.disabled = true;

    const targetRec = currentRecord;
    const prevIdx = currentFilteredIdx;

    fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'saveOralScore',
        passcode: getTeacherPasscode(),
        fileId: targetRec.fileId,
        scorePronunciation: p,
        scoreFluency: f,
        scoreIntonation: iScore,
        level: level,
        highlights: highlights,
        suggestions: suggestions,
        comment: comment
      })
    })
      .then(r => r.json())
      .then(data => {
        if (data.status === 'success') {
          targetRec.scorePronunciation = p;
          targetRec.scoreFluency = f;
          targetRec.scoreIntonation = iScore;
          targetRec.totalScore = total;
          targetRec.level = level;
          targetRec.highlights = highlights;
          targetRec.suggestions = suggestions;
          targetRec.comment = comment;
          targetRec.gradedTime = data.gradedTime || '';
          renderTable();

          if (goNext) {
            if (prevIdx + 1 < filteredRecords.length) {
              openGradingModal(prevIdx + 1);
            } else {
              alert('🎉 已完成本頁最後一筆評分！');
              closeGradingModal();
            }
          } else {
            alert(`✅ 已儲存「${targetRec.studentName}」評分：${total} 分（${level}）`);
            closeGradingModal();
          }
        } else {
          alert('❌ 儲存失敗：' + (data.message || ''));
        }
      })
      .catch(() => alert('⚠️ 連線失敗，請稍後重試。'))
      .finally(() => {
        if (btn1) btn1.disabled = false;
        if (btn2) btn2.disabled = false;
      });
  }

  function exportClassExcel() {
    if (!filteredRecords.length) {
      alert('目前清單沒有可匯出的成績資料！');
      return;
    }
    if (typeof XLSX === 'undefined') {
      alert('Excel 匯出元件尚未載入，請確認 index.html 已載入 SheetJS (xlsx.full.min.js) 並重新整理網頁。');
      return;
    }

    const school = getActiveSchool();
    const examFilter = document.getElementById('oralFilterExam')?.value || 'ALL';
    const clsFilter = document.getElementById('oralFilterClass')?.value || 'ALL';
    const todayStr = new Date().toISOString().slice(0, 10);

    // ===== 分頁 1：口說成績總表 =====
    const aoa = [
      [`${school} 英語口說評量成績總表`],
      [`考卷：${examFilter === 'ALL' ? '全部考卷' : examFilter}`, '', `班級：${clsFilter === 'ALL' ? '全部班級' : clsFilter}`, '', `匯出日期：${todayStr}`],
      [],
      ['考卷名稱', '班級', '座號', '姓名', '題目範圍', '發音(40)', '流暢(30)', '語調(30)', '總分(100)', '等級', '表現亮點', '建議加強', '老師評語', '批改時間']
    ];

    filteredRecords.forEach((r, idx) => {
      const excelRowNum = 5 + idx;
      const isGraded = r.totalScore !== '' && r.totalScore !== null && r.totalScore !== undefined;
      const pVal = isGraded ? Number(r.scorePronunciation || 0) : '';
      const fVal = isGraded ? Number(r.scoreFluency || 0) : '';
      const iVal = isGraded ? Number(r.scoreIntonation || 0) : '';
      const totalCell = isGraded ? { t: 'n', f: `SUM(F${excelRowNum}:H${excelRowNum})`, v: Number(r.totalScore || 0) } : '';

      aoa.push([
        r.examTitle || '',
        r.studentClass || '',
        r.studentSeat || '',
        r.studentName || '',
        r.questionLabel || '',
        pVal,
        fVal,
        iVal,
        totalCell,
        isGraded ? (r.level || '') : '待評分',
        r.highlights || '',
        r.suggestions || '',
        r.comment || '',
        r.gradedTime || ''
      ]);
    });

    const ws1 = XLSX.utils.aoa_to_sheet(aoa);
    ws1['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 13 } }];
    ws1['!cols'] = [
      { wch: 24 }, // 考卷名稱
      { wch: 11 }, // 班級
      { wch: 6 },  // 座號
      { wch: 10 }, // 姓名
      { wch: 12 }, // 題目範圍
      { wch: 10 }, // 發音
      { wch: 10 }, // 流暢
      { wch: 10 }, // 語調
      { wch: 11 }, // 總分
      { wch: 11 }, // 等級
      { wch: 24 }, // 表現亮點
      { wch: 24 }, // 建議加強
      { wch: 36 }, // 老師評語
      { wch: 19 }  // 批改時間
    ];

    // ===== 分頁 2：班級統計摘要 =====
    const graded = filteredRecords.filter(r => r.totalScore !== '' && r.totalScore !== null && r.totalScore !== undefined);
    const totalCount = filteredRecords.length;
    const gradedCount = graded.length;
    const scores = graded.map(r => Number(r.totalScore || 0));
    const avgScore = gradedCount ? Number((scores.reduce((a, b) => a + b, 0) / gradedCount).toFixed(1)) : 0;
    const maxScore = gradedCount ? Math.max(...scores) : 0;
    const minScore = gradedCount ? Math.min(...scores) : 0;
    const passCount = graded.filter(r => Number(r.totalScore || 0) >= 60).length;
    const passRate = gradedCount ? `${((passCount / gradedCount) * 100).toFixed(1)}%` : '-';
    const lvlExcellent = graded.filter(r => Number(r.totalScore || 0) >= 90).length;
    const lvlPass = graded.filter(r => Number(r.totalScore || 0) >= 70 && Number(r.totalScore || 0) < 90).length;
    const lvlNeedHelp = graded.filter(r => Number(r.totalScore || 0) < 70).length;

    const summaryAoa = [
      [`${school} 英語口說評量 — 班級統計摘要`],
      [],
      ['統計項目', '數值 / 說明'],
      ['考卷範圍', examFilter === 'ALL' ? '全部考卷' : examFilter],
      ['班級範圍', clsFilter === 'ALL' ? '全部班級' : clsFilter],
      ['總紀錄人數', totalCount],
      ['已完成評分人數', gradedCount],
      ['待評分人數', totalCount - gradedCount],
      ['全班平均總分', gradedCount ? avgScore : '-'],
      ['最高分', gradedCount ? maxScore : '-'],
      ['最低分', gradedCount ? minScore : '-'],
      ['及格率 (60分以上)', passRate],
      [],
      ['評量等級分布', '人數'],
      ['精熟優異 (90分以上)', lvlExcellent],
      ['達標通過 (70~89分)', lvlPass],
      ['需複習加強 (未滿70分)', lvlNeedHelp]
    ];

    const ws2 = XLSX.utils.aoa_to_sheet(summaryAoa);
    ws2['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
    ws2['!cols'] = [{ wch: 24 }, { wch: 26 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws1, '口說成績總表');
    XLSX.utils.book_append_sheet(wb, ws2, '班級統計摘要');
    XLSX.writeFile(wb, `${school}_口說總成績_${todayStr}.xlsx`);
  }

  function printClassSummaryReport() {
    if (!filteredRecords.length) {
      alert('目前清單沒有可列印的成績資料！');
      return;
    }
    const school = getActiveSchool();
    const examFilter = document.getElementById('oralFilterExam')?.value || 'ALL';
    const clsFilter = document.getElementById('oralFilterClass')?.value || 'ALL';
    const graded = filteredRecords.filter(r => r.totalScore !== '' && r.totalScore !== null && r.totalScore !== undefined);
    const avg = graded.length ? (graded.reduce((s, r) => s + Number(r.totalScore || 0), 0) / graded.length).toFixed(1) : '-';
    const passCount = graded.filter(r => Number(r.totalScore || 0) >= 60).length;
    const passRate = graded.length ? ((passCount / graded.length) * 100).toFixed(1) + '%' : '-';

    const rowsHtml = filteredRecords.map(r => {
      const isGraded = r.totalScore !== '' && r.totalScore !== null && r.totalScore !== undefined;
      return `<tr>
        <td>${safeEscape(r.studentClass)}</td>
        <td>${safeEscape(r.studentSeat)}</td>
        <td>${safeEscape(r.studentName)}</td>
        <td>${isGraded ? safeEscape(r.scorePronunciation) : '-'}</td>
        <td>${isGraded ? safeEscape(r.scoreFluency) : '-'}</td>
        <td>${isGraded ? safeEscape(r.scoreIntonation) : '-'}</td>
        <td><strong>${isGraded ? safeEscape(r.totalScore) : '待評'}</strong></td>
        <td>${isGraded ? safeEscape(r.level) : '-'}</td>
        <td style="text-align:left;">${safeEscape(r.comment || '')}</td>
      </tr>`;
    }).join('');

    const win = window.open('', '_blank');
    if (!win) { alert('請允許瀏覽器開啟彈出視窗以列印總表。'); return; }
    win.document.write(`<!DOCTYPE html>
<html lang="zh-TW">
<head>
<meta charset="UTF-8" />
<title>全班英語口說成績總表</title>
<style>
  @page { size: A4 portrait; margin: 12mm; }
  body { font-family: "Century Gothic", "Noto Sans TC", "Microsoft JhengHei", sans-serif; color: #000; background: #fff; margin: 0; }
  h1 { font-size: 18pt; text-align: center; margin: 0 0 6px; border-bottom: 2px solid #000; padding-bottom: 6px; }
  .meta { display: flex; justify-content: space-between; font-size: 10pt; margin: 8px 0 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  th, td { border: 1px solid #000; padding: 5px 6px; text-align: center; }
  th { font-weight: bold; }
  .sign { display: flex; justify-content: space-between; margin-top: 22px; font-size: 10.5pt; }
  .print-btn { margin: 10px auto; display: block; padding: 8px 20px; border: 1.5px solid #000; background: #fff; cursor: pointer; font-weight: bold; }
  @media print { .print-btn { display: none; } }
</style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">🖨️ 列印全班 A4 省墨總表</button>
  <h1>${safeEscape(school)} 英語口說評量成績總表</h1>
  <div class="meta">
    <span><strong>考卷：</strong>${safeEscape(examFilter === 'ALL' ? '全部考卷' : examFilter)}　<strong>班級：</strong>${safeEscape(clsFilter === 'ALL' ? '全部班級' : clsFilter)}</span>
    <span><strong>已評：</strong>${graded.length}/${filteredRecords.length} 人　<strong>平均：</strong>${avg} 分　<strong>及格率：</strong>${passRate}</span>
  </div>
  <table>
    <thead>
      <tr>
        <th>班級</th><th>座號</th><th>姓名</th>
        <th>發音(40)</th><th>流暢(30)</th><th>語調(30)</th>
        <th>總分</th><th>等級</th><th>老師評語</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sign">
    <span>任課老師簽章：____________________</span>
    <span>教務處／核章：____________________</span>
  </div>
</body>
</html>`);
    win.document.close();
  }

  function printCurrentReport() {
    if (!currentRecord) return;
    const { p, f, iScore, total, level } = recalcTotal();
    const highlights = Array.from(document.querySelectorAll('.oral-hl-chk:checked')).map(c => c.value).join('、') || '無';
    const suggestions = Array.from(document.querySelectorAll('.oral-sg-chk:checked')).map(c => c.value).join('、') || '無';
    const comment = (document.getElementById('oralGradeComment')?.value || '').trim() || '繼續保持！';
    const school = currentRecord.school || getActiveSchool();

    const win = window.open('', '_blank');
    if (!win) { alert('請允許瀏覽器開啟彈出視窗以列印評量單。'); return; }
    win.document.write(`<!DOCTYPE html>
<html lang="zh-TW">
<head>
<meta charset="UTF-8" />
<title>英語口說評量單 - ${safeEscape(currentRecord.studentName)}</title>
<style>
  @page { size: A4 portrait; margin: 15mm; }
  body { font-family: "Century Gothic", "Noto Sans TC", "Microsoft JhengHei", sans-serif; color: #000; background: #fff; margin: 0; }
  .sheet { border: 2px solid #000; padding: 18px 22px; }
  h1 { font-size: 20pt; text-align: center; margin: 0 0 6px; border-bottom: 2px solid #000; padding-bottom: 8px; }
  .meta { display: flex; justify-content: space-between; font-size: 11pt; margin: 10px 0 14px; border-bottom: 1px solid #000; padding-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 11pt; }
  th, td { border: 1px solid #000; padding: 8px 10px; text-align: center; }
  .box { border: 1px solid #000; padding: 10px 12px; margin-top: 10px; font-size: 11pt; line-height: 1.6; white-space: pre-wrap; }
  .sign-row { display: flex; justify-content: space-between; margin-top: 28px; font-size: 11pt; }
  .print-btn { margin: 12px auto; display: block; padding: 8px 20px; border: 1.5px solid #000; background: #fff; cursor: pointer; font-weight: bold; }
  @media print { .print-btn { display: none; } }
</style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">🖨️ 列印 A4 省墨評量單</button>
  <div class="sheet">
    <h1>${safeEscape(school)} 英語口說評量單</h1>
    <div class="meta">
      <span><strong>考卷：</strong>${safeEscape(currentRecord.examTitle)} (${safeEscape(currentRecord.questionLabel)})</span>
      <span><strong>班級：</strong>${safeEscape(currentRecord.studentClass)}　<strong>座號：</strong>${safeEscape(currentRecord.studentSeat)}　<strong>姓名：</strong>${safeEscape(currentRecord.studentName)}</span>
    </div>
    <div class="box"><strong>評量題目：</strong>\n${safeEscape(currentRecord.promptText || '-')}</div>
    <table>
      <thead>
        <tr>
          <th>發音準確度 (40)</th><th>句型與流暢度 (30)</th><th>音量與語調 (30)</th>
          <th>總分 (100)</th><th>評量等級</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>${p}</td><td>${f}</td><td>${iScore}</td><td><strong>${total}</strong></td><td><strong>${safeEscape(level)}</strong></td></tr>
      </tbody>
    </table>
    <div class="box">
      <div><strong>表現亮點：</strong>${safeEscape(highlights)}</div>
      <div><strong>建議加強：</strong>${safeEscape(suggestions)}</div>
      <div style="margin-top:6px;"><strong>老師評語與回饋：</strong>${safeEscape(comment)}</div>
    </div>
    <div class="sign-row">
      <span>任課老師簽章：____________________</span>
      <span>家長簽名：____________________</span>
    </div>
  </div>
</body>
</html>`);
    win.document.close();
  }

  function deleteSingle(filteredIdx) {
    const rec = filteredRecords[filteredIdx];
    if (!rec) return;
    if (!confirm(`確定要刪除「${rec.studentClass} ${rec.studentSeat}號 ${rec.studentName} (${rec.questionLabel})」的錄音紀錄嗎？\n（雲端音檔將移至垃圾桶，30 天內可復原）`)) return;

    fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'deleteOralRecords',
        passcode: getTeacherPasscode(),
        mode: 'single',
        fileId: rec.fileId
      })
    })
      .then(r => r.json())
      .then(data => {
        alert(data.message || '已刪除');
        fetchRecords();
      })
      .catch(() => alert('⚠️ 刪除失敗，請稍後重試。'));
  }

  function deleteBatch() {
    const examVal = document.getElementById('oralFilterExam')?.value || 'ALL';
    const clsVal = document.getElementById('oralFilterClass')?.value || 'ALL';
    const examTitle = examVal === 'ALL' ? '' : examVal;
    const gradeClass = clsVal === 'ALL' ? '' : clsVal;

    const targetDesc = `${examTitle || '全部考卷'} / ${gradeClass || '全部班級'}`;
    if (!confirm(`⚠️ 確定要批次刪除「${targetDesc}」的舊錄音紀錄嗎？\n（雲端音檔將移至 Google Drive 垃圾桶，30 天內可復原）`)) return;

    fetch(GOOGLE_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'deleteOralRecords',
        passcode: getTeacherPasscode(),
        mode: 'batch',
        school: getActiveSchool(),
        examTitle: examTitle,
        gradeClass: gradeClass
      })
    })
      .then(r => r.json())
      .then(data => {
        alert(data.message || '批次清理完成');
        fetchRecords();
      })
      .catch(() => alert('⚠️ 批次清理失敗，請稍後重試。'));
  }


  async function batchAiGrade() {
    const targets = filteredRecords.filter(r => r.totalScore === '' || r.totalScore === null || r.totalScore === undefined);
    if (!targets.length) {
      alert('目前清單中沒有「待評分」的錄音紀錄！');
      return;
    }
    if (!confirm(`確定要對目前清單中的 ${targets.length} 筆「待評分」錄音執行 Gemini AI 批次初評並自動存檔嗎？\n（完成後老師仍可隨時點開微調分數與評語）`)) return;

    const btn = document.getElementById('oralBatchAiBtn');
    const progWrap = document.getElementById('oralBatchAiProgressWrap');
    const progBar = document.getElementById('oralBatchAiProgressBar');
    const progText = document.getElementById('oralBatchAiProgressText');
    if (btn) btn.disabled = true;
    if (progWrap) progWrap.style.display = 'block';

    let okCount = 0;
    let failCount = 0;
    for (let i = 0; i < targets.length; i++) {
      const rec = targets[i];
      if (progText) progText.textContent = `🤖 AI 批次初評中：${i + 1} / ${targets.length}（${rec.studentClass} ${rec.studentSeat}號 ${rec.studentName}）`;
      if (progBar) progBar.style.width = `${Math.round(((i) / targets.length) * 100)}%`;

      try {
        const resAi = await fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'aiGradeOralAudio',
            passcode: getTeacherPasscode(),
            fileId: rec.fileId,
            promptText: rec.promptText || '',
            studentName: rec.studentName || ''
          })
        });
        const aiData = await resAi.json();
        if (aiData.status !== 'success' || !aiData.aiResult) throw new Error(aiData.message || 'AI 回應失敗');

        const ai = aiData.aiResult;
        const p = Math.min(40, Math.max(0, Number(ai.scorePronunciation || 0)));
        const f = Math.min(30, Math.max(0, Number(ai.scoreFluency || 0)));
        const iScore = Math.min(30, Math.max(0, Number(ai.scoreIntonation || 0)));
        const total = p + f + iScore;
        const level = total >= 90 ? '精熟優異' : (total >= 70 ? '達標通過' : '需複習加強');
        const highlights = (Array.isArray(ai.highlights) ? ai.highlights : []).join('、');
        const suggestions = (Array.isArray(ai.suggestions) ? ai.suggestions : []).join('、');
        const comment = String(ai.comment || '').trim();

        const resSave = await fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'saveOralScore',
            passcode: getTeacherPasscode(),
            fileId: rec.fileId,
            scorePronunciation: p,
            scoreFluency: f,
            scoreIntonation: iScore,
            level: level,
            highlights: highlights,
            suggestions: suggestions,
            comment: comment
          })
        });
        const saveData = await resSave.json();
        if (saveData.status === 'success') {
          rec.scorePronunciation = p;
          rec.scoreFluency = f;
          rec.scoreIntonation = iScore;
          rec.totalScore = total;
          rec.level = level;
          rec.highlights = highlights;
          rec.suggestions = suggestions;
          rec.comment = comment;
          rec.gradedTime = saveData.gradedTime || '';
          okCount++;
        } else {
          failCount++;
        }
      } catch (err) {
        failCount++;
      }
      renderTable();
      if (progBar) progBar.style.width = `${Math.round(((i + 1) / targets.length) * 100)}%`;
    }

    if (progText) progText.textContent = `✅ 批次初評完成！成功 ${okCount} 筆，失敗 ${failCount} 筆。`;
    if (btn) btn.disabled = false;
  }

  return {
    fetchRecords,
    batchAiGrade,
    renderTable,
    openGradingModal,
    closeGradingModal,
    recalcTotal,
    runAiGrade,
    saveScore,
    exportClassExcel,
    exportClassCsv: exportClassExcel,
    printClassSummaryReport,
    printCurrentReport,
    deleteSingle,
    deleteBatch
  };
})();
