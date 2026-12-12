// js/world-3d-engine.js (v23 - 統一站點升旗與印章滿分門檻：只計算 isScored 計分測驗關卡，避免未上傳雲端的純閱讀關卡阻擋跨裝置升旗)
(function() {
  let scene, camera, renderer, labelRenderer, controls;
  let sunLight, ambientLight, hemiLight, sunMesh, moonMesh, starPoints, celestialPivot, skyDomeMesh;
  let oceanMesh, oceanBasePositions;
  let cloudGroup, rainSystem, rainVelocities, splashRings = [];
  let mountainGroup = null;
  let farHorizonGroup = null;
  let farMountainMaterial = null;
  let horizonCloudMaterial = null;
  let starryDomeMesh = null;
  let daySkyDomeMesh = null;
  let rainSkyDomeMesh = null;
  let rimLight = null;
  const shootingStars = [];
  // 海浪特效 2.0 與慶典動態系統
  const wavingFlags = [];        // 站點隨風飄揚三角錦旗
  const dynamicWakeRings = [];   // 船尾與鯨魚擴散水波環
  let waterGlintPoints = null;   // 海面陽光/月光閃爍星芒
  const islandRewardBeacons = []; // 整座島嶼制霸光柱與旋轉皇冠
  const grandCelebrationItems = []; // 全島全部通關彩虹與煙火粒子
  let wakeSpawnTimer = 0;
  let baseFogDensity = 0.0046;
  let isInitialized = false;

  // 群島與站點資料結構
  const themeIslands = [];
  const stationEntries = [];
  const dynamicWorldMeshes = [];
  const persistentAnimations = [];
  const islandAnimations = [];
  const clickableTargets = [];
  const islandBannerTargets = [];

  // 日夜連動燈光系統集合（路燈燈罩、光暈、建築點光源、船艙夜燈）
  const nightGlowMaterials = [];
  const nightHaloMeshes = [];
  const islandNightLights = [];
  let currentNightFactor = 0; // 0 = 白天, 1 = 深夜

  // 防穿模空間註冊表
  const spatialRegistry = {
    islands: [],
    bridges: [],
    mountains: [],
    maxArchipelagoExtent: 26,
    mountainInnerRadius: 44
  };
  window.__WORLD_SPATIAL_REGISTRY__ = spatialRegistry;

  let selectedStationIndex = -1;
  let focusedThemeIslandId = null;
  let cameraGoalPos = null;
  let cameraGoalTarget = null;
  let isCameraAutoFlying = false;

  let raycaster = null;
  let pointer = null;
  let pointerDownPos = { x: 0, y: 0 };

  let isAutoRealTime = true;
  let realTimeInterval = null;
  let currentWeatherMode = 'sunny';
  let currentWeatherSourceLabel = '初始化中';

  // GLB 模型快取載入系統
  let gltfLoader = null;
  const glbTemplateCache = {};
  const glbPendingCallbacks = {};
  const LANDMARK_GLB_FILES = {
    review: 'assets/models/landmark_review.glb',
    lesson1: 'assets/models/landmark_lesson1.glb',
    lesson2: 'assets/models/landmark_lesson2.glb',
    lesson3: 'assets/models/landmark_lesson3.glb',
    lesson4: 'assets/models/landmark_lesson4.glb',
    topic1_story: 'assets/models/landmark_topic1_story.glb',
    topic2_story: 'assets/models/landmark_topic2_story.glb',
    story: 'assets/models/landmark_topic1_story.glb',
    phonics: 'assets/models/landmark_phonics.glb',
    numbers: 'assets/models/landmark_numbers.glb',
    dailytalk: 'assets/models/landmark_dailytalk.glb',
    festival: 'assets/models/landmark_festival.glb',
    prop_balloon: 'assets/models/prop_balloon.glb',
    prop_sailboat: 'assets/models/prop_sailboat.glb',
    prop_ferry: 'assets/models/prop_ferry.glb',
    prop_seagull: 'assets/models/prop_seagull.glb'
  };

  // 將精細 .glb 道具掛載至容器（支援每顆氣球/每艘帆船獨立材質色調變化，確保全部載入不遺漏）
  function attachGLBPropToContainer(propKey, container, fallbackGroup, scaleVal, animEntry, tintHexList) {
    const url = LANDMARK_GLB_FILES[propKey];
    if (!url) return;
    loadGLBTemplate(url, function(tpl) {
      if (fallbackGroup && fallbackGroup.parent) {
        fallbackGroup.parent.remove(fallbackGroup);
      }
      const clone = tpl.clone(true);
      clone.scale.setScalar(scaleVal || 1.0);
      let meshIdx = 0;
      clone.traverse(function(c) {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
          if (c.material && Array.isArray(tintHexList) && tintHexList.length > 0) {
            c.material = c.material.clone();
            const tintCol = new THREE.Color(tintHexList[meshIdx % tintHexList.length]);
            c.material.color.lerp(tintCol, 0.55);
          }
          meshIdx++;
        }
        if (animEntry && c.name === 'LeftWing') animEntry.glbLeftWing = c;
        if (animEntry && c.name === 'RightWing') animEntry.glbRightWing = c;
      });
      container.add(clone);
    });
  }

  // 7 大主題群島：重新校準高質感低泛白配色 + 溫潤石板/木棧道路色
  const THEME_ISLAND_CONFIGS = {
    review: {
      id: 'review',
      name: '🏆 榮耀主島',
      connection: 'hub',
      preferredAngle: 0,
      grassColor: 0x059669,
      grassTopHex: '#10b981',
      grassEdgeHex: '#047857',
      roadColor: 0x94a3b8,
      padColor: 0x64748b,
      baseRadius: 4.8,
      perUnitRadius: 0.45,
      treeStyle: 'mixed'
    },
    lesson: {
      id: 'lesson',
      name: '📖 課程城市島',
      connection: 'bridge',
      preferredAngle: 0.52,
      grassColor: 0x16a34a,
      grassTopHex: '#22c55e',
      grassEdgeHex: '#15803d',
      roadColor: 0x64748b,
      padColor: 0x475569,
      baseRadius: 5.0,
      perUnitRadius: 0.65,
      treeStyle: 'city'
    },
    phonics: {
      id: 'phonics',
      name: '🎈 發音奇幻島',
      connection: 'bridge',
      preferredAngle: 2.62,
      grassColor: 0x22c55e,
      grassTopHex: '#4ade80',
      grassEdgeHex: '#16a34a',
      roadColor: 0xd97706,
      padColor: 0xb45309,
      baseRadius: 5.0,
      perUnitRadius: 0.60,
      treeStyle: 'sakura'
    },
    story: {
      id: 'story',
      name: '🏮 故事雙峰島',
      connection: 'ferry',
      preferredAngle: -2.45,
      grassColor: 0xca8a04,
      grassTopHex: '#eab308',
      grassEdgeHex: '#a16207',
      roadColor: 0x92400e,
      padColor: 0x78350f,
      baseRadius: 4.3,
      perUnitRadius: 0.58,
      treeStyle: 'pine'
    },
    dailytalk: {
      id: 'dailytalk',
      name: '☕ 生活咖啡島',
      connection: 'ferry',
      preferredAngle: -1.60,
      grassColor: 0x0d9488,
      grassTopHex: '#14b8a6',
      grassEdgeHex: '#0f766e',
      roadColor: 0xb45309,
      padColor: 0x92400e,
      baseRadius: 3.9,
      perUnitRadius: 0.52,
      treeStyle: 'palm'
    },
    festival: {
      id: 'festival',
      name: '🎡 節慶嘉年華島',
      connection: 'ferry',
      preferredAngle: -0.70,
      grassColor: 0x9333ea,
      grassTopHex: '#a855f7',
      grassEdgeHex: '#6b21a8',
      roadColor: 0xd97706,
      padColor: 0x7e22ce,
      baseRadius: 4.2,
      perUnitRadius: 0.55,
      treeStyle: 'sakura'
    },
    numbers: {
      id: 'numbers',
      name: '🔢 數字積木島',
      connection: 'ferry',
      preferredAngle: 1.57,
      grassColor: 0x0284c7,
      grassTopHex: '#0ea5e9',
      grassEdgeHex: '#0369a1',
      roadColor: 0x475569,
      padColor: 0x334155,
      baseRadius: 3.8,
      perUnitRadius: 0.50,
      treeStyle: 'palm'
    }
  };

  function getThemeIslandIdForCategory(cat) {
    if (cat === 'review') return 'review';
    if (/^lesson[1-4]$/.test(cat)) return 'lesson';
    if (cat === 'phonics') return 'phonics';
    if (cat === 'topic1_story' || cat === 'topic2_story' || cat === 'story') return 'story';
    if (cat === 'dailytalk') return 'dailytalk';
    if (cat === 'festival') return 'festival';
    if (cat === 'numbers') return 'numbers';
    return 'lesson';
  }

  function seededRandom(seed) {
    let s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  // 計算島嶼草坡起伏高度（讓島嶼呈現立體丘陵，且站點/樹木/路燈皆可精準貼合地表！）
  function getIslandTerrainHeight(lx, lz, landRadius, seed) {
    const r = Math.hypot(lx, lz);
    const normR = Math.min(1, r / Math.max(0.1, landRadius));
    // 中央微隆起 + 低頻柔和起伏，邊緣平順收斂至海岸高度 0.46
    const dome = Math.cos(normR * Math.PI * 0.5) * 0.52;
    const hill = (Math.sin(lx * 0.55 + seed * 1.3) * Math.cos(lz * 0.55 - seed * 0.9)) * 0.24 * (1 - normR * 0.85);
    return 0.46 + dome + hill;
  }

  // 程序化手繪皮膚貼圖（指定 sRGBEncoding 徹底修正泛白問題）
  const proceduralTextureCache = {};
  function createProceduralSkinTexture(key, centerHex, edgeHex, grainStrength) {
    if (proceduralTextureCache[key]) return proceduralTextureCache[key];
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.54);
    grad.addColorStop(0, centerHex);
    grad.addColorStop(1, edgeHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const imgData = ctx.getImageData(0, 0, size, size);
    const data = imgData.data;
    const g = grainStrength || 18;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * g;
      data[i] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    proceduralTextureCache[key] = tex;
    return tex;
  }


  function createWoodPlankSkinTexture() {
    if (proceduralTextureCache['wood_plank_v22']) return proceduralTextureCache['wood_plank_v22'];
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#78350f';
    ctx.fillRect(0, 0, size, size);
    const planks = 6;
    const pw = size / planks;
    for (let p = 0; p < planks; p++) {
      ctx.fillStyle = p % 2 === 0 ? '#b45309' : '#92400e';
      ctx.fillRect(p * pw + 2, 0, pw - 4, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    proceduralTextureCache['wood_plank_v22'] = tex;
    return tex;
  }

  function createStripedParasolTexture() {
    if (proceduralTextureCache['parasol_stripe_v22']) return proceduralTextureCache['parasol_stripe_v22'];
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const stripes = 8;
    const sw = size / stripes;
    for (let s = 0; s < stripes; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#f43f5e' : '#fffbeb';
      ctx.fillRect(s * sw, 0, sw, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    proceduralTextureCache['parasol_stripe_v22'] = tex;
    return tex;
  }

  function isLocalSpotClear(x, z, radius, obstacles, minGap) {
    const gap = minGap || 0.35;
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (Math.hypot(x - ob.x, z - ob.z) < radius + ob.r + gap) return false;
    }
    return true;
  }

  function loadGLBTemplate(url, onLoaded, onError) {
    if (glbTemplateCache[url]) {
      onLoaded(glbTemplateCache[url]);
      return;
    }
    if (glbPendingCallbacks[url]) {
      glbPendingCallbacks[url].push({ onLoaded: onLoaded, onError: onError });
      return;
    }
    if (!gltfLoader && typeof THREE !== 'undefined' && typeof THREE.GLTFLoader === 'function') {
      gltfLoader = new THREE.GLTFLoader();
    }
    if (!gltfLoader) {
      if (onError) onError();
      return;
    }
    glbPendingCallbacks[url] = [{ onLoaded: onLoaded, onError: onError }];
    gltfLoader.load(
      url,
      function(gltf) {
        glbTemplateCache[url] = gltf.scene;
        const cbs = glbPendingCallbacks[url] || [];
        delete glbPendingCallbacks[url];
        cbs.forEach(function(cb) { if (cb.onLoaded) cb.onLoaded(gltf.scene); });
      },
      undefined,
      function(err) {
        const cbs = glbPendingCallbacks[url] || [];
        delete glbPendingCallbacks[url];
        cbs.forEach(function(cb) { if (cb.onError) cb.onError(err); });
      }
    );
  }

  function applyGLBInstanceToStation(templateScene, stationGroup, unitId, stationIdx, category, isDimmed, fallbackContainer) {
    if (fallbackContainer && fallbackContainer.parent) {
      fallbackContainer.parent.remove(fallbackContainer);
    }
    const clone = templateScene.clone(true);
    clone.position.set(0, 0.14, 0);
    const scaleFactor = category === 'review' ? 1.15 : 0.96;
    clone.scale.set(scaleFactor, scaleFactor, scaleFactor);

    clone.traverse(function(child) {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.userData = { unitId: unitId, stationIndex: stationIdx };
        if (child.material) {
          child.material = child.material.clone();
          if (isDimmed) {
            child.material.color.setHex(0x94a3b8);
            if (child.material.emissive) child.material.emissive.setHex(0x000000);
            child.material.transparent = true;
            child.material.opacity = 0.48;
          }
        }
        if (!isDimmed) clickableTargets.push(child);
      }
    });

    stationGroup.add(clone);

    if (category === 'phonics') {
      islandAnimations.push({ type: 'bob', mesh: clone, baseY: 0.22, phase: stationIdx });
    } else if (category === 'review') {
      islandAnimations.push({ type: 'spinY', mesh: clone, speed: 0.35 });
    }
  }

  function getDeviceTier() {
    const w = window.innerWidth || 1024;
    const isLowHardware = navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
    if (w < 640) {
      return {
        tier: 'mobile', fov: 50,
        overviewPos: { x: 0, y: 31.0, z: 45.0 },
        overviewTarget: { x: 0, y: 0.5, z: 2.0 },
        islandFocusOffset: { dx: 0, dy: 14.5, dz: 18.5, targetDy: 0.6 },
        stationFocusOffset: { dx: 0, dy: 8.5, dz: 11.0, targetDy: 1.0 },
        minDist: 6.5, maxDist: 56, lowPower: true
      };
    } else if (w < 1024) {
      return {
        tier: 'tablet', fov: 45,
        overviewPos: { x: 0, y: 26.5, z: 39.0 },
        overviewTarget: { x: 0, y: 0.4, z: 1.0 },
        islandFocusOffset: { dx: 1.5, dy: 13.0, dz: 16.5, targetDy: 0.6 },
        stationFocusOffset: { dx: 1.5, dy: 8.0, dz: 10.5, targetDy: 1.0 },
        minDist: 6.0, maxDist: 56, lowPower: !!isLowHardware
      };
    } else {
      return {
        tier: 'desktop', fov: 40,
        overviewPos: { x: -3.5, y: 25.0, z: 37.5 },
        overviewTarget: { x: -1.8, y: 0.4, z: 0.5 },
        islandFocusOffset: { dx: 1.8, dy: 12.2, dz: 15.8, targetDy: 0.6 },
        stationFocusOffset: { dx: 1.5, dy: 7.5, dz: 10.0, targetDy: 1.0 },
        minDist: 5.5, maxDist: 56, lowPower: !!isLowHardware
      };
    }
  }

  function calculateLunarPhase(dateObj) {
    const d = dateObj || new Date();
    const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
    const synodicMonth = 29.53058867 * 24 * 60 * 60 * 1000;
    const elapsed = d.getTime() - knownNewMoon;
    let phase = (elapsed % synodicMonth) / synodicMonth;
    if (phase < 0) phase += 1;

    const lunarDay = Math.floor(phase * 29.53) + 1;
    let name = '滿月';
    let icon = '🌕';
    if (phase < 0.03 || phase >= 0.97) { name = '新月 (朔)'; icon = '🌑'; }
    else if (phase < 0.22) { name = '眉月'; icon = '🌒'; }
    else if (phase < 0.28) { name = '上弦月'; icon = '🌓'; }
    else if (phase < 0.47) { name = '盈凸月'; icon = '🌔'; }
    else if (phase < 0.53) { name = '滿月 (望)'; icon = '🌕'; }
    else if (phase < 0.72) { name = '虧凸月'; icon = '🌖'; }
    else if (phase < 0.78) { name = '下弦月'; icon = '🌗'; }
    else { name = '殘月'; icon = '🌘'; }

    return { phase: phase, lunarDay: lunarDay, name: name, icon: icon };
  }

  function init3DEngine() {
    if (isInitialized) return true;
    if (typeof THREE === 'undefined') return false;

    const viewport = document.getElementById('world-3d-viewport');
    const canvas = document.getElementById('world-3d-canvas');
    const labelContainer = document.getElementById('world-3d-labels');
    if (!viewport || !canvas || !labelContainer) return false;

    const w = viewport.clientWidth || window.innerWidth;
    const h = viewport.clientHeight || window.innerHeight;
    const cfg = getDeviceTier();

    cameraGoalPos = new THREE.Vector3(cfg.overviewPos.x, cfg.overviewPos.y, cfg.overviewPos.z);
    cameraGoalTarget = new THREE.Vector3(cfg.overviewTarget.x, cfg.overviewTarget.y, cfg.overviewTarget.z);
    raycaster = new THREE.Raycaster();
    pointer = new THREE.Vector2();

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7dd3fc);
    scene.fog = new THREE.FogExp2(0xbae6fd, 0.0052);

    camera = new THREE.PerspectiveCamera(cfg.fov, w / h, 0.1, 380);
    camera.position.copy(cameraGoalPos);

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !cfg.lowPower, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.lowPower ? 1.5 : 2));
    renderer.shadowMap.enabled = !cfg.lowPower;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (typeof THREE.sRGBEncoding !== 'undefined') {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;

    if (typeof THREE.CSS2DRenderer === 'function') {
      labelRenderer = new THREE.CSS2DRenderer({ element: labelContainer });
      labelRenderer.setSize(w, h);
    }

    if (typeof THREE.OrbitControls === 'function') {
      controls = new THREE.OrbitControls(camera, viewport);
      controls.target.copy(cameraGoalTarget);
      controls.enableDamping = true;
      controls.dampingFactor = 0.065;
      controls.enableZoom = true;
      controls.zoomSpeed = 1.05;
      controls.enableRotate = true;
      controls.rotateSpeed = 0.85;
      controls.enablePan = true;
      controls.panSpeed = 0.85;
      controls.screenSpacePanning = false;
      controls.minPolarAngle = Math.PI * 0.08;
      controls.maxPolarAngle = Math.PI * 0.45;
      controls.minDistance = cfg.minDist;
      controls.maxDistance = cfg.maxDist;
      controls.addEventListener('start', function() { isCameraAutoFlying = false; });
    }

    setupSkyDomeAndLights(cfg);
    setupOceanAndAirspace(cfg);
    setupWeatherSystems(cfg);
    bindInteractionEvents(viewport);

    window.addEventListener('resize', onWindowResize);
    window.addEventListener('orientationchange', function() {
      setTimeout(function() {
        onWindowResize();
        if (selectedStationIndex === -1 && !focusedThemeIslandId) window.reset3DCameraView();
      }, 200);
    });

    isInitialized = true;
    startRealTimeClockSync();
    window.fetchLiveSchoolWeather();
    animate();
    return true;
  }

  // =========================================================================
  // 程序化手繪銀河星空皮膚貼圖（水彩粉紫青藍銀河帶 + 粉蠟筆顆粒 + 十字星芒）
  // =========================================================================
  function createPaintedStarrySkyTexture() {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 純黑底色搭配 AdditiveBlending，讓未上色處完全透明融入漸層夜空
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // 1. 斜跨天際的手繪水彩銀河星雲帶（上半球 y: 30 ~ 280）
    const nebulaSteps = 44;
    for (let i = 0; i < nebulaSteps; i++) {
      const t = i / nebulaSteps;
      const cx = t * w;
      const cy = 95 + Math.sin(t * Math.PI * 2 + 0.6) * 68 + Math.cos(t * Math.PI * 4) * 18;
      const rad = 68 + seededRandom(i * 17 + 3) * 58;

      const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
      if (i % 3 === 0) {
        grad.addColorStop(0, 'rgba(139, 92, 246, 0.24)');  // 夢幻星雲紫
        grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.11)'); // 冰晶青藍
      } else if (i % 3 === 1) {
        grad.addColorStop(0, 'rgba(236, 72, 153, 0.16)');  // 柔和玫瑰星塵
        grad.addColorStop(0.5, 'rgba(99, 102, 241, 0.10)'); // 靛藍星雲
      } else {
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.20)');  // 銀河青藍
        grad.addColorStop(0.5, 'rgba(124, 58, 237, 0.09)');
      }
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 銀河細微星塵與粉蠟筆顆粒
    for (let d = 0; d < 950; d++) {
      const onBand = d < 580;
      let sx, sy;
      if (onBand) {
        const t = seededRandom(d * 13.7 + 1);
        sx = t * w;
        const bandY = 95 + Math.sin(t * Math.PI * 2 + 0.6) * 68;
        sy = bandY + (seededRandom(d * 29.3 + 5) - 0.5) * 115;
      } else {
        sx = seededRandom(d * 19.1 + 7) * w;
        sy = 12 + seededRandom(d * 31.7 + 2) * (h * 0.54);
      }
      if (sy < 6 || sy > h * 0.58) continue;
      const r = 0.5 + seededRandom(d * 41.3) * 1.15;
      const alpha = 0.25 + seededRandom(d * 53.1) * 0.65;
      ctx.fillStyle = 'rgba(224, 242, 254, ' + alpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 中型彩色星點（冰藍、暖金、粉白、純白）
    const starPalette = ['#ffffff', '#fef08a', '#bae6fd', '#fbcfe8', '#e0e7ff'];
    for (let s = 0; s < 200; s++) {
      const sx = seededRandom(s * 67.3 + 11) * w;
      const sy = 14 + seededRandom(s * 73.9 + 19) * (h * 0.52);
      const r = 1.1 + seededRandom(s * 83.1) * 1.5;
      ctx.fillStyle = starPalette[s % starPalette.length];
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 焦點亮星與十字星芒（繪本童話亮點）
    for (let b = 0; b < 30; b++) {
      const sx = seededRandom(b * 97.1 + 23) * w;
      const sy = 20 + seededRandom(b * 101.3 + 29) * (h * 0.46);
      const len = 5 + seededRandom(b * 107.7) * 7;
      const col = b % 2 === 0 ? '#fef9c3' : '#e0f2fe';

      const glow = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, len * 1.3);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      glow.addColorStop(0.4, 'rgba(186, 230, 253, 0.35)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, len * 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - len, sy);
      ctx.lineTo(sx + len, sy);
      ctx.moveTo(sx, sy - len);
      ctx.lineTo(sx, sy + len);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }


  // 程序化晴天藍天白雲備援貼圖（若 assets/textures/day_sky.jpg 存在則自動覆蓋）
  function createPaintedDaySkyTexture() {
    const w = 1024, h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#0284c7');
    grad.addColorStop(0.45, '#38bdf8');
    grad.addColorStop(0.78, '#bae6fd');
    grad.addColorStop(1.0, '#fef9c3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 蓬鬆棉花糖白雲帶
    for (let i = 0; i < 28; i++) {
      const cx = seededRandom(i * 19.7 + 2) * w;
      const cy = h * (0.26 + seededRandom(i * 23.1 + 5) * 0.24);
      const rad = 28 + seededRandom(i * 31.3) * 44;
      const g = ctx.createRadialGradient(cx, cy - rad * 0.15, rad * 0.1, cx, cy, rad);
      g.addColorStop(0.0, 'rgba(255, 253, 248, 0.92)');
      g.addColorStop(0.6, 'rgba(254, 243, 199, 0.55)');
      g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  // 程序化陰雨烏雲備援貼圖（若 assets/textures/rain_sky.jpg 存在則自動覆蓋）
  function createPaintedRainSkyTexture() {
    const w = 1024, h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#1e293b');
    grad.addColorStop(0.5, '#334155');
    grad.addColorStop(1.0, '#64748b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 34; i++) {
      const cx = seededRandom(i * 29.1 + 8) * w;
      const cy = h * (0.20 + seededRandom(i * 17.9 + 3) * 0.32);
      const rad = 36 + seededRandom(i * 41.7) * 52;
      const g = ctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      g.addColorStop(0.0, i % 2 === 0 ? 'rgba(148, 163, 184, 0.65)' : 'rgba(71, 85, 105, 0.72)');
      g.addColorStop(0.65, 'rgba(51, 65, 85, 0.35)');
      g.addColorStop(1.0, 'rgba(30, 41, 59, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function setupSkyDomeAndLights(cfg) {
    const skyGeo = new THREE.SphereGeometry(188, 28, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x0284c7) },
        bottomColor: { value: new THREE.Color(0xe0f2fe) },
        offset: { value: 14 },
        exponent: { value: 0.65 }
      },
      vertexShader: [
        'varying vec3 vWorldPosition;',
        'void main() {',
        '  vec4 worldPosition = modelMatrix * vec4(position, 1.0);',
        '  vWorldPosition = worldPosition.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * worldPosition;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 topColor;',
        'uniform vec3 bottomColor;',
        'uniform float offset;',
        'uniform float exponent;',
        'varying vec3 vWorldPosition;',
        'void main() {',
        '  float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;',
        '  gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);',
        '}'
      ].join('\n')
    });
    skyDomeMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDomeMesh);

    // 校準光照比例：降低過曝，讓草地、金沙與建築明暗層次立體鮮明
    hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0c4a6e, 0.52);
    scene.add(hemiLight);

    ambientLight = new THREE.AmbientLight(0xffffff, 0.24);
    scene.add(ambientLight);

    // 天藍色柔和輪廓背光（勾勒山峰、熱氣球與地標邊緣立體感）
    rimLight = new THREE.DirectionalLight(0xbae6fd, 0.42);
    rimLight.position.set(-24, 22, -26);
    scene.add(rimLight);

    sunLight = new THREE.DirectionalLight(0xfffbeb, 0.92);
    sunLight.position.set(22, 36, 20);
    if (!cfg.lowPower) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 130;
      const d = 44;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
    }
    scene.add(sunLight);

    celestialPivot = new THREE.Group();
    scene.add(celestialPivot);

    // 棉花糖太陽：平滑圓潤奶油黃球體 + 柔和柔霧外光暈
    sunMesh = new THREE.Group();
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(3.3, 24, 20),
      new THREE.MeshStandardMaterial({
        color: 0xfff3b0,
        emissive: 0xfde047,
        emissiveIntensity: 0.78,
        roughness: 0.94,
        metalness: 0.0,
        flatShading: false
      })
    );
    const sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(4.3, 20, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.24,
        depthWrite: false
      })
    );
    sunMesh.add(sunCore, sunHalo);
    sunMesh.position.set(0, 56, -42);
    celestialPivot.add(sunMesh);

    const lunar = calculateLunarPhase(new Date());
    const moonGeo = new THREE.SphereGeometry(3.0, 24, 24);
    // 棉花糖柔霧月相：奶油暖白亮面 + 柔和粉霧藍灰暗面 + 邊緣微光
    const moonMat = new THREE.ShaderMaterial({
      uniforms: {
        phaseAngle: { value: lunar.phase * Math.PI * 2 },
        litColor: { value: new THREE.Color(0xfffbeb) },
        darkColor: { value: new THREE.Color(0x475569) }
      },
      vertexShader: [
        'varying vec3 vNormal;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  vNormal = normalize(normal);',
        '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
        '  vViewDir = normalize(-mvPos.xyz);',
        '  gl_Position = projectionMatrix * mvPos;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float phaseAngle;',
        'uniform vec3 litColor;',
        'uniform vec3 darkColor;',
        'varying vec3 vNormal;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  vec3 n = normalize(vNormal);',
        '  vec3 sunDir = normalize(vec3(sin(phaseAngle), 0.12, -cos(phaseAngle)));',
        '  float ndotl = dot(n, sunDir);',
        '  float lit = smoothstep(-0.18, 0.24, ndotl);',
        '  float rim = pow(1.0 - max(dot(n, normalize(vViewDir)), 0.0), 2.2) * 0.22;',
        '  vec3 col = mix(darkColor, litColor, lit) + vec3(1.0, 0.96, 0.86) * rim;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.position.set(0, -56, -42);
    celestialPivot.add(moonMesh);

    const moonBadgeEl = document.getElementById('moon-phase-label');
    if (moonBadgeEl) {
      moonBadgeEl.textContent = `${lunar.icon} 農曆初${lunar.lunarDay}・${lunar.name}`;
    }

    const starGeo = new THREE.BufferGeometry();
    const starCount = 460;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48;
      const rad = 110 + Math.random() * 25;
      starPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = rad * Math.cos(phi) + 10;
      starPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xfef9c3, size: 0.85, transparent: true, opacity: 0 })
    );
    scene.add(starPoints);

    // 手繪銀河星空皮膚穹頂：優先載入 assets/textures/night_sky.jpg，失敗時自動以程序化星空備援
    const fallbackStarryTex = createPaintedStarrySkyTexture();
    const starryMat = new THREE.MeshBasicMaterial({
      map: fallbackStarryTex,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    starryDomeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(180, 32, 20),
      starryMat
    );
    scene.add(starryDomeMesh);

    if (typeof THREE.TextureLoader === 'function') {
      const skyTexLoader = new THREE.TextureLoader();
      skyTexLoader.load(
        'assets/textures/night_sky.jpg',
        function(customTex) {
          if (typeof THREE.sRGBEncoding !== 'undefined') {
            customTex.encoding = THREE.sRGBEncoding;
          }
          customTex.wrapS = THREE.RepeatWrapping;
          customTex.wrapT = THREE.ClampToEdgeWrapping;
          starryMat.map = customTex;
          // 外部圖片本身已有深藍底色，改為 NormalBlending 讓水彩筆觸與星座線更飽滿清晰
          starryMat.blending = THREE.NormalBlending;
          starryMat.needsUpdate = true;
        },
        undefined,
        function() {
          // 找不到外部圖片時維持原本的程序化星空，不報錯
        }
      );
    }

    // 晴天手繪藍天白雲穹頂：優先載入 assets/textures/day_sky.jpg
    const dayMat = new THREE.MeshBasicMaterial({
      map: createPaintedDaySkyTexture(),
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      fog: false
    });
    daySkyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(183, 32, 20), dayMat);
    scene.add(daySkyDomeMesh);
    tryBindOptionalSkinTexture(dayMat, 'assets/textures/day_sky.jpg');

    // 陰雨手繪烏雲穹頂：優先載入 assets/textures/rain_sky.jpg
    const rainMat = new THREE.MeshBasicMaterial({
      map: createPaintedRainSkyTexture(),
      side: THREE.BackSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false
    });
    rainSkyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(181.5, 32, 20), rainMat);
    scene.add(rainSkyDomeMesh);
    tryBindOptionalSkinTexture(rainMat, 'assets/textures/rain_sky.jpg');

    // 2 顆偶發劃過夜空的流星
    shootingStars.length = 0;
    for (let m = 0; m < 2; m++) {
      const meteorGeo = new THREE.CylinderGeometry(0.02, 0.18, 7.5, 5);
      meteorGeo.rotateX(Math.PI / 2);
      const meteorMat = new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      });
      const meteorMesh = new THREE.Mesh(meteorGeo, meteorMat);
      meteorMesh.visible = false;
      scene.add(meteorMesh);
      shootingStars.push({
        mesh: meteorMesh,
        active: false,
        life: 0,
        maxLife: 1.1,
        cooldown: 2.5 + m * 4.2,
        vx: 0, vy: 0, vz: 0
      });
    }
  }

  // =========================================================================
  // 美術精進：立體雙段折翼海鷗（含身軀、頭部、橘喙、尾羽與灰翼尖）
  // =========================================================================
  function createDetailedSeagull() {
    const gull = new THREE.Group();
    // 棉花糖柔霧海鷗材質
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8fa, emissive: 0xf8fafc, emissiveIntensity: 0.12, roughness: 0.92, flatShading: false });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.90, flatShading: false });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.85, flatShading: false });

    // 圓潤流線身軀
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), whiteMat);
    body.scale.set(0.95, 0.88, 2.1);
    gull.add(body);

    // 圓潤頭部與小橘喙
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), whiteMat);
    head.position.set(0, 0.05, 0.27);
    gull.add(head);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.15, 10), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.03, 0.40);
    gull.add(beak);

    // 圓弧尾羽
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), whiteMat);
    tail.scale.set(1.1, 0.25, 1.3);
    tail.position.set(0, 0.02, -0.32);
    gull.add(tail);

    // 圓潤雙段柔霧折翼
    function makeWing(dir) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(dir * 0.08, 0.04, 0.04);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), whiteMat);
      inner.scale.set(1.15, 0.20, 0.58);
      inner.position.set(dir * 0.18, 0, 0);
      wingPivot.add(inner);

      const outer = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), tipMat);
      outer.scale.set(1.15, 0.18, 0.46);
      outer.position.set(dir * 0.42, -0.02, -0.02);
      outer.rotation.z = -dir * 0.18;
      wingPivot.add(outer);
      return wingPivot;
    }

    const leftWing = makeWing(-1);
    const rightWing = makeWing(1);
    gull.add(leftWing, rightWing);
    gull.scale.setScalar(1.20);

    return { mesh: gull, leftWing: leftWing, rightWing: rightWing };
  }


  // =========================================================================
  // 高空彩色熱氣球（含夜間燃燒器暖光，飛行高度 y = 13.5 ~ 17.5，絕不穿模）
  // =========================================================================
  function createSkyHotAirBalloon(colorA, colorB) {
    const group = new THREE.Group();
    // 棉花糖柔霧材質：平滑著色 + 高粗糙度 + 微柔光
    const matA = new THREE.MeshStandardMaterial({ color: colorA, emissive: colorA, emissiveIntensity: 0.08, roughness: 0.94, metalness: 0.0, flatShading: false });
    const matB = new THREE.MeshStandardMaterial({ color: colorB, emissive: colorB, emissiveIntensity: 0.08, roughness: 0.94, metalness: 0.0, flatShading: false });
    const basketMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92, flatShading: false });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.9 });

    // 圓潤蓬鬆棉花糖球體
    const topDome = new THREE.Mesh(new THREE.SphereGeometry(1.18, 22, 16), matA);
    topDome.position.y = 2.16;
    topDome.scale.set(1.02, 1.12, 1.02);
    group.add(topDome);

    const midBand = new THREE.Mesh(new THREE.CylinderGeometry(1.19, 0.98, 0.62, 22), matB);
    midBand.position.y = 1.84;
    group.add(midBand);

    const lowerCone = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.38, 0.74, 22), matA);
    lowerCone.position.y = 1.20;
    group.add(lowerCone);

    // 燃燒器暖光（夜晚亮起）
    const burnerMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf97316,
      emissiveIntensity: 0.45
    });
    nightGlowMaterials.push(burnerMat);
    const burner = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), burnerMat);
    burner.position.y = 0.75;
    group.add(burner);

    // 4 條吊繩與編織吊籃
    for (let rx of [-0.22, 0.22]) {
      for (let rz of [-0.22, 0.22]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.65, 4), ropeMat);
        rope.position.set(rx, 0.55, rz);
        group.add(rope);
      }
    }
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), basketMat);
    basket.position.y = 0.12;
    group.add(basket);

    group.scale.setScalar(1.18);
    return group;
  }


  // =========================================================================
  // 全新皮膚系統：手繪棉花糖「鯨魚皮膚」與「山峰皮膚」（含外部圖片自動覆蓋機制）
  // =========================================================================
  function createWhaleSkinTexture() {
    if (proceduralTextureCache['whale_skin_v17']) return proceduralTextureCache['whale_skin_v17'];
    const w = 512, h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 1. 棉花糖漸層底色：背部夢幻粉霧藍 -> 側面薰衣草天藍 -> 肚皮奶油米白
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.00, '#3b82f6');
    grad.addColorStop(0.28, '#60a5fa');
    grad.addColorStop(0.54, '#93c5fd');
    grad.addColorStop(0.68, '#e0f2fe');
    grad.addColorStop(0.80, '#fff7ed');
    grad.addColorStop(1.00, '#fffbeb');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 2. 柔和水彩雲霧筆觸（背部與體側）
    for (let i = 0; i < 36; i++) {
      const cx = seededRandom(i * 19.3 + 4) * w;
      const cy = seededRandom(i * 27.1 + 9) * (h * 0.58);
      const rad = 18 + seededRandom(i * 33.7) * 34;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
      if (i % 2 === 0) {
        g.addColorStop(0, 'rgba(196, 181, 253, 0.28)'); // 淡薰衣草紫
      } else {
        g.addColorStop(0, 'rgba(186, 230, 253, 0.30)'); // 柔和冰藍
      }
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 背部星塵浪花小圓點（繪本風格點綴）
    for (let d = 0; d < 65; d++) {
      const sx = seededRandom(d * 41.9 + 2) * w;
      const sy = 10 + seededRandom(d * 53.3 + 7) * (h * 0.48);
      const r = 1.6 + seededRandom(d * 61.1) * 3.8;
      ctx.fillStyle = d % 4 === 0 ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 肚皮柔和條紋紋理（鯨魚腹褶微縮質感）
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.32)';
    ctx.lineWidth = 2.5;
    for (let ly = Math.floor(h * 0.72); ly < h; ly += 10) {
      ctx.beginPath();
      ctx.moveTo(0, ly);
      ctx.lineTo(w, ly);
      ctx.stroke();
    }

    // 5. 細微棉花糖紙張顆粒
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 12;
      data[i] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    proceduralTextureCache['whale_skin_v17'] = tex;
    return tex;
  }

  function createMountainSkinTexture() {
    if (proceduralTextureCache['mountain_skin_v17']) return proceduralTextureCache['mountain_skin_v17'];
    const w = 512, h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 注意：Canvas y=0 對應 UV v=1 (山頂)，y=h 對應 UV v=0 (山腳)
    // 1. 山腰至山腳棉花糖粉彩底色漸層（薰衣草灰藍 -> 柔和薄荷松綠）
    const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
    baseGrad.addColorStop(0.00, '#fff5f7'); // 奶油草莓白（山頂）
    baseGrad.addColorStop(0.32, '#fbcfe8'); // 柔粉雲霧過渡
    baseGrad.addColorStop(0.45, '#94a3b8'); // 柔和粉紫藍灰山腰
    baseGrad.addColorStop(0.72, '#64748b'); // 溫潤板岩灰藍
    baseGrad.addColorStop(0.86, '#4d7c0f'); // 柔和苔綠山腳
    baseGrad.addColorStop(1.00, '#3f6212');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. 山腰水彩柔和色塊層次（破除單調橫條感）
    for (let i = 0; i < 48; i++) {
      const cx = seededRandom(i * 23.1 + 5) * w;
      const cy = h * (0.38 + seededRandom(i * 31.7 + 11) * 0.45);
      const rx = 24 + seededRandom(i * 17.3) * 42;
      const ry = 12 + seededRandom(i * 13.9) * 20;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
      if (i % 3 === 0) {
        g.addColorStop(0, 'rgba(167, 139, 250, 0.22)'); // 淡紫岩影
      } else if (i % 3 === 1) {
        g.addColorStop(0, 'rgba(125, 211, 252, 0.20)'); // 冰藍山嵐
      } else {
        g.addColorStop(0, 'rgba(134, 239, 172, 0.18)'); // 嫩綠草坡
      }
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. 手繪波浪狀奶油白雪冠（自然流淌的棉花糖融雪邊緣）
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (let x = w; x >= 0; x -= 8) {
      const t = (x / w) * Math.PI * 2;
      const snowY = h * 0.34
        + Math.sin(t * 3) * 14
        + Math.cos(t * 5 + 1.1) * 9
        + Math.sin(t * 8 - 0.5) * 4;
      ctx.lineTo(x, snowY);
    }
    ctx.closePath();
    const snowGrad = ctx.createLinearGradient(0, 0, 0, h * 0.45);
    snowGrad.addColorStop(0.0, '#ffffff');
    snowGrad.addColorStop(0.65, '#fff5f7'); // 淡淡草莓奶油白
    snowGrad.addColorStop(1.0, '#e0f2fe'); // 雪線邊緣微藍反光
    ctx.fillStyle = snowGrad;
    ctx.fill();

    // 4. 細微手繪粉蠟筆紙張顆粒
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - 0.5) * 15;
      data[i] = Math.min(255, Math.max(0, data[i] + n));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + n));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + n));
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    proceduralTextureCache['mountain_skin_v17'] = tex;
    return tex;
  }

  function createFarMountainSkinTexture() {
    if (proceduralTextureCache['far_mountain_skin_v17']) return proceduralTextureCache['far_mountain_skin_v17'];
    const w = 256, h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.35, '#e2e8f0');
    grad.addColorStop(1.0, '#94a3b8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    proceduralTextureCache['far_mountain_skin_v17'] = tex;
    return tex;
  }

  function tryBindOptionalSkinTexture(material, url) {
    if (typeof THREE.TextureLoader !== 'function') return;
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      function(tex) {
        if (typeof THREE.sRGBEncoding !== 'undefined') tex.encoding = THREE.sRGBEncoding;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        material.map = tex;
        material.needsUpdate = true;
      },
      undefined,
      function() { /* 無外部圖檔時維持內建手繪皮膚 */ }
    );
  }

  // =========================================================================
  // 深海巡游鯨魚（流線身軀 + 擺動尾鰭 + 浮出水面噴水柱，嚴格巡航於安全深海帶）
  // =========================================================================
  function createDeepSeaWhale() {
    const whale = new THREE.Group();
    // 全新鯨魚手繪棉花糖皮膚（支援 assets/textures/whale_skin.jpg 自訂覆蓋）
    const whaleSkinTex = createWhaleSkinTexture();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: whaleSkinTex,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.06,
      roughness: 0.90,
      metalness: 0.0,
      flatShading: false
    });
    tryBindOptionalSkinTexture(bodyMat, 'assets/textures/whale_skin.jpg');

    const whaleFinTex = createProceduralSkinTexture('whale_fin_v22', '#93c5fd', '#2563eb', 14);
    const finMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: whaleFinTex,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.06,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: false
    });

    // 圓潤蓬鬆主身軀（頭部朝 +Z，直接套用手繪漸層星塵皮膚）
    const torso = new THREE.Mesh(new THREE.SphereGeometry(1.0, 26, 18), bodyMat);
    torso.scale.set(0.88, 0.78, 1.84);
    torso.position.set(0, 0.12, 0.15);
    whale.add(torso);

    // 可愛立體亮黑小眼睛 + 粉紅棉花糖腮紅
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.2 });
    const highlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.9, transparent: true, opacity: 0.78 });
    for (let side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeMat);
      eye.position.set(side * 0.66, 0.18, 1.32);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), highlightMat);
      glint.position.set(side * 0.72, 0.22, 1.38);
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), blushMat);
      blush.scale.set(0.55, 0.62, 1.0);
      blush.position.set(side * 0.72, 0.02, 1.15);
      whale.add(eye, glint, blush);
    }

    // 圓潤左右胸鰭
    for (let side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), finMat);
      fin.scale.set(1.1, 0.22, 0.62);
      fin.position.set(side * 0.84, -0.06, 0.34);
      fin.rotation.y = side * -0.35;
      fin.rotation.z = side * -0.22;
      whale.add(fin);
    }

    // 平滑圓潤尾柄與尾鰭
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.05, -1.32);
    const tailStem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.46, 1.12, 16), finMat);
    tailStem.rotation.x = Math.PI / 2;
    tailStem.position.set(0, 0, -0.44);
    tailPivot.add(tailStem);

    for (let side of [-1, 1]) {
      const fluke = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10), finMat);
      fluke.scale.set(1.12, 0.18, 0.56);
      fluke.position.set(side * 0.44, 0, -1.02);
      fluke.rotation.y = side * 0.32;
      tailPivot.add(fluke);
    }
    whale.add(tailPivot);

    // 圓滾滾棉花糖泡泡噴水柱
    const spoutDrops = [];
    const dropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 0.35, roughness: 0.9, transparent: true, opacity: 0.88, flatShading: false });
    for (let d = 0; d < 8; d++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), dropMat);
      drop.visible = false;
      whale.add(drop);
      spoutDrops.push(drop);
    }

    whale.scale.setScalar(1.35);
    return { mesh: whale, tailPivot: tailPivot, spoutDrops: spoutDrops };
  }

  // 建立多環細分圓形海面（兼具自然波浪與完美圓形地平線，消除方形海面邊界）
  function createCircularOceanGeometry(radius, rings, segments) {
    const verts = [0, 0, 0];
    const indices = [];
    for (let r = 1; r <= rings; r++) {
      const frac = Math.pow(r / rings, 1.15); // 近處網格更細緻，遠處平順展開
      const rad = radius * frac;
      for (let s = 0; s < segments; s++) {
        const ang = (s / segments) * Math.PI * 2;
        verts.push(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
      }
    }
    for (let s = 0; s < segments; s++) {
      const next = (s + 1) % segments;
      indices.push(0, 1 + next, 1 + s);
    }
    for (let r = 1; r < rings; r++) {
      const rStart = 1 + (r - 1) * segments;
      const nStart = 1 + r * segments;
      for (let s = 0; s < segments; s++) {
        const next = (s + 1) % segments;
        const a = rStart + s;
        const b = rStart + next;
        const c = nStart + next;
        const d = nStart + s;
        indices.push(a, b, c, a, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function setupOceanAndAirspace(cfg) {
    const oceanRings = cfg.lowPower ? 14 : 24;
    const oceanSegs = cfg.lowPower ? 32 : 48;
    const oceanGeo = createCircularOceanGeometry(172, oceanRings, oceanSegs);
    oceanBasePositions = Float32Array.from(oceanGeo.attributes.position.array);

    // 海浪特效 2.0：加入頂點色彩陣列，支援波谷深海藍至浪峰碎浪白沫動態著色
    const vCount = oceanGeo.attributes.position.count;
    const oceanColors = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      oceanColors[i * 3] = 0.03;
      oceanColors[i * 3 + 1] = 0.57;
      oceanColors[i * 3 + 2] = 0.70;
    }
    oceanGeo.setAttribute('color', new THREE.BufferAttribute(oceanColors, 3));

    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.30,
      flatShading: true
    });
    oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.y = -0.42;
    oceanMesh.receiveShadow = true;
    scene.add(oceanMesh);

    // 海面陽光/月光閃爍波光粒點 (Water Glint)
    const glintCount = cfg.lowPower ? 70 : 150;
    const glintGeo = new THREE.BufferGeometry();
    const glintPos = new Float32Array(glintCount * 3);
    for (let g = 0; g < glintCount; g++) {
      const ang = seededRandom(g * 17.3 + 5) * Math.PI * 2;
      const rad = 6 + seededRandom(g * 29.1 + 9) * 82;
      glintPos[g * 3] = Math.cos(ang) * rad;
      glintPos[g * 3 + 1] = -0.26;
      glintPos[g * 3 + 2] = Math.sin(ang) * rad;
    }
    glintGeo.setAttribute('position', new THREE.BufferAttribute(glintPos, 3));
    waterGlintPoints = new THREE.Points(
      glintGeo,
      new THREE.PointsMaterial({
        color: 0xfef9c3,
        size: 0.45,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    scene.add(waterGlintPoints);

    // 高空立體海鷗群（嚴格限制於 y = 10.0 ~ 13.5，高於所有地標與橋梁，絕不穿模）
    for (let g = 0; g < 7; g++) {
      const birdRoot = new THREE.Group();
      const birdFallback = createDetailedSeagull();
      birdRoot.add(birdFallback.mesh);
      scene.add(birdRoot);
      const animObj = {
        type: 'seagull',
        mesh: birdRoot,
        leftWing: birdFallback.leftWing,
        rightWing: birdFallback.rightWing,
        radius: 10.5 + (g % 3) * 6.5,
        height: 10.2 + (g % 3) * 1.6,
        speed: 0.28 + (g % 2) * 0.09,
        phase: (g / 7) * Math.PI * 2
      };
      persistentAnimations.push(animObj);
      attachGLBPropToContainer('prop_seagull', birdRoot, birdFallback.mesh, 1.25, animObj);
    }

    // 3 顆高空熱氣球（高度 y = 13.8 ~ 16.8，遠高於地標並低於雲層，絕不穿模）
    const balloonPalettes = [
      [0xf9a8d4, 0xfef08a], // 草莓牛奶粉 + 奶油黃
      [0x7dd3fc, 0xfff8fa], // 蘇打天空藍 + 棉花糖白
      [0xd8b4fe, 0xfdba74]  // 薰衣草紫 + 蜜桃橘
    ];
    for (let b = 0; b < 3; b++) {
      const balloonRoot = new THREE.Group();
      const balloonFallback = createSkyHotAirBalloon(balloonPalettes[b][0], balloonPalettes[b][1]);
      balloonRoot.add(balloonFallback);
      scene.add(balloonRoot);
      persistentAnimations.push({
        type: 'sky_balloon',
        mesh: balloonRoot,
        radius: 11.0 + b * 5.8,
        baseY: 10.5 + b * 1.25,
        speed: (b % 2 === 0 ? 0.065 : -0.055),
        phase: (b / 3) * Math.PI * 2
      });
      const balloonTints = [
        null,                    // 第 1 顆：原版草莓牛奶粉＋奶油黃條紋
        [0x7dd3fc, 0xfff8fa],    // 第 2 顆：蘇打天空藍＋棉花糖白
        [0xd8b4fe, 0xfdba74]     // 第 3 顆：薰衣草紫＋蜜桃橘
      ];
      attachGLBPropToContainer('prop_balloon', balloonRoot, balloonFallback, 1.18, null, balloonTints[b]);
    }
  }

  function rebuildOuterMountainRing(minRingRadius) {
    if (mountainGroup) {
      scene.remove(mountainGroup);
      mountainGroup = null;
    }
    spatialRegistry.mountains.length = 0;
    spatialRegistry.mountainInnerRadius = minRingRadius;

    mountainGroup = new THREE.Group();
    const clusterCount = 12;

    for (let i = 0; i < clusterCount; i++) {
      const ang = (i / clusterCount) * Math.PI * 2 + 0.12;
      const dist = minRingRadius + 4 + (i % 3) * 5.0;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;

      const cluster = new THREE.Group();
      cluster.position.set(cx, -0.45, cz);

      // 縮小中景山峰高度與體積約 30%，避免旋轉視角時遮擋中央群島
      const peaks = [
        { ox: 0, oz: 0, r: 4.0 + (i % 3) * 0.8, h: 5.0 + (i % 4) * 1.05 },
        { ox: 2.6, oz: 1.3, r: 2.8, h: 3.2 + (i % 2) * 0.8 },
        { ox: -2.4, oz: -1.1, r: 2.5, h: 2.8 + (i % 3) * 0.65 }
      ];

      // 共用山峰手繪棉花糖皮膚材質（支援 assets/textures/mountain_skin.jpg 覆蓋）
      if (!window.__SHARED_MTN_SKIN_MAT__) {
        const mtnSkinTex = createMountainSkinTexture();
        window.__SHARED_MTN_SKIN_MAT__ = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: mtnSkinTex,
          flatShading: false,
          roughness: 0.94,
          metalness: 0.0
        });
        tryBindOptionalSkinTexture(window.__SHARED_MTN_SKIN_MAT__, 'assets/textures/mountain_skin.jpg');
      }
      const mtnSkinMat = window.__SHARED_MTN_SKIN_MAT__;

      let maxPeakRadius = 4.8;
      peaks.forEach(function(pk, pIdx) {
        // 棉花糖圓潤山峰：重映射 UV (v=0山腳 -> v=1山頂) 讓手繪雪冠與水彩岩層皮膚完美貼合
        const geo = new THREE.SphereGeometry(pk.r, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54);
        const pos = geo.attributes.position;
        const uv = geo.attributes.uv;

        for (let vi = 0; vi < pos.count; vi++) {
          let vx = pos.getX(vi);
          let vy = pos.getY(vi);
          let vz = pos.getZ(vi);
          const normY = Math.max(0, Math.min(1, vy / pk.r));
          vy = Math.pow(normY, 0.85) * pk.h - pk.h * 0.5;
          const soften = 0.92 + Math.sin(vx * 0.5 + i) * 0.08;
          pos.setXYZ(vi, vx * soften, vy, vz * soften);
          // 讓每座山峰隨機水平偏移 UV，避免波浪雪線看起來一模一樣
          const uCoord = (uv.getX(vi) + i * 0.17 + pIdx * 0.31) % 1.0;
          uv.setXY(vi, uCoord, normY);
        }
        geo.computeVertexNormals();

        const mesh = new THREE.Mesh(geo, mtnSkinMat);
        mesh.position.set(pk.ox, pk.h / 2, pk.oz);
        cluster.add(mesh);
      });

      const foam = new THREE.Mesh(
        new THREE.RingGeometry(maxPeakRadius * 0.92, maxPeakRadius * 1.18, 14),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
      );
      foam.rotation.x = -Math.PI / 2;
      foam.position.y = 0.1;
      cluster.add(foam);

      mountainGroup.add(cluster);
      spatialRegistry.mountains.push({ x: cx, z: cz, radius: maxPeakRadius + 2.0, height: 11.5 });
    }

    scene.add(mountainGroup);
    rebuildFarHorizonLayer(Math.max(84, minRingRadius + 34));
  }

  // =========================================================================
  // 遠景深遠層：第二圈極遠巨型山脈剪影（高度 18~28）+ 地平線薄雲帶（零陰影零耗能）
  // =========================================================================
  function rebuildFarHorizonLayer(farRadius) {
    if (farHorizonGroup) {
      scene.remove(farHorizonGroup);
      farHorizonGroup = null;
    }
    farHorizonGroup = new THREE.Group();

    if (!farMountainMaterial) {
      farMountainMaterial = new THREE.MeshLambertMaterial({
        color: 0x93c5fd,
        map: createFarMountainSkinTexture(),
        flatShading: false,
        fog: true
      });
    }
    if (!horizonCloudMaterial) {
      horizonCloudMaterial = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        fog: true
      });
    }

    // 1. 極遠低矮連綿遠山剪影（高度壓低至 8.5~13.5，貼近海平面，留出開闊天空空間）
    const farPeakCount = 18;
    for (let i = 0; i < farPeakCount; i++) {
      const ang = (i / farPeakCount) * Math.PI * 2 + 0.08;
      const dist = farRadius + (i % 3) * 9.5;
      const h = 8.5 + (i % 4) * 1.65;
      const r = 16.5 + (i % 3) * 4.5;

      const geo = new THREE.SphereGeometry(r, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let vi = 0; vi < pos.count; vi++) {
        const vy = pos.getY(vi);
        const normY = Math.max(0, Math.min(1, vy / r));
        pos.setY(vi, normY * h);
        uv.setY(vi, normY);
      }
      geo.computeVertexNormals();

      const peak = new THREE.Mesh(geo, farMountainMaterial);
      peak.position.set(Math.cos(ang) * dist, -0.9, Math.sin(ang) * dist);
      peak.castShadow = false;
      peak.receiveShadow = false;
      farHorizonGroup.add(peak);
    }

    // 2. 地平線遠距薄雲帶（環繞在遠山山腰間的柔和雲霧，強化空間層次）
    const ribbonCount = 10;
    for (let c = 0; c < ribbonCount; c++) {
      const ang = (c / ribbonCount) * Math.PI * 2 + 0.3;
      const dist = farRadius - 10 + (c % 2) * 8;
      const cloudRibbon = new THREE.Mesh(
        new THREE.IcosahedronGeometry(5.5 + (c % 3) * 1.8, 1),
        horizonCloudMaterial
      );
      cloudRibbon.scale.set(2.8, 0.36, 1.15);
      cloudRibbon.position.set(
        Math.cos(ang) * dist,
        8.2 + (c % 3) * 2.2,
        Math.sin(ang) * dist
      );
      cloudRibbon.rotation.y = -ang;
      farHorizonGroup.add(cloudRibbon);
    }

    scene.add(farHorizonGroup);
  }

  function setupWeatherSystems(cfg) {
    cloudGroup = new THREE.Group();
    cloudGroup.visible = false;
    // 棉花糖雲朵材質：平滑著色 + 蓬鬆高粗糙度 + 柔和暖白微自發光
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfff8fa,
      emissive: 0xfce7f3,
      emissiveIntensity: 0.14,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: false,
      transparent: true,
      opacity: 0.94
    });
    for (let i = 0; i < 14; i++) {
      const cluster = new THREE.Group();
      const puffs = 5 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const rad = 1.45 + (p % 2) * 0.45 + (p === 2 ? 0.35 : 0);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(rad, 16, 12), cloudMat);
        puff.position.set((p - 2) * 1.15, (p % 2) * 0.38 + (p === 2 ? 0.25 : 0), ((p + i) % 2) * 0.45);
        puff.scale.set(1.18, 0.82, 1.02);
        cluster.add(puff);
      }
      const angle = (i / 14) * Math.PI * 2 + 0.2;
      const dist = 22 + (i % 4) * 5.2;
      cluster.position.set(Math.cos(angle) * dist, 20.5 + (i % 3) * 1.6, Math.sin(angle) * dist);
      cloudGroup.add(cluster);
      persistentAnimations.push({ type: 'cloud', mesh: cluster, speed: 0.20 + (i % 3) * 0.08 });
    }
    scene.add(cloudGroup);

    const rainCount = cfg.lowPower ? 450 : 950;
    const rainGeo = new THREE.BufferGeometry();
    const rainPositions = new Float32Array(rainCount * 3);
    rainVelocities = new Float32Array(rainCount);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 85;
      rainPositions[i * 3 + 1] = Math.random() * 28;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 85;
      rainVelocities[i] = 18 + Math.random() * 8;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    rainSystem = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.26, transparent: true, opacity: 0.78 })
    );
    rainSystem.visible = false;
    scene.add(rainSystem);

    for (let s = 0; s < 16; s++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.28, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set((Math.random() - 0.5) * 48, -0.32, (Math.random() - 0.5) * 48);
      ring.visible = false;
      scene.add(ring);
      splashRings.push({ mesh: ring, phase: Math.random() * Math.PI * 2 });
    }
  }

  // =========================================================================
  // 復古海島路燈（日夜自動亮起暖黃燈罩與柔和光暈）
  // =========================================================================
  function createIslandStreetlight(isDimmed) {
    const lamp = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4, flatShading: true });

    // 燈柱底座與主桿
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.18, 6), ironMat);
    base.position.y = 0.09;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.15, 6), ironMat);
    pole.position.y = 0.65;
    // 彎曲燈臂
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.04), ironMat);
    arm.position.set(0.12, 1.22, 0);
    // 燈帽
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.10, 6), ironMat);
    cap.position.set(0.24, 1.20, 0);

    // 六角暖黃燈罩（隨日夜自動調整 emissiveIntensity）
    const glassMat = new THREE.MeshStandardMaterial({
      color: isDimmed ? 0x94a3b8 : 0xfef3c7,
      emissive: 0xfacc15,
      emissiveIntensity: isDimmed ? 0 : 0.25,
      roughness: 0.2
    });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.18, 6), glassMat);
    glass.position.set(0.24, 1.08, 0);
    if (!isDimmed) nightGlowMaterials.push(glassMat);

    // 夜晚柔和光暈球
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), haloMat);
    halo.position.set(0.24, 1.08, 0);
    if (!isDimmed) nightHaloMeshes.push(halo);

    lamp.add(base, pole, arm, cap, glass, halo);
    return lamp;
  }

  // =========================================================================
  // 立體起伏丘陵島嶼地形（告別平面！包含透明淺海、傾斜金沙灘、起伏草坡、岩層斷面）
  // =========================================================================
  function createOrganicDiskGeometry(radius, height, segments, seed, wobble) {
    const geo = new THREE.CylinderGeometry(radius * 0.94, radius * 1.05, height, segments, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const r = Math.hypot(vx, vz);
      if (r > 0.01) {
        const ang = Math.atan2(vz, vx);
        const wave = 1.0
          + Math.sin(ang * 3 + seed * 1.7) * wobble
          + Math.cos(ang * 5 - seed * 2.3) * (wobble * 0.55);
        pos.setX(i, vx * wave);
        pos.setZ(i, vz * wave);
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  // 建立立體起伏草坡網格（同心環多段細分，頂部呈現自然丘陵，側壁呈現岩土斷層）
  function createHillyIslandMesh(radius, seed, grassMat, cliffMat) {
    const group = new THREE.Group();
    const radialSegs = 28;
    const rings = 5;
    const vertices = [];
    const uvs = [];
    const indices = [];

    // 中心頂點 (idx 0)
    const centerY = getIslandTerrainHeight(0, 0, radius, seed);
    vertices.push(0, centerY, 0);
    uvs.push(0.5, 0.5);

    for (let ri = 1; ri <= rings; ri++) {
      const frac = ri / rings;
      for (let si = 0; si < radialSegs; si++) {
        const ang = (si / radialSegs) * Math.PI * 2;
        const wave = 1.0 + Math.sin(ang * 3 + seed * 1.7) * 0.045 + Math.cos(ang * 5 - seed * 2.3) * 0.025;
        const r = radius * frac * wave;
        const x = Math.cos(ang) * r;
        const z = Math.sin(ang) * r;
        const y = getIslandTerrainHeight(x, z, radius, seed);
        vertices.push(x, y, z);
        uvs.push(0.5 + (x / (radius * 2.2)), 0.5 + (z / (radius * 2.2)));
      }
    }

    // 中心扇形三角面
    for (let si = 0; si < radialSegs; si++) {
      const next = (si + 1) % radialSegs;
      indices.push(0, 1 + next, 1 + si);
    }
    // 外圍同心環四邊形
    for (let ri = 1; ri < rings; ri++) {
      const ringStart = 1 + (ri - 1) * radialSegs;
      const nextRingStart = 1 + ri * radialSegs;
      for (let si = 0; si < radialSegs; si++) {
        const next = (si + 1) % radialSegs;
        const a = ringStart + si;
        const b = ringStart + next;
        const c = nextRingStart + next;
        const d = nextRingStart + si;
        indices.push(a, b, c, a, c, d);
      }
    }

    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    topGeo.setIndex(indices);
    topGeo.computeVertexNormals();

    const topMesh = new THREE.Mesh(topGeo, grassMat);
    topMesh.receiveShadow = true;
    topMesh.castShadow = true;
    group.add(topMesh);

    // 側壁岩層斷面（連接草坡邊緣與金沙灘，營造立體地形剖面）
    const skirtGeo = createOrganicDiskGeometry(radius * 0.99, 0.56, radialSegs, seed, 0.045);
    const skirtMesh = new THREE.Mesh(skirtGeo, cliffMat);
    skirtMesh.position.y = 0.22;
    skirtMesh.receiveShadow = true;
    skirtMesh.castShadow = true;
    group.add(skirtMesh);

    return { group: group, topMesh: topMesh, skirtMesh: skirtMesh };
  }

  function buildThemeIslandMesh(islData, cfg, isIslandDimmed) {
    const group = new THREE.Group();
    group.position.set(islData.x, 0, islData.z);

    const R = islData.landRadius;
    const beachR = islData.beachRadius;
    const lagoonR = islData.lagoonRadius;
    const seed = islData.seed;
    const segs = 28;

    // 1. 海底暖米色沙床（半透明淺海下透視可見）
    const seabedGeo = createOrganicDiskGeometry(lagoonR, 0.25, segs, seed + 1, 0.055);
    const seabedMat = new THREE.MeshStandardMaterial({
      color: isIslandDimmed ? 0x64748b : 0xebd9b7,
      roughness: 0.95,
      flatShading: true
    });
    const seabedMesh = new THREE.Mesh(seabedGeo, seabedMat);
    seabedMesh.position.y = -0.82;
    group.add(seabedMesh);

    // 2. 半透明蒂芬妮藍綠淺海層
    const lagoonGeo = createOrganicDiskGeometry(lagoonR * 1.06, 0.14, segs, seed + 1, 0.055);
    const lagoonMat = new THREE.MeshStandardMaterial({
      color: isIslandDimmed ? 0x94a3b8 : 0x22d3ee,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.52,
      flatShading: true
    });
    const lagoonMesh = new THREE.Mesh(lagoonGeo, lagoonMat);
    lagoonMesh.position.y = -0.34;
    group.add(lagoonMesh);

    // 3. 海浪特效 2.0：海岸雙層交錯推湧拍岸浪花 (Shoreline Surf)
    for (let fLayer = 0; fLayer < 2; fLayer++) {
      const foamGeo = new THREE.RingGeometry(beachR * 0.98, beachR * 1.11, segs);
      const fPos = foamGeo.attributes.position;
      for (let i = 0; i < fPos.count; i++) {
        const fx = fPos.getX(i);
        const fy = fPos.getY(i);
        const ang = Math.atan2(fy, fx);
        const wave = 1.0 + Math.sin(ang * 3 + seed * 1.7) * 0.05 + Math.cos(ang * 5 - seed * 2.3) * 0.028;
        fPos.setX(i, fx * wave);
        fPos.setY(i, fy * wave);
      }
      const foamMat = new THREE.MeshBasicMaterial({
        color: fLayer === 0 ? 0xffffff : 0xbae6fd,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
        depthWrite: false
      });
      const foamMesh = new THREE.Mesh(foamGeo, foamMat);
      foamMesh.rotation.x = -Math.PI / 2;
      foamMesh.position.y = -0.25 + fLayer * 0.015;
      group.add(foamMesh);
      islandAnimations.push({ type: 'surf_wave', mesh: foamMesh, phase: seed + fLayer * Math.PI });
    }

    // 4. 暖陽金沙灘斜坡（含 sRGB 手繪顆粒漸層貼圖，不再泛白）
    const sandTex = createProceduralSkinTexture('sand_v11', '#facc15', '#d97706', 18);
    const beachGeo = createOrganicDiskGeometry(beachR, 0.44, segs, seed, 0.05);
    const beachMat = new THREE.MeshStandardMaterial({
      color: isIslandDimmed ? 0x94a3b8 : 0xffffff,
      map: isIslandDimmed ? null : sandTex,
      roughness: 0.92,
      flatShading: true
    });
    const beachMesh = new THREE.Mesh(beachGeo, beachMat);
    beachMesh.position.y = -0.14;
    beachMesh.receiveShadow = true;
    beachMesh.userData = { themeIslandId: islData.id };
    group.add(beachMesh);
    islandBannerTargets.push(beachMesh);

    // 5. 立體起伏丘陵草地 + 灰褐岩層側壁
    const grassTex = createProceduralSkinTexture('grass_v11_' + islData.id, cfg.grassTopHex, cfg.grassEdgeHex, 18);
    const grassMat = new THREE.MeshStandardMaterial({
      color: isIslandDimmed ? 0x94a3b8 : 0xffffff,
      map: isIslandDimmed ? null : grassTex,
      roughness: 0.86,
      flatShading: true
    });
    const cliffMat = new THREE.MeshStandardMaterial({
      color: isIslandDimmed ? 0x64748b : 0x78716c,
      roughness: 0.92,
      flatShading: true
    });

    const hilly = createHillyIslandMesh(R, seed, grassMat, cliffMat);
    hilly.topMesh.userData = { themeIslandId: islData.id };
    hilly.skirtMesh.userData = { themeIslandId: islData.id };
    group.add(hilly.group);
    islandBannerTargets.push(hilly.topMesh, hilly.skirtMesh);

    // 6. 島內暖色石板小徑（貼合丘陵起伏高度，告別泛白圓環）
    if (islData.units.length >= 2) {
      const roadR = R * 0.48;
      islData.roadRadius = roadR;
      const stoneCount = 22;
      const stoneMat = new THREE.MeshStandardMaterial({
        color: isIslandDimmed ? 0x64748b : cfg.roadColor,
        roughness: 0.9,
        flatShading: true
      });
      for (let st = 0; st < stoneCount; st++) {
        const ang = (st / stoneCount) * Math.PI * 2;
        const sx = Math.cos(ang) * roadR;
        const sz = Math.sin(ang) * roadR;
        const sy = getIslandTerrainHeight(sx, sz, R, seed);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.42), stoneMat);
        slab.position.set(sx, sy + 0.02, sz);
        slab.rotation.y = -ang;
        slab.receiveShadow = true;
        group.add(slab);
      }
    } else {
      islData.roadRadius = R * 0.45;
    }

    // 7. 島嶼夜間建築群暖色點光源（夜晚自動漸亮，讓建築與草坡有溫馨夜景）
    if (!getDeviceTier().lowPower && !isIslandDimmed) {
      const ptLight = new THREE.PointLight(0xfde68a, 0, R * 2.8, 1.6);
      ptLight.position.set(0, 3.6, 0);
      group.add(ptLight);
      islandNightLights.push(ptLight);
    }

    return group;
  }

  // 建立木造碼頭（含碼頭入口路燈、木樁、救生圈與木桶）
  function buildWoodenPier(islandGroup, islData, facingAngle, isDimmed) {
    const pierGroup = new THREE.Group();
    const startR = islData.beachRadius * 0.86;
    const pierLen = 2.10;
    const endR = startR + pierLen;

    const sx = Math.cos(facingAngle) * startR;
    const sz = Math.sin(facingAngle) * startR;
    const mx = Math.cos(facingAngle) * (startR + pierLen * 0.5);
    const mz = Math.sin(facingAngle) * (startR + pierLen * 0.5);
    const ex = Math.cos(facingAngle) * endR;
    const ez = Math.sin(facingAngle) * endR;

    const woodMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x64748b : 0xffffff, map: isDimmed ? null : createWoodPlankSkinTexture(), roughness: 0.88, flatShading: false });
    const postMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x475569 : 0x78350f, roughness: 0.9, flatShading: true });

    const deckPivot = new THREE.Group();
    deckPivot.position.set(mx, 0.08, mz);
    deckPivot.rotation.y = -facingAngle + Math.PI / 2;

    for (let p = 0; p < 6; p++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.09, 0.28), woodMat);
      plank.position.set(0, 0, (p - 2.5) * 0.34);
      plank.castShadow = true;
      deckPivot.add(plank);
    }
    for (let side of [-0.47, 0.47]) {
      for (let pz of [-0.75, 0.05, 0.85]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 6), postMat);
        post.position.set(side, -0.10, pz);
        deckPivot.add(post);
      }
    }
    // 救生圈與木桶
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.055, 6, 10),
      new THREE.MeshStandardMaterial({ color: isDimmed ? 0x94a3b8 : 0xef4444, flatShading: true })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0.32, 0.08, 0.72);
    deckPivot.add(ring);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.14, 0.28, 7),
      new THREE.MeshStandardMaterial({ color: 0xb45309, flatShading: true })
    );
    barrel.position.set(-0.30, 0.18, -0.55);
    deckPivot.add(barrel);

    // 碼頭入口復古路燈
    const pierLamp = createIslandStreetlight(isDimmed);
    pierLamp.position.set(0.54, 0.05, -0.82);
    pierLamp.rotation.y = Math.PI;
    deckPivot.add(pierLamp);

    pierGroup.add(deckPivot);
    islandGroup.add(pierGroup);

    islData.obstacles.push({ x: sx, z: sz, r: 1.25, type: 'pier' });

    return {
      worldTipX: islData.x + ex,
      worldTipZ: islData.z + ez,
      angle: facingAngle
    };
  }

  // 建立大島間「弧形跨海大橋」（整合日夜自動發光路燈）
  function buildCrossSeaBridge(islA, islB, isDimmed) {
    const dx = islB.x - islA.x;
    const dz = islB.z - islA.z;
    const centerDist = Math.hypot(dx, dz);
    const ang = Math.atan2(dz, dx);

    const startOffset = islA.landRadius * 0.90;
    const endOffset = islB.landRadius * 0.90;
    const span = centerDist - startOffset - endOffset;
    if (span <= 0.5) return;

    const x1 = islA.x + Math.cos(ang) * startOffset;
    const z1 = islA.z + Math.sin(ang) * startOffset;
    const x2 = islB.x - Math.cos(ang) * endOffset;
    const z2 = islB.z - Math.sin(ang) * endOffset;

    islA.obstacles.push({ x: Math.cos(ang) * startOffset, z: Math.sin(ang) * startOffset, r: 1.45, type: 'bridge_head' });
    islB.obstacles.push({ x: -Math.cos(ang) * endOffset, z: -Math.sin(ang) * endOffset, r: 1.45, type: 'bridge_head' });
    spatialRegistry.bridges.push({ x1: x1, z1: z1, x2: x2, z2: z2, width: 1.5 });

    const bridgeGroup = new THREE.Group();
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    bridgeGroup.position.set(mx, 0, mz);
    bridgeGroup.rotation.y = -ang + Math.PI / 2;

    const plankCount = Math.max(8, Math.floor(span / 0.55));
    const woodMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x64748b : 0xffffff, map: isDimmed ? null : createWoodPlankSkinTexture(), roughness: 0.85, flatShading: false });
    const railMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x94a3b8 : 0xd6d3d1, roughness: 0.75, flatShading: true });

    for (let i = 0; i <= plankCount; i++) {
      const t = i / plankCount;
      const localZ = (t - 0.5) * span;
      const archY = 0.45 + Math.sin(t * Math.PI) * 1.15;

      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.14, 0.46), woodMat);
      plank.position.set(0, archY, localZ);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridgeGroup.add(plank);

      if (i % 3 === 0 || i === plankCount) {
        for (let side of [-0.58, 0.58]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 6), railMat);
          post.position.set(side, archY + 0.28, localZ);
          bridgeGroup.add(post);

          if (i === 0 || i === plankCount || i === Math.floor(plankCount / 2)) {
            const lampMat = new THREE.MeshStandardMaterial({
              color: 0xfef3c7,
              emissive: 0xfacc15,
              emissiveIntensity: 0.25
            });
            const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), lampMat);
            lantern.position.set(side, archY + 0.60, localZ);
            bridgeGroup.add(lantern);
            if (!isDimmed) nightGlowMaterials.push(lampMat);

            const halo = new THREE.Mesh(
              new THREE.SphereGeometry(0.28, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0, depthWrite: false })
            );
            halo.position.set(side, archY + 0.60, localZ);
            bridgeGroup.add(halo);
            if (!isDimmed) nightHaloMeshes.push(halo);
          }
        }
        if (i > 0 && i < plankCount) {
          const pillar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.18, archY + 1.1, 6),
            new THREE.MeshStandardMaterial({ color: 0x64748b, flatShading: true })
          );
          pillar.position.set(0, (archY - 1.1) / 2, localZ);
          bridgeGroup.add(pillar);
        }
      }
    }

    scene.add(bridgeGroup);
    dynamicWorldMeshes.push(bridgeGroup);
  }

  // =========================================================================
  // 美術精進：流線尖頭渡輪與雙帆觀光帆船（含夜光圓窗、弧形帆與動態白色 V 字水痕）
  // =========================================================================
  function createBoatWakeMesh() {
    const wake = new THREE.Group();
    const wakeMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const leftLine = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 1.35), wakeMat);
    leftLine.rotation.x = -Math.PI / 2;
    leftLine.rotation.z = 0.26;
    leftLine.position.set(-0.32, 0.04, -1.25);
    const rightLine = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 1.35), wakeMat);
    rightLine.rotation.x = -Math.PI / 2;
    rightLine.rotation.z = -0.26;
    rightLine.position.set(0.32, 0.04, -1.25);
    wake.add(leftLine, rightLine);
    return wake;
  }

  function createDetailedFerryBoat(accentColorHex) {
    const boat = new THREE.Group();
    // 棉花糖柔霧材質渡輪
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.90, flatShading: false });
    const trimMat = new THREE.MeshStandardMaterial({ color: accentColorHex, emissive: accentColorHex, emissiveIntensity: 0.08, roughness: 0.88, flatShading: false });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.90, flatShading: false });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0xfff8fa, roughness: 0.92, flatShading: false });

    // 圓潤流線船身
    const hull = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 12), hullMat);
    hull.scale.set(0.78, 0.36, 1.72);
    hull.position.set(0, 0.14, 0.08);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.08, 16), deckMat);
    deck.scale.set(0.95, 1.0, 1.75);
    deck.position.set(0, 0.28, 0.05);
    boat.add(hull, deck);

    // 圓潤船艙與煙囪
    const cabin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.36, 16), cabinMat);
    cabin.scale.set(0.95, 1.0, 1.25);
    cabin.position.set(0, 0.46, -0.10);
    const roof = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10), trimMat);
    roof.scale.set(0.96, 0.32, 1.28);
    roof.position.set(0, 0.65, -0.10);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.26, 12), trimMat);
    chimney.position.set(0, 0.82, -0.18);
    boat.add(cabin, roof, chimney);

    // 船艙兩側夜間發光圓窗
    const winMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfacc15, emissiveIntensity: 0.35, flatShading: false });
    nightGlowMaterials.push(winMat);
    for (let side of [-0.28, 0.28]) {
      for (let wz of [-0.24, 0.04]) {
        const win = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), winMat);
        win.position.set(side, 0.48, wz);
        boat.add(win);
      }
    }

    boat.add(createBoatWakeMesh());
    return boat;
  }

  function createDetailedSailboat(sailColorHex) {
    const boat = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88, flatShading: false });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfff8fa, roughness: 0.90, flatShading: false });
    const sailMat = new THREE.MeshStandardMaterial({ color: sailColorHex, emissive: sailColorHex, emissiveIntensity: 0.08, roughness: 0.88, flatShading: false, side: THREE.DoubleSide });

    // 圓潤帆船船體
    const hull = new THREE.Mesh(new THREE.SphereGeometry(0.60, 18, 12), hullMat);
    hull.scale.set(0.76, 0.38, 1.85);
    hull.position.set(0, 0.14, 0.12);
    const trim = new THREE.Mesh(new THREE.SphereGeometry(0.61, 18, 10), stripeMat);
    trim.scale.set(0.78, 0.12, 1.86);
    trim.position.set(0, 0.24, 0.12);
    boat.add(hull, trim);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.85, 12), stripeMat);
    mast.position.set(0, 1.05, 0.05);
    boat.add(mast);

    // 鼓風棉花糖圓弧雙帆
    const mainSail = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 12, 0, Math.PI), sailMat);
    mainSail.scale.set(0.28, 1.05, 0.78);
    mainSail.position.set(0, 1.12, -0.24);
    const jibSail = new THREE.Mesh(new THREE.SphereGeometry(0.50, 14, 10, 0, Math.PI), stripeMat);
    jibSail.scale.set(0.24, 0.92, 0.65);
    jibSail.position.set(0, 0.92, 0.38);
    const topFlag = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.85, flatShading: false })
    );
    topFlag.scale.set(0.25, 0.55, 1.15);
    topFlag.position.set(0, 1.92, -0.14);
    boat.add(mainSail, jibSail, topFlag);

    boat.add(createBoatWakeMesh());
    return boat;
  }

  function buildFerryBoatRoute(pierHub, pierRemote, boatColorHex, phaseOffset) {
    const dx = pierRemote.worldTipX - pierHub.worldTipX;
    const dz = pierRemote.worldTipZ - pierHub.worldTipZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.6) return;

    const boat = new THREE.Group();
    const ferryFallback = createDetailedFerryBoat(boatColorHex);
    boat.add(ferryFallback);
    attachGLBPropToContainer('prop_ferry', boat, ferryFallback, 1.05, null);
    const ux = dx / dist;
    const uz = dz / dist;
    const pad = 1.22;
    const startX = pierHub.worldTipX + ux * pad;
    const startZ = pierHub.worldTipZ + uz * pad;
    const endX = pierRemote.worldTipX - ux * pad;
    const endZ = pierRemote.worldTipZ - uz * pad;

    scene.add(boat);
    dynamicWorldMeshes.push(boat);
    islandAnimations.push({
      type: 'ferry',
      mesh: boat,
      x1: startX, z1: startZ,
      x2: endX, z2: endZ,
      speed: 0.15,
      phase: phaseOffset
    });
  }

  // =========================================================================
  // 島嶼豐富微縮細節（多樣樹木 + 岩石造景 + 公園長椅 + 路燈 + 沙灘陽傘 + 海底鐵錨海星）
  // =========================================================================
  function populateIslandDetails(islandGroup, islData, treeStyle, isDimmed) {
    const R = islData.landRadius;
    const seed = islData.seed;
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, flatShading: true });

    // 1. 島內微縮灰岩塊群（參考圖特色：增加高低落差與自然岩層感）
    const rockMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x64748b : 0x78716c, roughness: 0.92, flatShading: true });
    for (let rk = 0; rk < 2; rk++) {
      for (let attempt = 0; attempt < 15; attempt++) {
        const ang = seededRandom(seed * 23 + rk * 17 + attempt) * Math.PI * 2;
        const rad = R * (0.62 + seededRandom(seed * 13 + rk + attempt) * 0.22);
        const rx = Math.cos(ang) * rad;
        const rz = Math.sin(ang) * rad;
        if (isLocalSpotClear(rx, rz, 0.72, islData.obstacles, 0.35)) {
          const ry = getIslandTerrainHeight(rx, rz, R, seed);
          const boulderCluster = new THREE.Group();
          boulderCluster.position.set(rx, ry, rz);
          const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), rockMat);
          mainRock.scale.set(1.2, 0.85, 1.0);
          mainRock.position.y = 0.25;
          mainRock.castShadow = true;
          const subRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), rockMat);
          subRock.position.set(0.45, 0.14, 0.25);
          boulderCluster.add(mainRock, subRock);
          islandGroup.add(boulderCluster);
          islData.obstacles.push({ x: rx, z: rz, r: 0.75, type: 'rock' });
          break;
        }
      }
    }

    // 2. 島內道路旁復古路燈與公園木頭長椅
    const lampCount = islData.units.length >= 2 ? 4 : 2;
    for (let l = 0; l < lampCount; l++) {
      const ang = (l / lampCount) * Math.PI * 2 + 0.25;
      const rad = islData.roadRadius + 0.42;
      const lx = Math.cos(ang) * rad;
      const lz = Math.sin(ang) * rad;
      if (isLocalSpotClear(lx, lz, 0.35, islData.obstacles, 0.22)) {
        const ly = getIslandTerrainHeight(lx, lz, R, seed);
        const lamp = createIslandStreetlight(isDimmed);
        lamp.position.set(lx, ly, lz);
        lamp.rotation.y = -ang + Math.PI;
        islandGroup.add(lamp);
        islData.obstacles.push({ x: lx, z: lz, r: 0.32, type: 'lamp' });

        // 每隔一盞路燈旁配一張復古公園木長椅
        if (l % 2 === 0) {
          const bx = Math.cos(ang + 0.22) * (rad + 0.2);
          const bz = Math.sin(ang + 0.22) * (rad + 0.2);
          if (isLocalSpotClear(bx, bz, 0.42, islData.obstacles, 0.2)) {
            const by = getIslandTerrainHeight(bx, bz, R, seed);
            const bench = new THREE.Group();
            bench.position.set(bx, by, bz);
            bench.rotation.y = -ang + Math.PI / 2;
            const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.22), trunkMat);
            seat.position.y = 0.16;
            const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.05), trunkMat);
            back.position.set(0, 0.28, -0.09);
            bench.add(seat, back);
            islandGroup.add(bench);
            islData.obstacles.push({ x: bx, z: bz, r: 0.42, type: 'bench' });
          }
        }
      }
    }

    // 3. 棉花糖柔霧多樣化樹木（圓潤椰子樹、蓬鬆雙球櫻花樹、棉花糖三層樹冠）與花叢
    const smoothTrunkMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.92, flatShading: false });
    const treeCount = Math.max(5, Math.floor(R * 1.5));
    const flowerColors = [0xf9a8d4, 0xfef08a, 0xf472b6, 0x7dd3fc];
    for (let t = 0; t < treeCount; t++) {
      for (let attempt = 0; attempt < 18; attempt++) {
        const ang = seededRandom(seed * 71 + t * 19 + attempt * 7) * Math.PI * 2;
        const rad = R * (0.62 + seededRandom(seed * 37 + t * 11 + attempt) * 0.26);
        const tx = Math.cos(ang) * rad;
        const tz = Math.sin(ang) * rad;

        if (isLocalSpotClear(tx, tz, 0.58, islData.obstacles, 0.30)) {
          const ty = getIslandTerrainHeight(tx, tz, R, seed);
          const tree = new THREE.Group();
          tree.position.set(tx, ty - 0.04, tz);
          const sc = 0.80 + seededRandom(seed + t * 5) * 0.36;
          tree.scale.setScalar(sc);

          const isSakura = (treeStyle === 'sakura') || (treeStyle === 'mixed' && t % 3 === 0);
          const isPalm = (treeStyle === 'palm') || (treeStyle === 'city' && t % 3 === 0);

          if (isPalm) {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.08, 12), smoothTrunkMat);
            trunk.position.y = 0.54;
            trunk.rotation.z = 0.14;
            tree.add(trunk);
            const leafMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x64748b : 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.06, roughness: 0.92, flatShading: false });
            for (let l = 0; l < 5; l++) {
              const la = (l / 5) * Math.PI * 2;
              const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), leafMat);
              leaf.scale.set(0.55, 1.45, 0.35);
              leaf.position.set(Math.cos(la) * 0.34 - 0.06, 1.04, Math.sin(la) * 0.34);
              leaf.rotation.z = -Math.cos(la) * 1.15;
              leaf.rotation.x = Math.sin(la) * 1.15;
              tree.add(leaf);
            }
          } else if (isSakura) {
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.55, 12), smoothTrunkMat);
            trunk.position.y = 0.27;
            tree.add(trunk);
            const crownMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x94a3b8 : 0xf472b6, emissive: 0xdb2777, emissiveIntensity: 0.05, roughness: 0.94, flatShading: false });
            const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12), crownMat);
            c1.position.y = 0.76;
            c1.castShadow = true;
            const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 10), crownMat);
            c2.position.set(0.22, 0.92, 0.12);
            tree.add(c1, c2);
          } else {
            // 棉花糖蓬鬆雙球雲朵綠樹（取代尖銳圓錐松樹）
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.48, 12), smoothTrunkMat);
            trunk.position.y = 0.24;
            tree.add(trunk);
            const pineMat = new THREE.MeshStandardMaterial({ color: isDimmed ? 0x64748b : 0x15803d, emissive: 0x14532d, emissiveIntensity: 0.04, roughness: 0.94, flatShading: false });
            const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), pineMat);
            c1.scale.set(1.05, 0.85, 1.05);
            c1.position.y = 0.68;
            c1.castShadow = true;
            const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), pineMat);
            c2.position.y = 1.04;
            tree.add(c1, c2);
          }

          islandGroup.add(tree);
          islData.obstacles.push({ x: tx, z: tz, r: 0.56, type: 'tree' });

          // 樹旁點綴圓滾滾棉花糖花叢
          if (t % 2 === 0) {
            const fCol = flowerColors[t % flowerColors.length];
            const bush = new THREE.Mesh(
              new THREE.SphereGeometry(0.21, 12, 10),
              new THREE.MeshStandardMaterial({ color: isDimmed ? 0x94a3b8 : fCol, emissive: fCol, emissiveIntensity: 0.08, roughness: 0.94, flatShading: false })
            );
            bush.scale.set(1.15, 0.82, 1.15);
            bush.position.set(tx + 0.35, ty + 0.12, tz + 0.28);
            islandGroup.add(bush);
          }
          break;
        }
      }
    }

    // 4. 金沙海岸配件：沙灘陽傘與擱淺小木舟（參考圖亮點）
    const beachAng = seed * 1.1;
    const umbX = Math.cos(beachAng) * (islData.beachRadius * 0.90);
    const umbZ = Math.sin(beachAng) * (islData.beachRadius * 0.90);
    if (isLocalSpotClear(umbX, umbZ, 0.65, islData.obstacles, 0.3)) {
      const umb = new THREE.Group();
      umb.position.set(umbX, 0.10, umbZ);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 5), trunkMat);
      pole.position.y = 0.36;
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        new THREE.MeshStandardMaterial({ color: isDimmed ? 0x94a3b8 : 0xffffff, map: isDimmed ? null : createStripedParasolTexture(), roughness: 0.88, flatShading: false })
      );
      top.position.y = 0.72;
      umb.add(pole, top);
      islandGroup.add(umb);
    }

    // 5. 半透明淺海海底生態：珊瑚、海草、海星與沉船鐵錨
    const coralColors = [0xf472b6, 0xa855f7, 0x10b981, 0xfb923c];
    for (let c = 0; c < 7; c++) {
      const ca = (c / 7) * Math.PI * 2 + seed * 0.3;
      const cr = islData.beachRadius + 0.55 + seededRandom(seed + c * 9) * 0.95;
      const coral = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.22 + (c % 2) * 0.10, 0),
        new THREE.MeshStandardMaterial({ color: isDimmed ? 0x64748b : coralColors[c % coralColors.length], flatShading: true })
      );
      coral.position.set(Math.cos(ca) * cr, -0.66, Math.sin(ca) * cr);
      islandGroup.add(coral);
    }

    // 海底沉船小鐵錨
    const ancAng = seed * 2.1 + 1.2;
    const ancR = islData.beachRadius + 1.15;
    const anchor = new THREE.Group();
    anchor.position.set(Math.cos(ancAng) * ancR, -0.68, Math.sin(ancAng) * ancR);
    anchor.rotation.x = Math.PI / 2;
    anchor.rotation.z = seed;
    const ancMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, flatShading: true });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.08), ancMat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.08), ancMat);
    bar.position.y = -0.22;
    anchor.add(shaft, bar);
    islandGroup.add(anchor);
  }

  function createFallbackLandmark() {
    const group = new THREE.Group();
    const hall = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.9, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, flatShading: true })
    );
    hall.position.y = 0.58;
    hall.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 0.7, 4),
      new THREE.MeshStandardMaterial({ color: 0x7c3aed, flatShading: true })
    );
    roof.position.y = 1.38;
    roof.rotation.y = Math.PI / 4;
    group.add(hall, roof);
    return group;
  }

  // =========================================================================
  // 站點通關旗幟升級：金頂雙色旗桿 + 隨風波浪飄揚三角錦旗 + 立體金星 + 地面光環
  // =========================================================================
  function createVictoryFlag(phaseOffset) {
    const flagGroup = new THREE.Group();

    // 金色頂珠與雙色旗桿
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.5 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 2.25, 10), poleMat);
    pole.position.y = 1.12;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), goldMat);
    finial.position.y = 2.28;
    flagGroup.add(pole, finial);

    // 多段細分三角錦旗網格（旗面頂點隨時間產生自然波浪飄動）
    const segX = 10, segY = 4;
    const flagW = 1.05, flagH = 0.58;
    const verts = [];
    const baseVerts = [];
    const colors = [];
    const indices = [];

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0(旗桿側) -> 1(旗尾尖端)
      const x = 0.05 + u * flagW;
      const taper = 1.0 - u * 0.72; // 漸收成皇家三角燕尾旗
      for (let iy = 0; iy <= segY; iy++) {
        const v = (iy / segY) - 0.5; // -0.5 ~ 0.5
        const y = 1.88 + v * flagH * taper;
        verts.push(x, y, 0);
        baseVerts.push(x, y, 0);

        // 紅金雙色滾邊漸層
        const isBorder = (iy === 0 || iy === segY || u > 0.82);
        if (isBorder) {
          colors.push(0.96, 0.25, 0.37); // 皇家緋紅滾邊
        } else {
          colors.push(0.98, 0.80, 0.08); // 榮耀金黃旗面
        }
      }
    }
    for (let ix = 0; ix < segX; ix++) {
      for (let iy = 0; iy < segY; iy++) {
        const a = ix * (segY + 1) + iy;
        const b = (ix + 1) * (segY + 1) + iy;
        const c = (ix + 1) * (segY + 1) + (iy + 1);
        const d = ix * (segY + 1) + (iy + 1);
        indices.push(a, b, c, a, c, d);
      }
    }

    const bannerGeo = new THREE.BufferGeometry();
    bannerGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    bannerGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    bannerGeo.setIndex(indices);
    bannerGeo.computeVertexNormals();

    const bannerMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.32,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    flagGroup.add(bannerMesh);

    // 旗桿頂端漂浮小金星徽章
    const starBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
    starBadge.position.set(0.38, 1.88, 0.06);
    flagGroup.add(starBadge);

    // 地面通關金色光環波紋
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.34, 18),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.16;
    flagGroup.add(baseRing);

    wavingFlags.push({
      mesh: bannerMesh,
      baseVerts: baseVerts,
      starBadge: starBadge,
      baseRing: baseRing,
      phase: phaseOffset || 0
    });

    return flagGroup;
  }

  // 建立垂直漸層淡出光束貼圖（底部地面光源聚光亮起 -> 向上擴散至高空自然淡出為 0）
  function createUpwardBeamAlphaTexture() {
    if (proceduralTextureCache['beam_alpha_v22']) return proceduralTextureCache['beam_alpha_v22'];
    const w = 64, h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    // Canvas y=0 對應圓錐頂端（高空，透明淡出），y=h 對應圓錐底部（地面聚光點，明亮）
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.00, 'rgba(255, 255, 255, 0.0)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.28)');
    grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(1.00, 'rgba(255, 255, 255, 1.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    proceduralTextureCache['beam_alpha_v22'] = tex;
    return tex;
  }

  // =========================================================================
  // 整座主題島 100 分制霸獎勵：
  // 1. 白天／夜晚皆可見的「地面實體冠軍獎盃座＋漂浮旋轉金冠」
  // 2. 由地面小光點 (r=0.22) 向上閃射擴散至天空 (r=2.8) 的雙層極光光束（白天自動隱藏，黃昏與夜晚漸亮）
  // =========================================================================
  function buildIslandMasteryReward(islandGroup, islData) {
    const rewardGroup = new THREE.Group();
    const topY = getIslandTerrainHeight(0, 0, islData.landRadius, islData.seed);
    rewardGroup.position.set(0, topY + 0.04, 0);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.65
    });

    // 地面大理石冠軍底座與小光環（白天實體地標，穩穩扎根於島心）
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.62, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, metalness: 0.1 })
    );
    plinth.position.y = 0.12;
    plinth.castShadow = true;
    rewardGroup.add(plinth);

    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.10, 10, 20), goldMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = islData.id === 'review' ? 4.45 : 3.85;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.30, 0), goldMat);
    gem.position.y = crown.position.y + 0.42;
    rewardGroup.add(crown, gem);

    // 由地面小光點 (bottom radius = 0.20) 向天空擴散 (top radius = 2.85) 的雙層極光光束
    const beamAlpha = createUpwardBeamAlphaTexture();
    const outerBeamMat = new THREE.MeshBasicMaterial({
      color: islData.cfg.grassColor,
      alphaMap: beamAlpha,
      transparent: true,
      opacity: 0, // 由日夜系統動態控制：白天為 0（不突兀），黃昏與夜晚漸亮
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const outerBeam = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 0.20, 16.5, 22, 1, true), outerBeamMat);
    outerBeam.position.y = 8.35;

    const innerBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      alphaMap: beamAlpha,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const innerBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.10, 14.5, 16, 1, true), innerBeamMat);
    innerBeam.position.y = 7.35;

    rewardGroup.add(outerBeam, innerBeam);
    islandRewardBeacons.push({
      crown: crown,
      gem: gem,
      baseCrownY: crown.position.y,
      outerBeamMat: outerBeamMat,
      innerBeamMat: innerBeamMat,
      phase: islData.seed
    });

    islandGroup.add(rewardGroup);
  }

  // =========================================================================
  // 全部島嶼過關終極獎勵：跨海七彩立體彩虹橋 + 主島環繞慶典煙火秀
  // =========================================================================
  function buildGrandAllClearCelebration(extentRadius) {
    const celGroup = new THREE.Group();
    const rainbowR = Math.max(22, extentRadius * 0.92);
    const rainbowColors = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8, 0x8b5cf6];

    // 1. 橫跨群島上空的立體七彩彩虹拱橋
    const rainbowPivot = new THREE.Group();
    rainbowColors.forEach(function(colHex, idx) {
      const tubeR = 0.24;
      const arcR = rainbowR - idx * 0.42;
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(arcR, tubeR, 8, 48, Math.PI),
        new THREE.MeshBasicMaterial({
          color: colHex,
          transparent: true,
          opacity: 0.52,
          depthWrite: false
        })
      );
      rainbowPivot.add(arc);
    });
    rainbowPivot.position.set(0, -0.5, -4.0);
    rainbowPivot.rotation.y = 0.22;
    celGroup.add(rainbowPivot);

    // 2. 中央榮耀主島上空 4 組循環施放的低多邊形彩色煙火
    const fwColors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0xc084fc];
    for (let f = 0; f < 4; f++) {
      const fwPivot = new THREE.Group();
      const ang = (f / 4) * Math.PI * 2 + 0.4;
      fwPivot.position.set(Math.cos(ang) * 7.5, 9.5 + (f % 2) * 2.2, Math.sin(ang) * 7.5);
      const sparks = [];
      const sparkMat = new THREE.MeshBasicMaterial({
        color: fwColors[f],
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      for (let p = 0; p < 14; p++) {
        const phi = Math.acos(1 - 2 * ((p + 0.5) / 14));
        const theta = Math.PI * (1 + Math.sqrt(5)) * p;
        const dir = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        );
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), sparkMat);
        fwPivot.add(dot);
        sparks.push({ mesh: dot, dir: dir });
      }
      celGroup.add(fwPivot);
      grandCelebrationItems.push({
        type: 'firework',
        pivot: fwPivot,
        sparks: sparks,
        mat: sparkMat,
        phase: f * 0.65
      });
    }

    scene.add(celGroup);
    dynamicWorldMeshes.push(celGroup);
  }

  // =========================================================================
  // 核心渲染入口：7 大主題群島 + 立體起伏地形 + 路燈與建築夜景 + 精緻船鳥
  // =========================================================================
  window.render3DWorldFromCatalog = function(catalog, progressMap, categoryFilter) {
    const ok = init3DEngine();
    if (!ok) return;
    onWindowResize();

    const filter = categoryFilter || 'all';

    dynamicWorldMeshes.forEach(function(m) {
      if (m.parent) m.parent.remove(m);
    });
    dynamicWorldMeshes.length = 0;
    themeIslands.length = 0;
    stationEntries.length = 0;
    islandAnimations.length = 0;
    clickableTargets.length = 0;
    islandBannerTargets.length = 0;
    nightGlowMaterials.length = 0;
    nightHaloMeshes.length = 0;
    islandNightLights.length = 0;
    wavingFlags.length = 0;
    islandRewardBeacons.length = 0;
    grandCelebrationItems.length = 0;
    dynamicWakeRings.forEach(function(wr) { if (wr.mesh && wr.mesh.parent) wr.mesh.parent.remove(wr.mesh); });
    dynamicWakeRings.length = 0;
    spatialRegistry.islands.length = 0;
    spatialRegistry.bridges.length = 0;
    selectedStationIndex = -1;
    focusedThemeIslandId = null;

    const labelContainer = document.getElementById('world-3d-labels');
    if (labelContainer) labelContainer.innerHTML = '';

    const list = Array.isArray(catalog) ? catalog : [];
    if (!list.length) return;

    const groupedMap = {};
    list.forEach(function(unit) {
      const tid = getThemeIslandIdForCategory(unit.category);
      if (!groupedMap[tid]) groupedMap[tid] = [];
      groupedMap[tid].push(unit);
    });
    if (!groupedMap.review) groupedMap.review = [];

    const activeIslandList = [];
    const orderKeys = ['review', 'lesson', 'phonics', 'story', 'dailytalk', 'festival', 'numbers'];
    orderKeys.forEach(function(key, kIdx) {
      if (key !== 'review' && (!groupedMap[key] || groupedMap[key].length === 0)) return;
      const cfg = THEME_ISLAND_CONFIGS[key];
      const units = groupedMap[key] || [];
      const uCount = units.length;
      const landR = Math.min(8.4, cfg.baseRadius + Math.max(0, uCount - 1) * cfg.perUnitRadius);
      const beachR = landR + 0.78;
      const lagoonR = beachR + 1.90;

      activeIslandList.push({
        id: key,
        cfg: cfg,
        units: units,
        seed: kIdx + 1.5,
        x: 0,
        z: 0,
        landRadius: landR,
        beachRadius: beachR,
        lagoonRadius: lagoonR,
        safeSeaRadius: lagoonR + 1.8,
        obstacles: []
      });
    });

    const hubIsland = activeIslandList[0];
    const outerIslands = activeIslandList.slice(1);

    outerIslands.forEach(function(isl) {
      const channelGap = (isl.cfg.connection === 'bridge') ? 5.8 : 8.4;
      const dist = hubIsland.landRadius + isl.landRadius + channelGap;
      isl.x = Math.cos(isl.cfg.preferredAngle) * dist;
      isl.z = Math.sin(isl.cfg.preferredAngle) * dist;
    });

    for (let iter = 0; iter < 12; iter++) {
      for (let i = 0; i < outerIslands.length; i++) {
        for (let j = i + 1; j < outerIslands.length; j++) {
          const a = outerIslands[i];
          const b = outerIslands[j];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dz) || 0.01;
          const minSep = a.lagoonRadius + b.lagoonRadius + 3.2;
          if (dist < minSep) {
            const push = (minSep - dist) * 0.5;
            const nx = dx / dist;
            const nz = dz / dist;
            a.x -= nx * push;
            a.z -= nz * push;
            b.x += nx * push;
            b.z += nz * push;
          }
        }
        const isl = outerIslands[i];
        const minHubDist = hubIsland.lagoonRadius + isl.lagoonRadius + (isl.cfg.connection === 'bridge' ? 2.4 : 4.6);
        const curHubDist = Math.hypot(isl.x, isl.z) || 0.01;
        if (curHubDist < minHubDist) {
          isl.x = (isl.x / curHubDist) * minHubDist;
          isl.z = (isl.z / curHubDist) * minHubDist;
        }
      }
    }

    let maxExtent = 20;
    activeIslandList.forEach(function(isl) {
      const ext = Math.hypot(isl.x, isl.z) + isl.lagoonRadius;
      if (ext > maxExtent) maxExtent = ext;
      spatialRegistry.islands.push(isl);
    });
    spatialRegistry.maxArchipelagoExtent = maxExtent;
    rebuildOuterMountainRing(maxExtent + 32);

    const catTagPrefixMap = {
      lesson1: '[L1] ', lesson2: '[L2] ', lesson3: '[L3] ', lesson4: '[L4] ',
      topic1_story: '[T1 Story] ', topic2_story: '[T2 Story] ', numbers: '[123] '
    };

    activeIslandList.forEach(function(isl) {
      let matchedInIsland = 0;
      isl.units.forEach(function(u) {
        if (checkUnitMatchesFilter(u, filter)) matchedInIsland++;
      });
      const isIslandDimmed = (filter !== 'all' && matchedInIsland === 0 && isl.units.length > 0);

      const islandGroup = buildThemeIslandMesh(isl, isl.cfg, isIslandDimmed);
      isl.group = islandGroup;
      scene.add(islandGroup);
      dynamicWorldMeshes.push(islandGroup);

      if (isl.id !== 'review') {
        if (isl.cfg.connection === 'bridge') {
          buildCrossSeaBridge(hubIsland, isl, isIslandDimmed);
        } else {
          const angToIsland = Math.atan2(isl.z - hubIsland.z, isl.x - hubIsland.x);
          const angToHub = angToIsland + Math.PI;
          const hubPier = buildWoodenPier(hubIsland.group, hubIsland, angToIsland, false);
          const remotePier = buildWoodenPier(islandGroup, isl, angToHub, isIslandDimmed);
          buildFerryBoatRoute(hubPier, remotePier, isl.cfg.grassColor, isl.seed * 1.3);
        }
      }

      const uLen = isl.units.length;
      const stationRingR = uLen === 1 ? 0 : Math.min(isl.landRadius * 0.56, 1.75 + uLen * 0.52);

      isl.units.forEach(function(unit, uIdx) {
        const isMatch = checkUnitMatchesFilter(unit, filter);
        const isDimmed = !isMatch;
        const unitProg = (progressMap && progressMap[unit.id]) ? progressMap[unit.id] : {};
        const allMissions = typeof getAvailableMissionsForUnit === 'function' ? getAvailableMissionsForUnit(unit) : [];
        const scoredOnly = allMissions.filter(function(m) { return m && m.isScored; });
        const availableMissions = scoredOnly.length > 0 ? scoredOnly : allMissions;
        const totalMissions = availableMissions.length > 0 ? availableMissions.length : 1;
        // 嚴格 100 分滿分制霸判定：逐一檢查該站每個任務是否都取得 100 分
        let perfectCount = 0;
        if (availableMissions.length > 0) {
          availableMissions.forEach(function(m) {
            const mKey = (typeof m === 'string') ? m : (m.id || m.mode || m.key);
            const rec = mKey ? unitProg[mKey] : null;
            if (rec) {
              const bestVal = Math.max(
                Number(rec.score || 0),
                Number(rec.bestScore || 0),
                Number(rec.accuracy || 0)
              );
              if (bestVal >= 100) perfectCount++;
            }
          });
        } else {
          Object.values(unitProg).forEach(function(rec) {
            if (rec) {
              const bestVal = Math.max(Number(rec.score || 0), Number(rec.bestScore || 0), Number(rec.accuracy || 0));
              if (bestVal >= 100) perfectCount++;
            }
          });
        }
        const isCompleted = totalMissions > 0 && perfectCount >= totalMissions;

        let lx = 0, lz = 0;
        if (uLen > 1) {
          const sAng = (uIdx / uLen) * Math.PI * 2 + 0.45;
          lx = Math.cos(sAng) * stationRingR;
          lz = Math.sin(sAng) * stationRingR;
        }
        const terrainY = getIslandTerrainHeight(lx, lz, isl.landRadius, isl.seed);

        isl.obstacles.push({ x: lx, z: lz, r: 1.55, type: 'station' });

        const stationIdx = stationEntries.length;
        const stationGroup = new THREE.Group();
        stationGroup.position.set(lx, terrainY - 0.04, lz);

        // 圓潤砌石台階底座 + 柔和接地陰影貼片（讓地標建築穩穩扎根於島嶼）
        const padMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(1.20, 1.38, 0.34, 20),
          new THREE.MeshStandardMaterial({ color: isDimmed ? 0x64748b : isl.cfg.padColor, roughness: 0.92, flatShading: false })
        );
        padMesh.position.y = -0.02;
        padMesh.receiveShadow = true;
        padMesh.castShadow = true;
        padMesh.userData = { unitId: unit.id, stationIndex: stationIdx };
        stationGroup.add(padMesh);
        if (!isDimmed) clickableTargets.push(padMesh);

        const contactShadow = new THREE.Mesh(
          new THREE.CircleGeometry(1.12, 20),
          new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.22, depthWrite: false })
        );
        contactShadow.rotation.x = -Math.PI / 2;
        contactShadow.position.y = 0.155;
        stationGroup.add(contactShadow);

        const fallback = createFallbackLandmark();
        fallback.traverse(function(c) {
          if (c.isMesh) {
            c.userData = { unitId: unit.id, stationIndex: stationIdx };
            if (!isDimmed) clickableTargets.push(c);
          }
        });
        stationGroup.add(fallback);

        const glbUrl = LANDMARK_GLB_FILES[unit.category];
        if (glbUrl) {
          loadGLBTemplate(glbUrl, function(templateScene) {
            if (islandGroup.parent === scene) {
              applyGLBInstanceToStation(templateScene, stationGroup, unit.id, stationIdx, unit.category, isDimmed, fallback);
            }
          });
        }

        if (isCompleted) {
          isl.completedCount = (isl.completedCount || 0) + 1;
          const flag = createVictoryFlag(stationIdx * 0.9);
          flag.position.set(0.95, 0.16, 0.72);
          stationGroup.add(flag);
        }

        let labelObj = null;
        const tagDiv = document.createElement('div');
        tagDiv.className = 'island-floating-tag ' + (isCompleted ? 'stamped' : '');
        tagDiv.style.opacity = isDimmed ? '0.3' : '1';
        tagDiv.style.pointerEvents = isDimmed ? 'none' : 'auto';
        tagDiv.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
        const prefix = catTagPrefixMap[unit.category] || '';
        const shortTitle = prefix + unit.title.replace(/^Topic \d+\s*-?\s*/i, '');
        const badgeStr = isCompleted ? '🚩 100分滿分制霸' : ('💯 ' + perfectCount + '/' + totalMissions + ' 關滿分');
        tagDiv.innerHTML = '<div class="island-tag-title">' + shortTitle + '</div><div class="island-tag-badge">' + badgeStr + '</div>';
        tagDiv.addEventListener('pointerdown', function(e) { e.stopPropagation(); });
        tagDiv.addEventListener('click', function(e) {
          e.stopPropagation();
          focusOnStation(stationIdx, true);
        });

        if (typeof THREE.CSS2DObject === 'function') {
          labelObj = new THREE.CSS2DObject(tagDiv);
          labelObj.position.set(0, 3.35, 0);
          stationGroup.add(labelObj);
        }

        islandGroup.add(stationGroup);
        stationEntries.push({
          unit: unit,
          themeIslandId: isl.id,
          worldX: isl.x + lx,
          worldZ: isl.z + lz,
          labelObj: labelObj,
          tagDiv: tagDiv,
          isDimmed: isDimmed
        });
      });

      populateIslandDetails(islandGroup, isl, isl.cfg.treeStyle, isIslandDimmed);

      if (isl.units.length > 0 && typeof THREE.CSS2DObject === 'function') {
        const bannerDiv = document.createElement('div');
        bannerDiv.className = 'theme-island-banner';
        bannerDiv.style.cssText = [
          'background: rgba(15, 23, 42, 0.86);',
          'color: #ffffff;',
          'padding: 6px 14px;',
          'border-radius: 999px;',
          'font-weight: 900;',
          'font-size: 13px;',
          'border: 2px solid rgba(255,255,255,0.85);',
          'box-shadow: 0 6px 18px rgba(0,0,0,0.28);',
          'cursor: pointer;',
          'white-space: nowrap;',
          'transition: opacity 0.25s ease, transform 0.25s ease;'
        ].join('');
        bannerDiv.innerHTML = isl.cfg.name + ' <span style="color:#fde047;font-size:11px;">(' + isl.units.length + ' 站)</span>';
        bannerDiv.addEventListener('pointerdown', function(e) { e.stopPropagation(); });
        bannerDiv.addEventListener('click', function(e) {
          e.stopPropagation();
          focusOnThemeIsland(isl.id);
        });
        const bannerObj = new THREE.CSS2DObject(bannerDiv);
        bannerObj.position.set(0, 5.2, 0);
        islandGroup.add(bannerObj);
        isl.bannerDiv = bannerDiv;
      }

      // 檢查整座主題島是否全部關卡過關 -> 升起冠軍皇冠與極光光柱，並更新大招牌徽章
      const isIslandMastered = (isl.units.length > 0 && (isl.completedCount || 0) >= isl.units.length);
      isl.isMastered = isIslandMastered;
      if (isIslandMastered) {
        buildIslandMasteryReward(islandGroup, isl);
        if (isl.bannerDiv) {
          isl.bannerDiv.style.borderColor = '#facc15';
          isl.bannerDiv.style.boxShadow = '0 0 18px rgba(250, 204, 21, 0.75)';
          isl.bannerDiv.innerHTML = '👑 ' + isl.cfg.name + ' <span style="color:#fde047;font-size:11px;">(全制霸!)</span>';
        }
      }

      themeIslands.push(isl);
    });

    // 檢查是否全部島嶼過關（全冊制霸大獎：七彩彩虹橋 + 慶典煙火秀）
    const totalStationsAll = stationEntries.length;
    const totalCompletedAll = stationEntries.filter(function(st) {
      return st.tagDiv && st.tagDiv.classList.contains('stamped');
    }).length;
    if (totalStationsAll > 0 && totalCompletedAll >= totalStationsAll) {
      buildGrandAllClearCelebration(maxExtent);
    }

    // 外圍深海雙帆觀光帆船（嚴格巡航於安全深海帶，絕不穿模）
    const safeOrbitR = maxExtent + 6.8;
    const sailColors = [0xf43f5e, 0xfbbf24];
    for (let s = 0; s < 2; s++) {
      const boat = new THREE.Group();
      const sailFallback = createDetailedSailboat(sailColors[s]);
      boat.add(sailFallback);
      const sailTints = [
        null,                    // 第 1 艘：原版珊瑚紅白條紋帆
        [0xfacc15, 0x38bdf8]     // 第 2 艘：向日葵金黃＋水藍條紋帆
      ];
      attachGLBPropToContainer('prop_sailboat', boat, sailFallback, 1.12, null, sailTints[s]);
      scene.add(boat);
      dynamicWorldMeshes.push(boat);
      islandAnimations.push({
        type: 'sailboat',
        mesh: boat,
        radius: safeOrbitR + s * 3.8,
        speed: s === 0 ? 0.082 : -0.070,
        phase: s * Math.PI
      });
    }

    // 深海巡游噴水鯨魚（軌道內縮 2.5 單位遠離外圍山腳，並貼近安全深海帶）
    for (let w = 0; w < 2; w++) {
      const whaleObj = createDeepSeaWhale();
      scene.add(whaleObj.mesh);
      dynamicWorldMeshes.push(whaleObj.mesh);
      islandAnimations.push({
        type: 'whale',
        mesh: whaleObj.mesh,
        tailPivot: whaleObj.tailPivot,
        spoutDrops: whaleObj.spoutDrops,
        radius: Math.max(maxExtent + 4.3, safeOrbitR - 2.5) + w * 3.8,
        speed: w === 0 ? -0.055 : 0.048,
        phase: w * Math.PI + 0.8
      });
    }

    // 立即同步一次當前時間的日夜燈光強度
    syncNightLighting(currentNightFactor);

    if (filter !== 'all') {
      const firstMatchIdx = stationEntries.findIndex(function(it) { return !it.isDimmed; });
      if (firstMatchIdx !== -1) focusOnStation(firstMatchIdx, false);
    }
  };

  function syncNightLighting(nightFactor) {
    currentNightFactor = nightFactor;
    nightGlowMaterials.forEach(function(mat) {
      mat.emissiveIntensity = 0.12 + nightFactor * 1.35;
    });
    nightHaloMeshes.forEach(function(halo) {
      halo.material.opacity = nightFactor * 0.34;
    });
    islandNightLights.forEach(function(pt) {
      pt.intensity = nightFactor * 1.25;
    });
  }

  function checkUnitMatchesFilter(unit, filter) {
    if (filter === 'all') return true;
    if (filter === 'lesson_all') return /^lesson[1-4]$/.test(unit.category);
    if (filter === 'story_all') return unit.category === 'topic1_story' || unit.category === 'topic2_story';
    if (filter.startsWith('unit:')) return unit.id === filter.slice(5);
    return unit.category === filter;
  }

  function focusOnThemeIsland(themeIslandId) {
    const isl = themeIslands.find(function(t) { return t.id === themeIslandId; });
    if (!isl) return;
    focusedThemeIslandId = isl.id;
    selectedStationIndex = -1;
    stationEntries.forEach(function(st) { st.tagDiv.classList.remove('active'); });
    if (typeof window.closeStationPreview === 'function') window.closeStationPreview();

    const cfg = getDeviceTier();
    cameraGoalTarget.set(isl.x, cfg.islandFocusOffset.targetDy, isl.z);
    cameraGoalPos.set(
      isl.x + cfg.islandFocusOffset.dx,
      cfg.islandFocusOffset.dy + isl.landRadius * 0.4,
      isl.z + cfg.islandFocusOffset.dz + isl.landRadius * 0.5
    );
    isCameraAutoFlying = true;
  }

  function focusOnStation(index, openPreview) {
    if (!stationEntries[index]) return;
    selectedStationIndex = index;
    const target = stationEntries[index];
    focusedThemeIslandId = target.themeIslandId;

    stationEntries.forEach(function(it, i) {
      it.tagDiv.classList.toggle('active', i === index);
    });

    const cfg = getDeviceTier();
    cameraGoalTarget.set(target.worldX + cfg.stationFocusOffset.dx * 0.4, cfg.stationFocusOffset.targetDy, target.worldZ);
    cameraGoalPos.set(
      target.worldX + cfg.stationFocusOffset.dx,
      cfg.stationFocusOffset.dy,
      target.worldZ + cfg.stationFocusOffset.dz
    );
    isCameraAutoFlying = true;

    if (openPreview && typeof window.openStationPreviewDrawer === 'function') {
      window.openStationPreviewDrawer(target.unit.id);
    }
  }

  window.navigate3DIsland = function(delta) {
    if (!stationEntries.length) return;
    const activeIndices = stationEntries
      .map(function(it, i) { return it.isDimmed ? -1 : i; })
      .filter(function(i) { return i !== -1; });
    const pool = activeIndices.length ? activeIndices : stationEntries.map(function(_, i) { return i; });
    const curPos = pool.indexOf(selectedStationIndex);
    const nextPoolIdx = curPos === -1 ? 0 : (curPos + delta + pool.length) % pool.length;
    focusOnStation(pool[nextPoolIdx], true);
  };

  window.reset3DCameraView = function() {
    selectedStationIndex = -1;
    focusedThemeIslandId = null;
    stationEntries.forEach(function(it) { it.tagDiv.classList.remove('active'); });
    const cfg = getDeviceTier();
    if (cameraGoalTarget) cameraGoalTarget.set(cfg.overviewTarget.x, cfg.overviewTarget.y, cfg.overviewTarget.z);
    if (cameraGoalPos) cameraGoalPos.set(cfg.overviewPos.x, cfg.overviewPos.y, cfg.overviewPos.z);
    isCameraAutoFlying = true;
    if (typeof window.closeStationPreview === 'function') window.closeStationPreview();
  };

  function bindInteractionEvents(domElem) {
    domElem.addEventListener('pointerdown', function(e) {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    domElem.addEventListener('pointerup', function(e) {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6 || !raycaster || !camera) return;
      const rect = domElem.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const stationHits = raycaster.intersectObjects(clickableTargets, false);
      if (stationHits.length > 0) {
        const idx = stationHits[0].object.userData.stationIndex;
        if (typeof idx === 'number') {
          focusOnStation(idx, true);
          return;
        }
      }
      const islandHits = raycaster.intersectObjects(islandBannerTargets, false);
      if (islandHits.length > 0) {
        const tid = islandHits[0].object.userData.themeIslandId;
        if (tid) focusOnThemeIsland(tid);
      }
    });
  }

  function applyRealTimeToScene() {
    if (!isAutoRealTime) return;
    const now = new Date();
    const hourFloat = now.getHours() + now.getMinutes() / 60;
    const slider = document.getElementById('day-night-slider');
    if (slider) slider.value = hourFloat.toFixed(1);
    renderAtmosphere(hourFloat, currentWeatherMode, now);
  }

  function startRealTimeClockSync() {
    applyRealTimeToScene();
    if (realTimeInterval) clearInterval(realTimeInterval);
    realTimeInterval = setInterval(applyRealTimeToScene, 60000);
  }

  window.toggleAutoRealTime = function(enabled) {
    isAutoRealTime = !!enabled;
    const chk = document.getElementById('auto-realtime-chk');
    if (chk) chk.checked = isAutoRealTime;
    if (isAutoRealTime) applyRealTimeToScene();
  };

  window.set3DTimeOfDay = function(hour) {
    isAutoRealTime = false;
    const chk = document.getElementById('auto-realtime-chk');
    if (chk) chk.checked = false;
    renderAtmosphere(parseFloat(hour), currentWeatherMode, new Date());
  };

  window.set3DWeather = function(mode, sourceText) {
    currentWeatherMode = mode || 'sunny';
    if (sourceText) currentWeatherSourceLabel = sourceText;
    document.querySelectorAll('.weather-mode-btn').forEach(function(btn) {
      btn.classList.toggle('active', btn.dataset.weather === currentWeatherMode);
    });
    const statusEl = document.getElementById('weather-status-label');
    const modeNames = { sunny: '☀️ 晴天', cloudy: '☁️ 陰天', rainy: '🌧️ 雨天' };
    if (statusEl) {
      statusEl.textContent = (modeNames[currentWeatherMode] || '☀️ 晴天') + (currentWeatherSourceLabel ? '（' + currentWeatherSourceLabel + '）' : '');
    }
    const slider = document.getElementById('day-night-slider');
    const hour = isAutoRealTime ? (new Date().getHours() + new Date().getMinutes() / 60) : (slider ? parseFloat(slider.value) : 11.5);
    renderAtmosphere(hour, currentWeatherMode, new Date());
  };

  window.fetchLiveSchoolWeather = function() {
    const schoolCfg = (typeof ACTIVE_SCHOOL !== 'undefined') ? ACTIVE_SCHOOL : {
      locationName: '南投縣埔里鎮',
      cwaLocationName: '埔里鎮',
      cwaDatasetId: 'F-D0047-021',
      lat: 23.9663,
      lon: 120.9695
    };
    const apiCfg = (typeof WEATHER_API_CONFIG !== 'undefined') ? WEATHER_API_CONFIG : { cwaApiKey: '' };

    if (apiCfg.cwaApiKey && apiCfg.cwaApiKey.trim() !== '') {
      const dataset = schoolCfg.cwaDatasetId || 'F-D0047-017';
      const cwaUrl = `https://opendata.cwa.gov.tw/api/v1/rest/datastore/${dataset}?Authorization=${encodeURIComponent(apiCfg.cwaApiKey.trim())}&LocationName=${encodeURIComponent(schoolCfg.cwaLocationName)}`;
      fetch(cwaUrl)
        .then(function(r) { return r.json(); })
        .then(function(data) {
          const loc = data?.records?.Locations?.[0]?.Location?.[0] || data?.records?.locations?.[0]?.location?.[0];
          const wxElem = (loc?.WeatherElement || loc?.weatherElement || []).find(function(el) {
            return el.ElementName === '天氣現象' || el.elementName === 'Wx';
          });
          const valObj = wxElem?.Time?.[0]?.ElementValue?.[0] || wxElem?.time?.[0]?.elementValue?.[0];
          const wxText = valObj?.Weather || valObj?.value || '';
          if (wxText) {
            let detected = 'sunny';
            if (wxText.includes('雨') || wxText.includes('雷')) detected = 'rainy';
            else if (wxText.includes('陰') || wxText.includes('雲') || wxText.includes('霧')) detected = 'cloudy';
            window.set3DWeather(detected, `${schoolCfg.locationName}氣象署:${wxText}`);
            return;
          }
          fetchOpenMeteoFallback(schoolCfg);
        })
        .catch(function() { fetchOpenMeteoFallback(schoolCfg); });
    } else {
      fetchOpenMeteoFallback(schoolCfg);
    }
  };

  function fetchOpenMeteoFallback(schoolCfg) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${schoolCfg.lat}&longitude=${schoolCfg.lon}&current=weather_code,temperature_2m&timezone=Asia%2FTaipei`;
    fetch(url)
      .then(function(r) { return r.json(); })
      .then(function(data) {
        const code = data?.current?.weather_code;
        const temp = data?.current?.temperature_2m;
        if (typeof code === 'number') {
          let detected = 'sunny';
          if (code >= 51) detected = 'rainy';
          else if (code >= 2) detected = 'cloudy';
          const tempStr = typeof temp === 'number' ? ` ${Math.round(temp)}°C` : '';
          window.set3DWeather(detected, `${schoolCfg.locationName}即時${tempStr}`);
        } else {
          window.set3DWeather('sunny', `${schoolCfg.locationName}預設晴空`);
        }
      })
      .catch(function() {
        window.set3DWeather('sunny', `${schoolCfg.locationName}離線模式`);
      });
  }

  function renderAtmosphere(hour, weather, dateObj) {
    const label = document.getElementById('time-display-label');
    const hh = String(Math.floor(hour)).padStart(2, '0');
    const mm = String(Math.round((hour - Math.floor(hour)) * 60)).padStart(2, '0');
    const isNight = hour < 5.5 || hour > 18.5;
    const isSunset = (hour >= 16.5 && hour <= 18.5) || (hour >= 5.5 && hour <= 7);

    if (label) {
      const modeTag = isAutoRealTime ? '🕒 即時 ' : '';
      label.textContent = `${modeTag}${hh}:${mm} ${isNight ? '夜晚' : isSunset ? '晨昏' : '白天'}`;
    }
    if (!scene) return;

    // 同步路燈與建築夜間點光源強度
    const nightFactor = isNight ? 1.0 : (isSunset ? 0.62 : 0.0);
    syncNightLighting(nightFactor);

    const angle = ((hour - 6) / 24) * Math.PI * 2;
    if (celestialPivot) celestialPivot.rotation.z = -angle;
    const lunar = calculateLunarPhase(dateObj || new Date());
    if (moonMesh && moonMesh.material && moonMesh.material.uniforms) {
      moonMesh.material.uniforms.phaseAngle.value = lunar.phase * Math.PI * 2;
    }

    const isCloudy = weather === 'cloudy';
    const isRainy = weather === 'rainy';
    if (cloudGroup) {
      cloudGroup.visible = isCloudy || isRainy;
      cloudGroup.traverse(function(c) {
        if (c.isMesh && c.material) {
          c.material.color.setHex(isRainy ? 0x64748b : 0xffffff);
        }
      });
    }
    if (rainSystem) rainSystem.visible = isRainy;
    splashRings.forEach(function(sr) { sr.mesh.visible = isRainy; });

    persistentAnimations.forEach(function(item) {
      if (item.type === 'seagull') item.mesh.visible = !isRainy;
    });

    if (sunMesh) sunMesh.visible = !isRainy;
    if (moonMesh) moonMesh.visible = !isRainy;

    let starOpacity = 0;
    let farMtnHex = 0x93c5fd;
    let farCloudHex = 0xe0f2fe;
    let farCloudOp = 0.34;

    if (isRainy) {
      const horizonHex = isNight ? 0x1e293b : 0x64748b;
      scene.background.setHex(horizonHex);
      scene.fog.color.setHex(horizonHex);
      baseFogDensity = 0.0076;
      if (skyDomeMesh) {
        skyDomeMesh.material.uniforms.topColor.value.setHex(isNight ? 0x020617 : 0x1e293b);
        skyDomeMesh.material.uniforms.bottomColor.value.setHex(horizonHex);
      }
      if (oceanMesh) oceanMesh.material.color.setHex(0x0369a1);
      sunLight.intensity = isNight ? 0.22 : 0.42;
      hemiLight.intensity = isNight ? 0.26 : 0.40;
      starOpacity = 0;
      farMtnHex = isNight ? 0x0f172a : 0x475569;
      farCloudHex = isNight ? 0x334155 : 0x94a3b8;
      farCloudOp = 0.28;
    } else if (isCloudy) {
      const horizonHex = isNight ? 0x334155 : 0xcbd5e1;
      scene.background.setHex(horizonHex);
      scene.fog.color.setHex(horizonHex);
      baseFogDensity = 0.0058;
      if (skyDomeMesh) {
        skyDomeMesh.material.uniforms.topColor.value.setHex(isNight ? 0x0f172a : 0x64748b);
        skyDomeMesh.material.uniforms.bottomColor.value.setHex(horizonHex);
      }
      if (oceanMesh) oceanMesh.material.color.setHex(isNight ? 0x0c4a6e : 0x0891b2);
      sunLight.intensity = isNight ? 0.25 : 0.56;
      hemiLight.intensity = isNight ? 0.34 : 0.46;
      starOpacity = isNight ? 0.58 : 0;
      farMtnHex = isNight ? 0x1e293b : 0x94a3b8;
      farCloudHex = isNight ? 0x475569 : 0xe2e8f0;
      farCloudOp = 0.32;
    } else {
      baseFogDensity = 0.0044;
      if (oceanMesh) oceanMesh.material.color.setHex(isNight ? 0x082f49 : (isSunset ? 0x0369a1 : 0x0891b2));
      if (isNight) {
        const horizonHex = 0x1e293b;
        scene.background.setHex(horizonHex);
        scene.fog.color.setHex(horizonHex);
        if (skyDomeMesh) {
          skyDomeMesh.material.uniforms.topColor.value.setHex(0x020617);
          skyDomeMesh.material.uniforms.bottomColor.value.setHex(horizonHex);
        }
        sunLight.intensity = 0.26;
        hemiLight.intensity = 0.36;
        starOpacity = 0.96;
        farMtnHex = 0x1e293b;
        farCloudHex = 0x334155;
        farCloudOp = 0.20;
      } else if (isSunset) {
        const horizonHex = 0xfb923c;
        scene.background.setHex(horizonHex);
        scene.fog.color.setHex(horizonHex);
        if (skyDomeMesh) {
          skyDomeMesh.material.uniforms.topColor.value.setHex(0x312e81);
          skyDomeMesh.material.uniforms.bottomColor.value.setHex(horizonHex);
        }
        sunLight.intensity = 0.82;
        hemiLight.intensity = 0.48;
        starOpacity = 0.38;
        farMtnHex = 0xc08497;
        farCloudHex = 0xfed7aa;
        farCloudOp = 0.36;
      } else {
        const horizonHex = 0xe0f2fe;
        scene.background.setHex(horizonHex);
        scene.fog.color.setHex(horizonHex);
        if (skyDomeMesh) {
          skyDomeMesh.material.uniforms.topColor.value.setHex(0x0284c7);
          skyDomeMesh.material.uniforms.bottomColor.value.setHex(horizonHex);
        }
        sunLight.intensity = 0.92;
        hemiLight.intensity = 0.52;
        starOpacity = 0;
        farMtnHex = 0x93c5fd;
        farCloudHex = 0xf0f9ff;
        farCloudOp = 0.36;
      }
    }

    if (starPoints) starPoints.material.opacity = starOpacity * 0.85;
    if (starryDomeMesh) starryDomeMesh.material.opacity = starOpacity;
    if (daySkyDomeMesh) {
      daySkyDomeMesh.material.opacity = (!isRainy && !isNight) ? (isSunset ? 0.35 : 0.94) : 0;
    }
    if (rainSkyDomeMesh) {
      rainSkyDomeMesh.material.opacity = isRainy ? 0.92 : (isCloudy && !isNight ? 0.45 : 0);
    }
    if (farMountainMaterial) farMountainMaterial.color.setHex(farMtnHex);
    if (horizonCloudMaterial) {
      horizonCloudMaterial.color.setHex(farCloudHex);
      horizonCloudMaterial.opacity = farCloudOp;
    }
  }

  function onWindowResize() {
    const viewport = document.getElementById('world-3d-viewport');
    if (!viewport || !renderer || !camera) return;
    const w = viewport.clientWidth || window.innerWidth;
    const h = viewport.clientHeight || window.innerHeight;
    const cfg = getDeviceTier();

    camera.fov = cfg.fov;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    if (controls) {
      controls.minDistance = cfg.minDist;
      controls.maxDistance = cfg.maxDist;
    }

    renderer.setSize(w, h);
    if (labelRenderer) labelRenderer.setSize(w, h);
  }

  function runAnimationItem(item, elapsed, isRainy) {
    if (item.type === 'bob') {
      item.mesh.position.y = item.baseY + Math.sin(elapsed * 2 + item.phase) * 0.14;
    } else if (item.type === 'spinY') {
      item.mesh.rotation.y += 0.012 * (item.speed || 1);
    } else if (item.type === 'foam' || item.type === 'surf_wave') {
      // 海岸推湧拍岸浪花：週期性向岸內推湧並淡出消散
      const cycle = ((elapsed * 0.55 + item.phase * 0.35) % 1);
      const scaleVal = 1.03 - cycle * 0.055;
      item.mesh.scale.set(scaleVal, scaleVal, 1);
      if (item.mesh.material) {
        item.mesh.material.opacity = Math.sin(cycle * Math.PI) * 0.82;
      }
    } else if (item.type === 'cloud') {
      item.mesh.position.x += item.speed * 0.012;
      if (item.mesh.position.x > 46) item.mesh.position.x = -46;
    } else if (item.type === 'ferry') {
      const cycle = (elapsed * item.speed + item.phase) % 2;
      const goingOut = cycle < 1;
      const rawT = goingOut ? cycle : (2 - cycle);
      const t = rawT * rawT * (3 - 2 * rawT);
      const bx = item.x1 + (item.x2 - item.x1) * t;
      const bz = item.z1 + (item.z2 - item.z1) * t;
      item.mesh.position.set(bx, -0.32, bz);
      const heading = Math.atan2(item.x2 - item.x1, item.z2 - item.z1) + (goingOut ? 0 : Math.PI);
      item.mesh.rotation.y = heading;
      item.mesh.rotation.z = Math.sin(elapsed * 2.4 + item.phase) * (isRainy ? 0.12 : 0.05);
    } else if (item.type === 'sailboat') {
      const a = elapsed * item.speed + item.phase;
      const vx = -Math.sin(a) * item.speed;
      const vz = Math.cos(a) * item.speed;
      item.mesh.position.set(Math.cos(a) * item.radius, -0.30, Math.sin(a) * item.radius);
      // 船艏朝 +Z，直接對齊切線速度向量 (vx, vz)
      item.mesh.rotation.y = Math.atan2(vx, vz);
      item.mesh.rotation.z = Math.sin(elapsed * 2.2 + item.phase) * (isRainy ? 0.12 : 0.05);
    } else if (item.type === 'seagull') {
      const a = elapsed * item.speed + item.phase;
      const vx = -Math.sin(a) * item.speed;
      const vz = Math.cos(a) * item.speed;
      item.mesh.position.set(
        Math.cos(a) * item.radius,
        item.height + Math.sin(elapsed * 1.6 + item.phase) * 0.42,
        Math.sin(a) * item.radius
      );
      // 鳥喙朝 +Z，直接對齊切線飛行方向 (vx, vz)
      item.mesh.rotation.y = Math.atan2(vx, vz);
      const glideCycle = Math.sin(elapsed * 0.8 + item.phase);
      const flap = glideCycle > -0.2 ? Math.sin(elapsed * 6.5 + item.phase) * 0.42 : 0.08;
      if (item.glbLeftWing && item.glbRightWing) {
        item.glbLeftWing.rotation.z = flap;
        item.glbRightWing.rotation.z = -flap;
      } else {
        item.leftWing.rotation.z = flap;
        item.rightWing.rotation.z = -flap;
      }
    } else if (item.type === 'sky_balloon') {
      const a = elapsed * item.speed + item.phase;
      const bx = Math.cos(a) * item.radius;
      const bz = Math.sin(a) * item.radius;
      const by = item.baseY + Math.sin(elapsed * 0.75 + item.phase) * 1.15;
      item.mesh.position.set(bx, by, bz);
      item.mesh.rotation.y += 0.004;
      item.mesh.rotation.z = Math.sin(elapsed * 1.1 + item.phase) * 0.04;
    } else if (item.type === 'whale') {
      const a = elapsed * item.speed + item.phase;
      const vx = -Math.sin(a) * item.speed;
      const vz = Math.cos(a) * item.speed;
      // 調高浮出水面基準高度，讓圓潤身軀、大眼睛與粉紅腮紅清晰可見
      const diveWave = Math.sin(elapsed * 0.55 + item.phase);
      const wy = -0.26 + diveWave * 0.36;
      item.mesh.position.set(Math.cos(a) * item.radius, wy, Math.sin(a) * item.radius);
      item.mesh.rotation.y = Math.atan2(vx, vz);
      item.mesh.rotation.x = -Math.cos(elapsed * 0.55 + item.phase) * 0.14;
      // 尾鰭上下擺動
      if (item.tailPivot) {
        item.tailPivot.rotation.x = Math.sin(elapsed * 3.8 + item.phase) * 0.38;
      }
      // 浮出水面最高點時觸發噴水柱特效
      if (item.spoutDrops) {
        const isSurfacing = diveWave > 0.30;
        item.spoutDrops.forEach(function(drop, dIdx) {
          drop.visible = isSurfacing;
          if (isSurfacing) {
            const p = ((elapsed * 1.8 + dIdx * 0.18) % 1);
            const spread = p * 0.55;
            const ang = (dIdx / item.spoutDrops.length) * Math.PI * 2;
            drop.position.set(
              Math.cos(ang) * spread,
              0.55 + Math.sin(p * Math.PI) * 1.65,
              0.65 + Math.sin(ang) * spread
            );
            const sc = 0.4 + (1 - p) * 0.9;
            drop.scale.setScalar(sc);
          }
        });
      }
    }
  }

  const clock = typeof THREE !== 'undefined' ? new THREE.Clock() : null;
  function animate() {
    requestAnimationFrame(animate);
    const elapsed = clock ? clock.getElapsedTime() : 0;
    const cfg = getDeviceTier();
    const isRainy = currentWeatherMode === 'rainy';

    // 海浪特效 2.0：雙層交錯湧浪 + 浪峰碎浪白沫頂點色動態著色
    if (oceanMesh && oceanBasePositions && !cfg.lowPower) {
      const pos = oceanMesh.geometry.attributes.position;
      const colAttr = oceanMesh.geometry.attributes.color;
      const amp = isRainy ? 0.24 : 0.13;
      const spd = isRainy ? 2.2 : 1.4;
      const isNightNow = currentNightFactor >= 0.7;
      // 基礎深海色隨日夜切換
      const baseR = isNightNow ? 0.03 : 0.03;
      const baseG = isNightNow ? 0.18 : 0.56;
      const baseB = isNightNow ? 0.30 : 0.70;

      for (let i = 0; i < pos.count; i++) {
        const bx = oceanBasePositions[i * 3];
        const bz = oceanBasePositions[i * 3 + 2];
        const w1 = Math.sin(bx * 0.20 + bz * 0.12 + elapsed * spd);
        const w2 = Math.cos(bz * 0.24 - bx * 0.14 + elapsed * (spd * 0.85));
        const wy = (w1 * 0.6 + w2 * 0.4) * amp;
        pos.setY(i, wy);

        if (colAttr) {
          // 浪峰高處浮現青白碎浪泡沫高光
          const crest = Math.max(0, (wy / amp - 0.38) / 0.62);
          const foamMix = crest * crest * (isNightNow ? 0.42 : 0.68);
          colAttr.setXYZ(
            i,
            baseR + (0.94 - baseR) * foamMix,
            baseG + (0.98 - baseG) * foamMix,
            baseB + (1.00 - baseB) * foamMix
          );
        }
      }
      pos.needsUpdate = true;
      if (colAttr) colAttr.needsUpdate = true;
    }

    // 海面陽光/月光閃爍星芒呼吸
    if (waterGlintPoints && waterGlintPoints.material) {
      waterGlintPoints.visible = !isRainy;
      waterGlintPoints.material.color.setHex(currentNightFactor >= 0.6 ? 0xbae6fd : 0xfef9c3);
      waterGlintPoints.material.opacity = 0.35 + Math.sin(elapsed * 3.2) * 0.25;
      waterGlintPoints.rotation.y = elapsed * 0.015;
    }

    if (isRainy && rainSystem && rainVelocities) {
      const rPos = rainSystem.geometry.attributes.position;
      for (let i = 0; i < rPos.count; i++) {
        let ry = rPos.getY(i) - rainVelocities[i] * 0.016;
        let rx = rPos.getX(i) - 0.04;
        if (ry < -0.3) {
          ry = 26 + Math.random() * 4;
          rx = (Math.random() - 0.5) * 85;
        }
        rPos.setY(i, ry);
        rPos.setX(i, rx);
      }
      rPos.needsUpdate = true;

      splashRings.forEach(function(sr) {
        const t = (elapsed * 2.5 + sr.phase) % 1;
        const sc = 0.3 + t * 2.4;
        sr.mesh.scale.set(sc, sc, 1);
        sr.mesh.material.opacity = (1 - t) * 0.7;
      });
    }

    persistentAnimations.forEach(function(item) { runAnimationItem(item, elapsed, isRainy); });
    islandAnimations.forEach(function(item) { runAnimationItem(item, elapsed, isRainy); });

    if (camera) {
      const camPos = camera.position;
      const camDistFromOrigin = Math.hypot(camPos.x, camPos.y, camPos.z);

      themeIslands.forEach(function(isl) {
        if (!isl.bannerDiv) return;
        const dIsl = Math.hypot(camPos.x - isl.x, camPos.y - 2.0, camPos.z - isl.z);
        const showBanner = (dIsl > 18 && focusedThemeIslandId !== isl.id);
        isl.bannerDiv.style.opacity = showBanner ? '1' : '0';
        isl.bannerDiv.style.pointerEvents = showBanner ? 'auto' : 'none';
      });

      stationEntries.forEach(function(st, i) {
        const dSt = Math.hypot(camPos.x - st.worldX, camPos.y - 2.0, camPos.z - st.worldZ);
        const isSelected = (i === selectedStationIndex);
        const isOnFocusedIsland = (focusedThemeIslandId === st.themeIslandId);
        // 全景模式只顯示 7 大主題島招牌；唯有點擊大島或手動拉近鏡頭至距離 < 18 才浮現站點小名牌
        const shouldShow = isSelected || isOnFocusedIsland || dSt < 18;
        if (shouldShow) {
          st.tagDiv.style.opacity = st.isDimmed ? '0.28' : '1';
          st.tagDiv.style.pointerEvents = st.isDimmed ? 'none' : 'auto';
          st.tagDiv.style.transform = isSelected ? 'scale(1.06)' : 'scale(0.92)';
        } else {
          st.tagDiv.style.opacity = '0';
          st.tagDiv.style.pointerEvents = 'none';
          st.tagDiv.style.transform = 'scale(0.75)';
        }
      });
    }

    // 藍天、烏雲與銀河星空緩慢自轉，營造微風流動感
    if (starryDomeMesh && starryDomeMesh.material.opacity > 0.02) {
      starryDomeMesh.rotation.y += 0.00022;
    }
    if (daySkyDomeMesh && daySkyDomeMesh.material.opacity > 0.02) {
      daySkyDomeMesh.rotation.y += 0.00012;
    }
    if (rainSkyDomeMesh && rainSkyDomeMesh.material.opacity > 0.02) {
      rainSkyDomeMesh.rotation.y += 0.00018;
    }
    if (farHorizonGroup) {
      farHorizonGroup.rotation.y += 0.00008;
    }

    // 晴朗夜空偶發流星動畫
    if (shootingStars.length) {
      const canShowMeteors = (currentNightFactor >= 0.85 && currentWeatherMode === 'sunny');
      shootingStars.forEach(function(ms) {
        if (!canShowMeteors) {
          ms.active = false;
          ms.mesh.visible = false;
          return;
        }
        if (!ms.active) {
          ms.cooldown -= 0.016;
          if (ms.cooldown <= 0) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 128 + Math.random() * 18;
            const sy = 48 + Math.random() * 34;
            ms.mesh.position.set(Math.cos(ang) * rad, sy, Math.sin(ang) * rad);
            // 沿切線略微向斜下方劃過
            const tangentX = -Math.sin(ang);
            const tangentZ = Math.cos(ang);
            const spd = 48 + Math.random() * 22;
            ms.vx = tangentX * spd;
            ms.vy = -(16 + Math.random() * 12);
            ms.vz = tangentZ * spd;
            ms.mesh.lookAt(
              ms.mesh.position.x + ms.vx,
              ms.mesh.position.y + ms.vy,
              ms.mesh.position.z + ms.vz
            );
            ms.active = true;
            ms.life = 0;
            ms.maxLife = 0.85 + Math.random() * 0.45;
            ms.mesh.visible = true;
          }
        } else {
          ms.life += 0.016;
          ms.mesh.position.x += ms.vx * 0.016;
          ms.mesh.position.y += ms.vy * 0.016;
          ms.mesh.position.z += ms.vz * 0.016;
          const prog = ms.life / ms.maxLife;
          ms.mesh.material.opacity = Math.sin(Math.min(1, prog) * Math.PI) * 0.92;
          if (ms.life >= ms.maxLife) {
            ms.active = false;
            ms.mesh.visible = false;
            ms.cooldown = 3.5 + Math.random() * 6.5;
          }
        }
      });
    }

    // 隨風飄揚皇家三角錦旗波浪更新
    if (wavingFlags.length) {
      wavingFlags.forEach(function(wf) {
        const pos = wf.mesh.geometry.attributes.position;
        const bv = wf.baseVerts;
        for (let vi = 0; vi < pos.count; vi++) {
          const bx = bv[vi * 3];
          const by = bv[vi * 3 + 1];
          const distFromPole = Math.max(0, bx - 0.05);
          const flutter = Math.sin(distFromPole * 7.5 - elapsed * 6.2 + wf.phase) * (0.14 * distFromPole);
          const lift = Math.cos(distFromPole * 5.0 - elapsed * 4.5 + wf.phase) * (0.04 * distFromPole);
          pos.setXYZ(vi, bx, by + lift, flutter);
        }
        pos.needsUpdate = true;
        if (wf.starBadge) {
          wf.starBadge.rotation.y = elapsed * 2.4 + wf.phase;
          wf.starBadge.position.z = 0.06 + Math.sin(0.35 * 7.5 - elapsed * 6.2 + wf.phase) * 0.05;
        }
        if (wf.baseRing) {
          const pulse = 1 + Math.sin(elapsed * 3.0 + wf.phase) * 0.14;
          wf.baseRing.scale.set(pulse, pulse, 1);
        }
      });
    }

    // 船隻與鯨魚動態擴散水波環 (Dynamic Wake Ripples)
    wakeSpawnTimer += 0.016;
    if (wakeSpawnTimer >= 0.48 && !cfg.lowPower) {
      wakeSpawnTimer = 0;
      islandAnimations.forEach(function(item) {
        if ((item.type === 'ferry' || item.type === 'sailboat' || (item.type === 'whale' && item.mesh.position.y > -0.35)) && dynamicWakeRings.length < 28) {
          const rMesh = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.42, 16),
            new THREE.MeshBasicMaterial({ color: 0xe0f2fe, side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
          );
          rMesh.rotation.x = -Math.PI / 2;
          rMesh.position.set(item.mesh.position.x, -0.34, item.mesh.position.z);
          scene.add(rMesh);
          dynamicWakeRings.push({ mesh: rMesh, age: 0, maxAge: 1.65 });
        }
      });
    }
    for (let wi = dynamicWakeRings.length - 1; wi >= 0; wi--) {
      const wr = dynamicWakeRings[wi];
      wr.age += 0.016;
      if (wr.age >= wr.maxAge) {
        scene.remove(wr.mesh);
        dynamicWakeRings.splice(wi, 1);
      } else {
        const p = wr.age / wr.maxAge;
        const sc = 1.0 + p * 3.2;
        wr.mesh.scale.set(sc, sc, 1);
        wr.mesh.material.opacity = (1 - p) * 0.58;
      }
    }

    // 整座島嶼 100 分制霸獎勵動畫：皇冠全天候旋轉；向上擴散光束僅於黃昏/夜晚自然亮起（白天隱藏）
    islandRewardBeacons.forEach(function(rb) {
      rb.crown.rotation.z = elapsed * 1.4 + rb.phase;
      rb.gem.rotation.y = -elapsed * 2.2;
      rb.gem.position.y = (rb.baseCrownY + 0.42) + Math.sin(elapsed * 2.5 + rb.phase) * 0.14;
      const pulse = 0.85 + Math.sin(elapsed * 3.0 + rb.phase) * 0.15;
      if (rb.outerBeamMat) {
        rb.outerBeamMat.opacity = currentNightFactor * 0.34 * pulse;
      }
      if (rb.innerBeamMat) {
        rb.innerBeamMat.opacity = currentNightFactor * 0.42 * pulse;
      }
    });

    // 全島 100 分通關煙火（夜晚與黃昏顯著施放，白天柔和淡化讓位給七彩彩虹橋）
    grandCelebrationItems.forEach(function(ce) {
      if (ce.type === 'firework') {
        const fwScale = Math.max(0.18, currentNightFactor);
        const cycle = (elapsed * 0.55 + ce.phase) % 1;
        const radius = cycle * 3.4;
        const dropY = -cycle * cycle * 1.3;
        ce.mat.opacity = Math.sin(cycle * Math.PI) * 0.95 * fwScale;
        ce.sparks.forEach(function(sp) {
          sp.mesh.position.set(
            sp.dir.x * radius,
            sp.dir.y * radius + dropY,
            sp.dir.z * radius
          );
          const sc = 1.1 - cycle * 0.6;
          sp.mesh.scale.setScalar(Math.max(0.2, sc));
        });
      }
    });

    // 動態景深霧氣連動：聚焦島嶼或拉近鏡頭時微妙增強遠方薄霧，讓主角島嶼更立體跳脫
    if (scene && scene.fog && camera) {
      const camD = Math.hypot(camera.position.x, camera.position.y, camera.position.z);
      const isFocusedView = (selectedStationIndex !== -1 || focusedThemeIslandId !== null || camD < 28);
      const targetFog = isFocusedView ? baseFogDensity * 1.46 : baseFogDensity;
      scene.fog.density += (targetFog - scene.fog.density) * 0.04;
    }

    if (isCameraAutoFlying && controls && camera) {
      camera.position.lerp(cameraGoalPos, 0.08);
      controls.target.lerp(cameraGoalTarget, 0.08);
      if (camera.position.distanceTo(cameraGoalPos) < 0.15) isCameraAutoFlying = false;
    }

    if (controls) controls.update();
    if (renderer && scene && camera) renderer.render(scene, camera);
    if (labelRenderer && scene && camera) labelRenderer.render(scene, camera);
  }
})();
