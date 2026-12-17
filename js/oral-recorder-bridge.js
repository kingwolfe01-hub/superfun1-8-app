// js/oral-recorder-bridge.js
// 3D 英語島：學生端「整卷一檔」單頁提詞機錄音引擎（含 3-2-1 倒數、自動停止、即時音量條、三態主按鈕）

window.OralRecorderBridge = (function () {
  let mediaRecorder = null;
  let activeStream = null;
  let audioCtx = null;
  let analyser = null;
  let micAnimId = null;
  let audioChunks = [];
  let recordedBlob = null;
  let recordedUrl = null;
  let recordedMimeType = 'audio/mp4';
  let isRecording = false;
  let isUploading = false;
  let isCancelling = false;
  let countdownTimer = null;
  let recordTimer = null;
  let elapsedSec = 0;

  const previewAudio = new Audio();
  previewAudio.setAttribute('playsinline', '');

  let currentContext = {
    examId: '',
    examTitle: '英語口說評量',
    questionLabel: '整卷口說',
    promptText: '',
    maxDurationSec: 60,
    onUploaded: null
  };

  function releaseStream() {
    if (micAnimId) {
      cancelAnimationFrame(micAnimId);
      micAnimId = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch (e) {}
      audioCtx = null;
      analyser = null;
    }
    if (activeStream) {
      try { activeStream.getTracks().forEach(t => t.stop()); } catch (e) {}
      activeStream = null;
    }
  }

  function clearTimers() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (recordTimer) { clearInterval(recordTimer); recordTimer = null; }
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function startLevelMeter(stream, barElId) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
      const source = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        if (!analyser) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const pct = Math.min(100, Math.round((avg / 90) * 100));
        const barEl = document.getElementById(barElId);
        if (barEl) barEl.style.width = `${pct}%`;
        micAnimId = requestAnimationFrame(draw);
      };
      draw();
    } catch (e) {}
  }

  function reset(context) {
    stopAll();
    currentContext = Object.assign({
      examId: '',
      examTitle: '英語口說評量',
      questionLabel: '整卷口說',
      promptText: '',
      maxDurationSec: 60,
      onUploaded: null
    }, context || {});

    recordedBlob = null;
    elapsedSec = 0;
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      recordedUrl = null;
    }

    const recBtn = document.getElementById('oral-rec-btn');
    const playBtn = document.getElementById('oral-play-btn');
    const uploadBtn = document.getElementById('oral-upload-btn');
    const statusEl = document.getElementById('oral-rec-status');
    const timerEl = document.getElementById('oral-timer-text');
    const meterWrap = document.getElementById('oral-meter-wrap');
    const meterBar = document.getElementById('oral-meter-bar');
    const nextLineBtn = document.getElementById('oral-next-line-btn');

    if (recBtn) {
      recBtn.disabled = false;
      recBtn.textContent = '🎙️ 準備好了！開始錄音';
      recBtn.style.background = 'linear-gradient(135deg,#ef4444 0%,#dc2626 100%)';
    }
    if (playBtn) { playBtn.disabled = true; playBtn.style.display = 'none'; }
    if (uploadBtn) {
      uploadBtn.disabled = true;
      uploadBtn.style.display = 'none';
      uploadBtn.textContent = '☁️ 送出交卷';
    }
    if (nextLineBtn) nextLineBtn.style.display = 'none';
    if (meterWrap) meterWrap.style.display = 'none';
    if (meterBar) meterBar.style.width = '0%';
    if (timerEl) timerEl.textContent = `00:00 / ${formatSec(currentContext.maxDurationSec)}`;
    if (statusEl) {
      statusEl.style.color = '#475569';
      statusEl.textContent = `按下紅色按鈕倒數 3 秒後開始錄音（限時 ${currentContext.maxDurationSec} 秒）`;
    }
  }

  function stopAll() {
    clearTimers();
    try {
      previewAudio.pause();
      previewAudio.currentTime = 0;
    } catch (e) {}

    if (mediaRecorder && isRecording) {
      isCancelling = true;
      isRecording = false;
      try { mediaRecorder.stop(); } catch (e) { isCancelling = false; }
    }
    releaseStream();
  }

  async function toggleRecording() {
    if (isUploading) return;
    const recBtn = document.getElementById('oral-rec-btn');
    const playBtn = document.getElementById('oral-play-btn');
    const uploadBtn = document.getElementById('oral-upload-btn');
    const statusEl = document.getElementById('oral-rec-status');
    const timerEl = document.getElementById('oral-timer-text');
    const meterWrap = document.getElementById('oral-meter-wrap');
    const nextLineBtn = document.getElementById('oral-next-line-btn');
    const overlay = document.getElementById('exam-countdown-overlay');
    const countNum = document.getElementById('exam-countdown-number');
    const countText = document.getElementById('exam-countdown-text');

    if (!isRecording) {
      try {
        if (typeof stopExamPlaybackAudio === 'function') stopExamPlaybackAudio();
        previewAudio.pause();
        isCancelling = false;
        clearTimers();

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        activeStream = stream;

        // 3-2-1 儀式感倒數
        let count = 3;
        if (overlay) overlay.style.display = 'flex';
        if (countNum) countNum.textContent = count;
        if (countText) countText.textContent = '請預備，即將開始整卷錄音...';
        if (typeof playTone === 'function') playTone(523.25, 'sine', 0.12);
        if (recBtn) recBtn.disabled = true;

        countdownTimer = setInterval(() => {
          count--;
          if (count > 0) {
            if (countNum) countNum.textContent = count;
            if (typeof playTone === 'function') playTone(523.25, 'sine', 0.12);
          } else {
            clearInterval(countdownTimer);
            countdownTimer = null;
            if (overlay) overlay.style.display = 'none';
            if (typeof playTone === 'function') playTone(880, 'sine', 0.22);
            beginMediaRecording(stream);
          }
        }, 700);
      } catch (err) {
        releaseStream();
        if (statusEl) {
          statusEl.style.color = '#dc2626';
          statusEl.textContent = '❌ 無法存取麥克風，請確認網址為 HTTPS 且已允許麥克風權限。';
        }
        if (recBtn) recBtn.disabled = false;
      }
    } else {
      finishRecording();
    }
  }

  function beginMediaRecording(stream) {
    const recBtn = document.getElementById('oral-rec-btn');
    const playBtn = document.getElementById('oral-play-btn');
    const uploadBtn = document.getElementById('oral-upload-btn');
    const statusEl = document.getElementById('oral-rec-status');
    const timerEl = document.getElementById('oral-timer-text');
    const meterWrap = document.getElementById('oral-meter-wrap');
    const nextLineBtn = document.getElementById('oral-next-line-btn');

    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    elapsedSec = 0;

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      clearTimers();
      releaseStream();
      if (isCancelling) {
        isCancelling = false;
        return;
      }
      recordedMimeType = mediaRecorder.mimeType || (audioChunks[0] && audioChunks[0].type) || 'audio/mp4';
      recordedBlob = new Blob(audioChunks, { type: recordedMimeType });
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      recordedUrl = URL.createObjectURL(recordedBlob);

      if (meterWrap) meterWrap.style.display = 'none';
      if (nextLineBtn) nextLineBtn.style.display = 'none';
      if (playBtn) { playBtn.disabled = false; playBtn.style.display = 'inline-flex'; }
      if (uploadBtn) {
        uploadBtn.disabled = false;
        uploadBtn.style.display = 'inline-flex';
        uploadBtn.textContent = '☁️ 送出交卷';
      }
      if (recBtn) {
        recBtn.disabled = false;
        recBtn.textContent = '🔄 重錄整卷';
        recBtn.style.background = 'linear-gradient(135deg,#f59e0b 0%,#d97706 100%)';
      }
      if (statusEl) {
        statusEl.style.color = '#0369a1';
        statusEl.textContent = `✅ 錄音完成（共 ${formatSec(elapsedSec)}）！可先「試聽」確認，再按藍色「送出交卷」。`;
      }
    };

    mediaRecorder.start();
    isRecording = true;
    startLevelMeter(stream, 'oral-meter-bar');
    if (meterWrap) meterWrap.style.display = 'block';
    if (nextLineBtn) nextLineBtn.style.display = 'inline-flex';
    if (playBtn) playBtn.style.display = 'none';
    if (uploadBtn) uploadBtn.style.display = 'none';
    if (recBtn) {
      recBtn.disabled = false;
      recBtn.textContent = '⏹️ 全部唸完了！停止錄音';
      recBtn.style.background = 'linear-gradient(135deg,#0f172a 0%,#334155 100%)';
    }
    if (statusEl) {
      statusEl.style.color = '#dc2626';
      statusEl.textContent = '🎙️ 正在錄音中... 請依序大聲朗讀上方句子！';
    }

    const maxSec = Number(currentContext.maxDurationSec || 60);
    if (timerEl) timerEl.textContent = `00:00 / ${formatSec(maxSec)}`;
    recordTimer = setInterval(() => {
      elapsedSec++;
      if (timerEl) timerEl.textContent = `${formatSec(elapsedSec)} / ${formatSec(maxSec)}`;
      if (elapsedSec >= maxSec) {
        finishRecording();
      }
    }, 1000);
  }

  function finishRecording() {
    if (!isRecording) return;
    isRecording = false;
    clearTimers();
    try { mediaRecorder.stop(); } catch (e) { releaseStream(); }
  }

  function playRecording() {
    if (!recordedUrl) return;
    if (typeof stopExamPlaybackAudio === 'function') stopExamPlaybackAudio();
    previewAudio.src = recordedUrl;
    previewAudio.currentTime = 0;
    previewAudio.play().catch(() => {});
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve((reader.result || '').split(',')[1] || '');
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function uploadRecording() {
    if (!recordedBlob || isUploading) return;
    const student = (typeof loggedInStudent !== 'undefined' && loggedInStudent) ? loggedInStudent : {};
    const schoolName = student.school || (typeof ACTIVE_SCHOOL !== 'undefined' ? ACTIVE_SCHOOL.schoolValue : '預設學校');

    const recBtn = document.getElementById('oral-rec-btn');
    const playBtn = document.getElementById('oral-play-btn');
    const uploadBtn = document.getElementById('oral-upload-btn');
    const statusEl = document.getElementById('oral-rec-status');

    isUploading = true;
    if (recBtn) recBtn.disabled = true;
    if (playBtn) playBtn.disabled = true;
    if (uploadBtn) {
      uploadBtn.disabled = true;
      uploadBtn.textContent = '⏳ 雲端上傳中...';
    }
    if (statusEl) {
      statusEl.style.color = '#2563eb';
      statusEl.textContent = '⏳ 正在將整卷錄音傳送至老師的雲端硬碟，請稍候...';
    }

    try {
      const base64Audio = await blobToBase64(recordedBlob);
      const res = await fetch(GOOGLE_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'uploadOralAudio',
          school: schoolName,
          gradeClass: student.gradeClass || '',
          number: student.number || '',
          name: student.name || '',
          examId: currentContext.examId,
          examTitle: currentContext.examTitle,
          questionLabel: currentContext.questionLabel || '整卷口說',
          promptText: currentContext.promptText,
          mimeType: recordedMimeType,
          audioBase64: base64Audio
        })
      });
      const result = await res.json();
      if (result.status !== 'success') throw new Error(result.message || '上傳失敗');

      if (statusEl) {
        statusEl.style.color = '#15803d';
        statusEl.textContent = '🎉 整卷錄音交卷成功！';
      }
      if (typeof currentContext.onUploaded === 'function') {
        const cb = currentContext.onUploaded;
        setTimeout(() => cb(result), 500);
      }
    } catch (err) {
      if (statusEl) {
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '❌ 上傳失敗：' + (err.message || '請檢查網路連線後重試');
      }
      if (uploadBtn) {
        uploadBtn.disabled = false;
        uploadBtn.textContent = '☁️ 重新上傳交卷';
      }
      if (playBtn && recordedUrl) playBtn.disabled = false;
    } finally {
      isUploading = false;
      if (recBtn) recBtn.disabled = false;
    }
  }

  return { reset, stopAll, toggleRecording, playRecording, uploadRecording };
})();
