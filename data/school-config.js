// data/school-config.js
const WEATHER_API_CONFIG = {
  // 若您有台灣中央氣象署 (CWA) 授權碼，填入下方 cwaApiKey 即可優先使用官方 F-D0047 預報；
  // 留空時系統會自動無縫切換至全球免金鑰即時氣象台 (Open-Meteo)，100% 確保離線/免金鑰也能自動定位報天氣！
  cwaApiKey: '',
  cwaEndpoint: 'https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-D0047-017'
};

const SCHOOL_CONFIGS = {
  nanguang: {
    key: 'nanguang',
    schoolValue: '南光國小',
    schoolFullName: '南投縣南光國小',
    locationName: '南投縣埔里鎮',
    cwaLocationName: '埔里鎮',
    cwaDatasetId: 'F-D0047-021', // 南投縣鄉鎮預報
    lat: 23.9663,
    lon: 120.9695,
    pageTitle: 'Super Fun 教材整合平台 - 南光國小專屬',
    loginTitle: '🏫 南投縣南光國小 英語學習平台',
    loginSubtitle: '南光國小專屬教材，請驗證身分後開始使用。',
    adminTitle: '南投縣南光國小 - 英語教材看板與管理',
    studentGuideTitle: '📖 南光國小 學生英語自學與測驗指南',
    teacherGuideTitle: '📑 南光國小 教師後台管理指南與數據解讀手冊',
    csvSampleRows: '南光國小,六年一班,1,申O熙,sf7\n南光國小,六年一班,2,楊O哲,sf7',
    googleScriptUrl: 'https://script.google.com/macros/s/AKfycbw4fLrYwzEVwFnzoLhb2WH-JH6RpFEJH2WlbbRHtYP_TF7t-v-AcyBJxPvhQc3zPOTR2A/exec',
    enableCdPlayer: true,
    lockedPlayerMessage: '',
    classes: [
      '三年一班','三年二班','三年三班','三年四班','三年五班','三年六班','三年七班','三年八班','三年九班','三年十班',
      '四年一班','四年二班','四年三班','四年四班','四年五班','四年六班','四年七班','四年八班','四年九班','四年十班',
      '五年一班','五年二班','五年三班','五年四班','五年五班','五年六班','五年七班','五年八班','五年九班','五年十班',
      '六年一班','六年二班','六年三班','六年四班','六年五班','六年六班','六年七班','六年八班','六年九班','六年十班'
    ]
  },
  zhongshan: {
    key: 'zhongshan',
    schoolValue: '中山國小',
    schoolFullName: '彰化縣中山國小',
    locationName: '彰化縣彰化市',
    cwaLocationName: '彰化市',
    cwaDatasetId: 'F-D0047-017', // 彰化縣鄉鎮預報 (F-D0047-017)
    lat: 24.0815,
    lon: 120.5422,
    pageTitle: 'Super Fun 教材整合平台 - 彰化縣中山國小專屬',
    loginTitle: '🏫 彰化縣中山國小 英語學習平台',
    loginSubtitle: '中山國小專屬教材，請驗證身分後開始使用。',
    adminTitle: '彰化縣中山國小 - 英語教材看板與管理',
    studentGuideTitle: '📖 中山國小 學生英語自學與測驗指南',
    teacherGuideTitle: '📑 中山國小 教師後台管理指南與數據解讀手冊',
    csvSampleRows: '中山國小,六年一班,1,林O恩,sf7\n中山國小,六年一班,2,陳O安,sf7',
    googleScriptUrl: 'https://script.google.com/macros/s/AKfycbzmZ3jyeQdYvzmd2vjTFsCWXfg1r9c04qJ1v6t_XJcFKfWNdihjkZ4UQDzqCOt5Ji3v/exec',
    enableCdPlayer: false,
    lockedPlayerMessage: '🔒【功能未開放】\n\n彰化縣中山國小目前暫未開放線上 CD 音檔播放功能。\n請點選「🏝️ 3D 英語島」進入數位練習與測驗！',
    classes: [
      '三年一班','三年二班','三年三班','三年四班','三年五班','三年六班','三年七班','三年八班','三年九班','三年十班',
      '四年一班','四年二班','四年三班','四年四班','四年五班','四年六班','四年七班','四年八班','四年九班','四年十班',
      '五年一班','五年二班','五年三班','五年四班','五年五班','五年六班','五年七班','五年八班','五年九班','五年十班',
      '六年一班','六年二班','六年三班','六年四班','六年五班','六年六班','六年七班','六年八班','六年九班','六年十班','六年十一班'
    ]
  },
  dingfan: {
    key: 'dingfan',
    schoolValue: '頂番國小',
    schoolFullName: '彰化縣頂番國小',
    locationName: '彰化縣鹿港鎮',
    cwaLocationName: '鹿港鎮',
    cwaDatasetId: 'F-D0047-017', // 彰化縣鄉鎮預報 (F-D0047-017)
    lat: 24.0886,
    lon: 120.4789,
    pageTitle: 'Super Fun 教材整合平台 - 彰化縣頂番國小專屬',
    loginTitle: '🏫 彰化縣頂番國小 英語學習平台',
    loginSubtitle: '頂番國小專屬教材，請驗證身分後開始使用。',
    adminTitle: '彰化縣頂番國小 - 英語教材看板與管理',
    studentGuideTitle: '📖 頂番國小 學生英語自學與測驗指南',
    teacherGuideTitle: '📑 頂番國小 教師後台管理指南與數據解讀手冊',
    csvSampleRows: '頂番國小,六年甲班,1,王O明,sf7\n頂番國小,六年甲班,2,陳O華,sf7',
    googleScriptUrl: 'https://script.google.com/macros/s/AKfycbwkqFigbdkpyqzZrnbolwZ9i46bmoSHa5co02nkEomXu3qIR5GAfw4LeXbUedQL_LZu/exec',
    enableCdPlayer: false,
    lockedPlayerMessage: '🔒【功能未開放】\n\n彰化縣頂番國小目前暫未開放線上 CD 音檔播放功能。\n請點選「🏝️ 3D 英語島」進入數位練習與測驗！',
    classes: [
      '三年甲班','三年乙班','三年丙班','三年丁班','三年戊班',
      '四年甲班','四年乙班','四年丙班','四年丁班','四年戊班',
      '五年甲班','五年乙班','五年丙班','五年丁班','五年戊班',
      '六年甲班','六年乙班','六年丙班','六年丁班','六年戊班'
    ]
  },
  jingxiu: {
    key: 'jingxiu',
    schoolValue: '靜修國小',
    schoolFullName: '彰化縣靜修國小',
    locationName: '彰化縣員林市',
    cwaLocationName: '員林市',
    cwaDatasetId: 'F-D0047-017', // 彰化縣鄉鎮預報 (F-D0047-017)
    lat: 23.9589,
    lon: 120.5736,
    pageTitle: 'Super Fun 教材整合平台 - 彰化縣靜修國小專屬',
    loginTitle: '🏫 彰化縣靜修國小 英語學習平台',
    loginSubtitle: '靜修國小專屬教材，請驗證身分後開始使用。',
    adminTitle: '彰化縣靜修國小 - 英語教材看板與管理',
    studentGuideTitle: '📖 靜修國小 學生英語自學與測驗指南',
    teacherGuideTitle: '📑 靜修國小 教師後台管理指南與數據解讀手冊',
    csvSampleRows: '靜修國小,六年一班,1,王O明,sf7\n靜修國小,六年一班,2,陳O華,sf7',
    googleScriptUrl: 'https://script.google.com/macros/s/AKfycbzvvw4WAtVbuaHHOV28boACQrItHB7DDZSsInw50TWdX0zkNicmg2LxWpHPctUUBDzF/exec',
    enableCdPlayer: false,
    lockedPlayerMessage: '🔒【功能未開放】\n\n彰化縣靜修國小目前暫未開放線上 CD 音檔播放功能。\n請點選「🏝️ 3D 英語島」進入數位練習與測驗！',
    classes: [
      '三年一班','三年二班','三年三班','三年四班','三年五班','三年六班','三年七班','三年八班','三年九班','三年十班','三年十一班',
      '四年一班','四年二班','四年三班','四年四班','四年五班','四年六班','四年七班','四年八班','四年九班','四年十班','四年十一班',
      '五年一班','五年二班','五年三班','五年四班','五年五班','五年六班','五年七班','五年八班','五年九班','五年十班','五年十一班',
      '六年一班','六年二班','六年三班','六年四班','六年五班','六年六班','六年七班','六年八班','六年九班','六年十班','六年十一班'
    ]
  }
};

function getActiveSchoolConfig() {
  const params = new URLSearchParams(window.location.search);
  const rawParam = (params.get('school') || '').trim();
  const paramKey = rawParam.toLowerCase();
  const STORAGE_KEY = 'superfun_active_school_key';

  // 1. 優先比對英文鍵名 (例如 ?school=jingxiu)，並記住這所學校
  if (paramKey && SCHOOL_CONFIGS[paramKey]) {
    try { localStorage.setItem(STORAGE_KEY, paramKey); } catch (e) {}
    return SCHOOL_CONFIGS[paramKey];
  }

  // 2. 相容中文校名 (例如 ?school=靜修國小 或 彰化縣靜修國小)，並記住這所學校
  if (rawParam) {
    const matched = Object.values(SCHOOL_CONFIGS).find(
      cfg => cfg.schoolValue === rawParam || cfg.schoolFullName === rawParam
    );
    if (matched) {
      try { localStorage.setItem(STORAGE_KEY, matched.key); } catch (e) {}
      return matched;
    }
  }

  // 3. 若從桌面 App 開啟（無網址參數），優先讀取上次記住的學校
  try {
    const savedKey = localStorage.getItem(STORAGE_KEY);
    if (savedKey && SCHOOL_CONFIGS[savedKey]) {
      return SCHOOL_CONFIGS[savedKey];
    }
  } catch (e) {}

  // 4. 皆未符合時預設回南光國小
  return SCHOOL_CONFIGS.nanguang;
}

const ACTIVE_SCHOOL = getActiveSchoolConfig();
const GOOGLE_SCRIPT_URL = ACTIVE_SCHOOL.googleScriptUrl;
