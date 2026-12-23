/**
 * Bilingual i18n module (Simplified Chinese `zh` + English `en`)
 * Shared by the main creation studio (index.html) and shared H5 cards (share.html / standalone export).
 */

export const SUPPORTED_LANGS = ["zh", "en"];

export const I18N_MESSAGES = {
  zh: {
    pageTitleMain: "冬日咏叹",
    pageTitleShare: "致 {name} · 冬日咏叹",
    langSwitchTip: "切换语言 (中文 / English)",

    // Drawer: Live Mix
    drawerMixTitle: "后期混音",
    drawerTakesTitle: "我的曲集",
    drawerTakesBadge: "点击切换试听",
    tipTakeSingle: "版本 #{idx}（{style}）· 本浏览器已保存",
    tipTakeCycle: "当前版本 #{cur}/{total}（{style}）· 点击切换试听",
    toastTakeSwitched: "已切换至版本 #{idx}（{style}）",
    toastTakesRestored: "已恢复上次生成的 {count} 个版本",
    badgeLive: "实时生效",
    treeStyles: {
      ribbon: "流光丝带树",
      stardust: "繁星薄纱树",
    },
    volLabel: "监听音量",
    volHint: "调节网页实时播放的总音量",

    // Drawer: AI Generation
    drawerAiTitle: "圣诞乐团",
    drawerRegenBtn: "再写一首",
    drawerHumPreviewLabel: "我的哼唱",
    drawerHumPreviewHint: "试听已录制的原声哼唱",
    drawerRawHumBtn: "试听原声",
    drawerRawHumStop: "停止原声",
    tipPreviewRawReady: "试听上次录制的原声哼唱",
    stylePresets: {
      warm_piano: "温暖钢琴",
      jazz_lounge: "爵士酒馆",
      dreamy_orch: "梦幻管弦",
      cozy_lofi: "微醺 Lo-Fi",
    },
    tipStylePresets: "点击切换风格预设",
    tipStylePresetCycle: "{name} · 点击切换风格",
    takeTitle: "圣诞小曲",

    // Dock tooltips
    tipRecStart: "点击麦克风，哼几个音符",
    tipRecAgain: "重新录制哼唱",
    tipRecProgress: "录制中 {sec}s · 点击停止",
    tipGenNeedMic: "请先点击左侧麦克风哼唱",
    tipGenNeedMicShort: "需先录制哼唱",
    tipGenerating: "圣诞乐团正在写曲子…",
    tipGenDirty: "用新风格再写一首",
    tipGenDirtyDrawer: "用新风格再写一首",
    tipGenReady: "用这段哼唱再写一首",
    tipGenReadyDrawer: "用这段哼唱再写一首",
    tipExportAcc: "下载圣诞小曲（WAV）",
    tipPlayPause: "播放 / 暂停",
    tipShareCard: "书写冬日圣诞来信",
    tipBgCycle: "场景 ({cur}/{total})：{name} · 点击切换",
    tipTreeStyleCycle: "圣诞树 ({cur}/2)：{name} · 点击切换 (T)",
    tipScatter: "切换星云 / 圣诞树形态 (Space)",
    tipPureCanvas: "纯享画面 (按 H 恢复)",
    tipDrawer: "曲集与音量",

    // Stamps
    stamps: {
      sleigh_bells: "金色雪橇铃",
      piano: "壁炉钢琴",
      celesta: "雪夜钢片琴",
      strings: "丝绒弦乐",
      flute: "林间长笛",
      harp: "月光竖琴",
      double_bass: "暖木低音提琴",
      saxophone: "微醺萨克斯",
    },
    stampOff: "点击加入{name}",
    stampOn: "点击移除{name}",

    // Backdrops
    backdrops: {
      hogwarts_hall: "烛火大堂",
      hp_astronomy_tower: "天文塔观星台",
      hp_gryffindor_common: "炉火公共休息室",
      hp_duke_library: "午夜禁书藏馆",
      eu_prague_baroque_gallery: "古董穹顶烛光画廊",
      eu_vienna_opera: "洛可可鎏金歌剧厅",
      eu_alpine_conservatory: "铸铁玻璃雪夜温室",
      eu_nordic_manor: "橡木古堡庄园客厅",
    },

    // Whispers / Toasts
    toastPresetCleared: "已取消风格预设",
    toastDirtyStamp: "音色已选好，点星芒再写一首",
    toastNeedMic: "请先点击左侧麦克风哼唱",
    toastGenerating: "圣诞乐团正在写曲子 · {sec} 秒",
    toastGenerated: "你的圣诞小曲写好了",
    toastGenFailed: "创作失败，请再试一次",
    toastMicFailed: "无法开启麦克风：{msg}",
    toastRecRunning: "轻轻哼唱 · {sec} / 10 秒 · 再点麦克风停止",
    toastRecTooShort: "录音太短，请哼唱 3 至 10 秒再停止",
    humVariation: "旋律和节奏可能会变化。",
    humRecordedDur: "{sec} 秒",
    humCancel: "取消",
    humPreview: "试听原声",
    humInspiration: "乐团会从你的哼唱中汲取灵感，写一首新的圣诞小曲。",
    humStopPreview: "停止",
    humRerecord: "重录",
    humConfirmGen: "请乐团创作",
    toastPaused: "已暂停",
    toastPlaying: "正在播放",
    toastNeedAccForDownload: "先请乐团写一首圣诞小曲吧",
    toastExportedAcc: "已导出圣诞小曲（WAV）",
    toastPureCanvas: "已进入纯享画幅，按 H 或 Esc 恢复微触点",
    toastBgSwitched: "背景 ({cur}/{total})：{name}",
    toastTreeStyleSwitched: "已切换为：{name}",
    toastWelcomeHum: "哼几个音符，剩下的交给圣诞乐团。",
    toastLangSwitched: "已切换为简体中文",

    // Audio engine feedback
    audioFalKeyMissing: "请在服务端配置 FAL_KEY",
    audioNeedInput: "请先麦克风哼唱或上传一段音频",
    audioNoPitchDetected: "未检测到清晰的哼唱音高，请靠近麦克风重录",
    audioGenHttpFail: "生成失败 ({status})",

    // Marauder's Map
    oathMainTop: ["I ", "solemnly ", "swear ", "that"],
    oathMainBottom: ["I am ", "about ", "to ", "hum."],
    oathShareTop: ["I ", "solemnly ", "swear ", "this gift"],
    oathShareBottomPrefix: ["is ", "for "],

    // Kraft Paper Share Card Composer (Vintage Stationery Style)
    shareDearPrefix: "致",
    shareToPlaceholder: "收信人名字",
    shareAddrLine: "{scene} · 星辰圣诞树下",
    shareMsgPlaceholder: "见字如面，在手绘圣诞信笺上写下你的冬日祝祷……",
    sharePresetsBtn: "换一句祝福灵感",
    sharePresets: [
      "愿今夜的烛火、细雪与这段旋律，替我轻轻拥抱你。圣诞快乐，岁岁常安。",
      "把这一季最温柔的星光与音符折进信笺里寄给你，愿你的冬日被奇迹照亮。",
      "窗外大雪纷飞，炉火正暖。愿这棵星辰圣诞树和专属乐章，陪你度过闪闪发光的圣诞夜。",
      "无需魔杖，只要你从红色邮筒取出这封来信，冬日的雪与音乐便只为你而起舞。圣诞快乐！",
      "愿你在新的一年里，常有惊喜降临，常有旋律相伴，心中永远住着温暖的炉火。",
    ],
    shareFromPlaceholder: "你的署名",
    shareMetaScene: "附带场景",
    shareMetaMusic: "附带音乐",
    shareMusicGeneratedAcc: "圣诞乐团小曲（纯音乐）",
    shareMusicBgm: "经典开场复古爵士《铃儿响叮当》",
    shareTakePickerLabel: "为这封信选一首曲子",
    shareTakeBgmChip: "经典圣诞曲",
    shareTakeAuditionTip: "试听 / 停止当前选中配乐",
    shareMusicSelectedTake: "版本 #{idx} · {style}",
    shareNextAtelierBtn: "下一步 · 装入信封",
    shareAtelierBackTip: "返回修改信笺",
    shareAtelierTabPaper: "棉浆信封",
    shareAtelierTabBotanical: "干花压花",
    shareAtelierTabRibbon: "丝带束腰",
    shareAtelierTabWax: "不规则火漆",
    shareAtelierTabDraw: "手绘印章",
    shareAtelierWaxShape: "换不规则蜡形",
    shareAtelierGoldBrush: "浮雕扫金",
    shareAtelierDrawHint: "在圆形印面上自由手绘，实时压印为 3D 火漆浮雕",
    shareAtelierDrawUndo: "撤销",
    shareAtelierDrawClear: "清空",
    shareAtelierRibbonThin: "细款",
    shareAtelierRibbonWide: "宽款",
    shareCreateBtn: "落印封缄 · 生成分享",
    shareCreatingBtn: "正在封缄投递...",
    shareDownloadDirectBtn: "导出独立离线 H5 (.html)",
    shareResultTitle: "专属火漆已落印 · 静候启封",
    shareResultDesc: "好友打开后将在活点地图上看到自己的名字，亲手揭开你定制的银盘火漆信封，再由红色邮筒吐出信纸。",
    shareResultStorageNote: "分享链接需要收信人能访问此服务器，且服务器持续运行并保留贺卡数据。可下载下方离线 .html 文件保存。",
    shareEnvelopeTo: "{name} 亲启",
    shareCopyBtn: "复制链接",
    shareCopiedBtn: "已复制",
    shareOpenBtn: "预览 H5",
    shareDownloadBtn: "离线 H5 (.html)",
    shareEditAgainBtn: "重新修改信件",
    shareErrNeedName: "请填写被分享者的名字（将呈现在对方的活点地图上）",
    shareErrNeedMsg: "请写下你想送出的祝福话语",
    shareErrFailed: "生成分享卡片失败：{msg}",
    shareToastCopied: "分享链接已复制，发给好友即可打开 H5",
    shareToastDownloaded: "已请求下载，请在浏览器下载列表中查看 .html 文件",
    shareErrDownload: "离线文件下载失败，请检查网络后重试。",
    shareToastCreated: "来信已投递入筒！「{name}」已刻入活点地图",

    // Shared H5 Viewer (French Silver Tray Envelope + Vintage Crimson Postbox)
    shareTrayEnvelopeHint: "轻点专属火漆，拆开这份冬日来信",
    shareEnvelopeHint: "轻点红色邮筒，取出你的冬日来信",
    shareBackToEnvelopeTip: "重赏银盘火漆信封",
    shareLetterDear: "亲爱的 {name}：",
    shareLetterSignOff: "顺颂冬安，",
    shareLetterFrom: "{sender}",
    shareLetterClose: "收起信笺 · 步入雪夜",
    shareLetterReseal: "重新收入邮筒",
    shareMakeOwnCta: "用你的哼唱，也封缄一封冬日来信 →",
    shareViewerKeepsakeSave: "下载离线 .html 副本，在本地保存与重温",
    shareTipDownloadKeepsake: "下载离线纪念版 (.html) 永久保存",
    shareToastSavingOffline: "正在打包离线珍藏版 (.html)，下载后可在本地打开",
    shareScrollCue: "滑动阅读全文",
    shareTipOpenLetter: "打开红色邮筒来信",
    shareTipPlayPause: "播放 / 暂停音乐",
    shareTipPureCanvas: "纯享画面 (按 H 恢复)",
    shareToastOpened: "轻点下方来信图标，可随时重读这份冬日祝福",
    shareToastAudioTap: "轻点播放按钮聆听为你封缄的冬日音乐",
    shareNotFoundTitle: "这封冬日密信似乎已随雪飘散",
    shareNotFoundDesc: "链接无效或分享卡片不存在，请联系送出贺卡的朋友重新分享。",
  },

  en: {
    pageTitleMain: "Air de Noël | Personalized Musical Christmas Cards",
    pageTitleShare: "For {name} · Air de Noël",
    langSwitchTip: "Switch Language (English / 中文)",

    // Drawer: Live Mix
    drawerMixTitle: "Live Mix",
    drawerTakesTitle: "My music",
    drawerTakesBadge: "Click to audition",
    tipTakeSingle: "Take #{idx} ({style}) · Saved locally",
    tipTakeCycle: "Take #{cur}/{total} ({style}) · Click to switch",
    toastTakeSwitched: "Switched to take #{idx} ({style})",
    toastTakesRestored: "Restored {count} saved take(s)",
    badgeLive: "Live",
    treeStyles: {
      ribbon: "Ribbon Stream Tree",
      stardust: "Stardust Veil Tree",
    },
    volLabel: "Master Vol",
    volHint: "Adjust master playback volume",

    // Drawer: AI Generation
    drawerAiTitle: "Christmas ensemble",
    drawerRegenBtn: "Compose another",
    drawerHumPreviewLabel: "My recording",
    drawerHumPreviewHint: "Listen to your recorded hum",
    drawerRawHumBtn: "Play recording",
    drawerRawHumStop: "Stop Hum",
    tipPreviewRawReady: "Audition your last recorded hum",
    stylePresets: {
      warm_piano: "Warm Piano",
      jazz_lounge: "Jazz Lounge",
      dreamy_orch: "Holiday Strings",
      cozy_lofi: "Cozy Lo-Fi",
    },
    tipStylePresets: "Click to cycle styles",
    tipStylePresetCycle: "{name} · Click to cycle styles",
    takeTitle: "Christmas tune",

    // Dock tooltips
    tipRecStart: "Tap the mic and hum a few notes",
    tipRecAgain: "Re-record humming",
    tipRecProgress: "Recording {sec}s · Click to stop",
    tipGenNeedMic: "Click the mic on the left to hum first",
    tipGenNeedMicShort: "Record a hum first",
    tipGenerating: "The ensemble is composing…",
    tipGenDirty: "Compose another in this style",
    tipGenDirtyDrawer: "Compose another in this style",
    tipGenReady: "Compose another from this hum",
    tipGenReadyDrawer: "Compose another from this hum",
    tipExportAcc: "Download Christmas tune (WAV)",
    tipPlayPause: "Play / Pause",
    tipShareCard: "Pen a Winter Holiday Letter",
    tipBgCycle: "Scene ({cur}/{total}): {name} · Click to switch",
    tipTreeStyleCycle: "Tree ({cur}/2): {name} · Click to switch (T)",
    tipScatter: "Toggle Nebula / Tree (Space)",
    tipPureCanvas: "Clean Canvas (Press H to restore)",
    tipDrawer: "Music & volume",

    // Stamps
    stamps: {
      sleigh_bells: "Sleigh Bells",
      piano: "Fireside Piano",
      celesta: "Celesta",
      strings: "Velvet Strings",
      flute: "Woodland Flute",
      harp: "Moonlit Harp",
      double_bass: "Double Bass",
      saxophone: "Mellow Saxophone",
    },
    stampOff: "Add {name}",
    stampOn: "Remove {name}",

    // Backdrops
    backdrops: {
      hogwarts_hall: "Candlelit Great Hall",
      hp_astronomy_tower: "Astronomy Tower",
      hp_gryffindor_common: "Fireside Common Room",
      hp_duke_library: "Midnight Library",
      eu_prague_baroque_gallery: "Baroque Candlelit Gallery",
      eu_vienna_opera: "Rococo Gilded Opera",
      eu_alpine_conservatory: "Alpine Glass Conservatory",
      eu_nordic_manor: "Nordic Oak Manor",
    },

    // Whispers / Toasts
    toastPresetCleared: "Style preset cleared",
    toastDirtyStamp: "Instruments selected. Tap the star to compose another tune.",
    toastNeedMic: "Click the mic on the left to hum first",
    toastGenerating: "The ensemble is composing · {sec}s",
    toastGenerated: "Your Christmas tune is ready",
    toastGenFailed: "Couldn’t compose this tune. Please try again.",
    toastMicFailed: "Microphone unavailable: {msg}",
    toastRecRunning: "{sec}s / 10s · Tap the mic to stop",
    toastRecTooShort: "Recording too short — hum for 3 to 10 seconds",
    humVariation: "The melody and rhythm may change.",
    humRecordedDur: "{sec}s",
    humCancel: "Cancel",
    humPreview: "Listen",
    humInspiration: "Your hum inspires a new Christmas tune.",
    humStopPreview: "Stop",
    humRerecord: "Redo",
    humConfirmGen: "Compose",
    toastPaused: "Paused",
    toastPlaying: "Now playing",
    toastNeedAccForDownload: "Compose a Christmas tune before downloading",
    toastExportedAcc: "Christmas tune exported (WAV)",
    toastPureCanvas: "Clean canvas active — press H or Esc to restore controls",
    toastBgSwitched: "Scene ({cur}/{total}): {name}",
    toastTreeStyleSwitched: "Tree style: {name}",
    toastWelcomeHum: "Hum a few notes. Let the ensemble take it from there.",
    toastLangSwitched: "Switched to English",

    // Audio engine feedback
    audioFalKeyMissing: "Set FAL_KEY on the server.",
    audioNeedInput: "Please hum into the mic or upload audio first",
    audioNoPitchDetected: "No clear hummed melody detected — please hum closer to the mic",
    audioGenHttpFail: "Generation failed ({status})",

    // Marauder's Map
    oathMainTop: ["I ", "solemnly ", "swear ", "that"],
    oathMainBottom: ["I am ", "about ", "to ", "hum."],
    oathShareTop: ["I ", "solemnly ", "swear ", "this gift"],
    oathShareBottomPrefix: ["is ", "for "],

    // Kraft Paper Share Card Composer (Vintage Stationery Style)
    shareDearPrefix: "Dearest",
    shareToPlaceholder: "Recipient's name",
    shareAddrLine: "{scene}, Beneath the Starlit Tree",
    shareMsgPlaceholder: "Pen your warm winter wishes upon this holiday stationery...",
    sharePresetsBtn: "Inspire me",
    sharePresets: [
      "May tonight's candlelight, snowfall, and melody wrap around you warmly. Merry Christmas!",
      "Folding this winter's stardust and music into stationery for you — may wonders find you all year.",
      "Snow drifts outside while the hearth glows bright. May this luminous tree and song keep you company tonight.",
      "No wand required — the moment your letter glides out of this crimson postbox, snow and music dance just for you. Happy Holidays!",
      "Wishing you a season filled with gentle surprises, warm melodies, and glowing fireside nights.",
    ],
    shareFromPlaceholder: "Your name",
    shareMetaScene: "Scene",
    shareMetaMusic: "Music",
    shareMusicGeneratedAcc: "Christmas ensemble (instrumental)",
    shareMusicBgm: 'Vintage Jazz "Jingle Bells"',
    shareTakePickerLabel: "Choose a tune for your letter",
    shareTakeBgmChip: "Classic BGM",
    shareTakeAuditionTip: "Audition / stop selected track",
    shareMusicSelectedTake: "Take #{idx} · {style}",
    shareNextAtelierBtn: "Next · Craft Envelope",
    shareAtelierBackTip: "Back to letter",
    shareAtelierTabPaper: "Cotton",
    shareAtelierTabBotanical: "Florals",
    shareAtelierTabRibbon: "Ribbon",
    shareAtelierTabWax: "Wax Seal",
    shareAtelierTabDraw: "Hand-Draw",
    shareAtelierWaxShape: "Wax Shape",
    shareAtelierGoldBrush: "Gold Brush",
    shareAtelierDrawHint: "Draw freely on the brass stamp face — embosses live in 3D wax",
    shareAtelierDrawUndo: "Undo",
    shareAtelierDrawClear: "Clear",
    shareAtelierRibbonThin: "Thin",
    shareAtelierRibbonWide: "Wide",
    shareCreateBtn: "Stamp & Share",
    shareCreatingBtn: "Sealing letter...",
    shareDownloadDirectBtn: "Export Offline H5 (.html)",
    shareResultTitle: "Custom Wax Stamped · Ready to Deliver",
    shareResultDesc: "Your recipient will see their name on the Marauder's Map, break your handcrafted wax seal on the silver tray, then watch the crimson postbox print your letter.",
    shareResultStorageNote: "Recipients need access to this server. Links work while the server is running and keeps the card data. Download an offline .html copy below to keep.",
    shareEnvelopeTo: "To: {name}",
    shareCopyBtn: "Copy Link",
    shareCopiedBtn: "Copied",
    shareOpenBtn: "Preview H5",
    shareDownloadBtn: "Offline H5 (.html)",
    shareEditAgainBtn: "Edit Letter",
    shareErrNeedName: "Please enter the recipient's name (shown on the Marauder's Map)",
    shareErrNeedMsg: "Please write your blessing message",
    shareErrFailed: "Failed to create share card: {msg}",
    shareToastCopied: "Share link copied! Send it to open the H5 card",
    shareToastDownloaded: "Check your browser’s downloads for the .html file.",
    shareErrDownload: "Download failed. Check your connection and retry.",
    shareToastCreated: 'Posted in the crimson box! "{name}" now walks the Marauder\'s Map',

    // Shared H5 Viewer (French Silver Tray Envelope + Vintage Crimson Postbox)
    shareTrayEnvelopeHint: "Tap the handcrafted wax seal to unseal your winter letter",
    shareEnvelopeHint: "Tap the crimson postbox to eject your winter letter",
    shareBackToEnvelopeTip: "Admire handcrafted envelope",
    shareLetterDear: "Dearest {name},",
    shareLetterSignOff: "Yours ever,",
    shareLetterFrom: "{sender}",
    shareLetterClose: "Enter Winter Scene",
    shareLetterReseal: "Tuck back into postbox",
    shareMakeOwnCta: "Hum your own carol & seal a winter letter →",
    shareViewerKeepsakeSave: "Download an offline .html copy to keep and open locally",
    shareTipDownloadKeepsake: "Download offline keepsake (.html) forever",
    shareToastSavingOffline: "Downloading an offline keepsake (.html) to open locally",
    shareScrollCue: "Scroll to read more",
    shareTipOpenLetter: "Open Crimson Postbox Letter",
    shareTipPlayPause: "Play / Pause Music",
    shareTipPureCanvas: "Clean Canvas (Press H to restore)",
    shareToastOpened: "Tap the letter icon below anytime to re-read your winter letter",
    shareToastAudioTap: "Tap Play to hear your bespoke winter melody",
    shareNotFoundTitle: "This winter letter has drifted away",
    shareNotFoundDesc: "The link is invalid or no longer exists. Please ask your friend to send a fresh postcard.",
  },
};

export function normalizeLang(raw) {
  if (!raw || typeof raw !== "string") return null;
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith("zh")) return "zh";
  if (lower.startsWith("en")) return "en";
  return null;
}

export function detectInitialLang(preferredLang = null) {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeLang(params.get("lang"));
    if (fromQuery) return fromQuery;
  } catch {
    // ignore
  }
  const fromPreferred = normalizeLang(preferredLang);
  if (fromPreferred) return fromPreferred;

  // Strictly follow browser request language list (Chinese -> zh, all others -> en)
  const candidates =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language || navigator.userLanguage || ""];
  for (const raw of candidates) {
    if (!raw) continue;
    if (String(raw).trim().toLowerCase().startsWith("zh")) return "zh";
    return "en";
  }
  return "en";
}

let currentLang = detectInitialLang();
const langListeners = new Set();

export function getLang() {
  return currentLang;
}

export function setLang(lang, { persist = true, silent = false } = {}) {
  const next = normalizeLang(lang) || "zh";
  currentLang = next;
  document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
  if (persist) {
    try {
      localStorage.setItem("snowglobe_lang", next);
    } catch {
      // ignore
    }
  }
  applyStaticI18n();
  if (!silent) {
    console.info(`[AirDeNoel:i18n] Language switched to ${next}`);
  }
  for (const fn of langListeners) {
    try {
      fn(next);
    } catch (err) {
      console.error("[AirDeNoel:i18n] Listener error:", err);
    }
  }
  return next;
}

export function toggleLang() {
  return setLang(currentLang === "zh" ? "en" : "zh");
}

export function onLangChange(fn) {
  if (typeof fn === "function") langListeners.add(fn);
  return () => langListeners.delete(fn);
}

export function t(key, vars = null, lang = currentLang) {
  const dict = I18N_MESSAGES[lang] || I18N_MESSAGES.zh;
  const parts = String(key).split(".");
  let val = dict;
  for (const p of parts) {
    if (val && typeof val === "object" && p in val) {
      val = val[p];
    } else {
      val = undefined;
      break;
    }
  }
  if (val === undefined) {
    val = I18N_MESSAGES.zh;
    for (const p of parts) {
      if (val && typeof val === "object" && p in val) {
        val = val[p];
      } else {
        return key;
      }
    }
  }
  if (typeof val !== "string" || !vars) return val;
  return val.replace(/\{(\w+)\}/g, (_, name) => (vars[name] !== undefined ? String(vars[name]) : `{${name}}`));
}

export function applyStaticI18n(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    const val = t(el.dataset.i18n);
    if (typeof val === "string") el.textContent = val;
  });
  root.querySelectorAll("[data-i18n-tip]").forEach((el) => {
    const val = t(el.dataset.i18nTip);
    if (typeof val === "string") el.dataset.tip = val;
  });
  root.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const val = t(el.dataset.i18nTitle);
    if (typeof val === "string") el.title = val;
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const val = t(el.dataset.i18nPlaceholder);
    if (typeof val === "string") el.placeholder = val;
  });
}

// Expose lightweight helper for non-module scripts such as audioEngine.js
window.SnowglobeI18n = {
  t,
  getLang,
  setLang,
  toggleLang,
};
