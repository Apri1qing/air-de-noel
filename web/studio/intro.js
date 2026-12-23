import { initMarauderIntro } from "/static/marauder.js?v=air1";
import { getLang, setLang, t } from "/static/i18n.js?v=air18";

setLang(getLang(), { persist: false, silent: true });
export const directAtelier = new URLSearchParams(window.location.search).get("atelier") === "1";

// 魔杖可先于 3D 场景交互；只有实际翻开时才需要工作室就绪。
let studio;
let resolveStudio;
const studioReady = new Promise((resolve) => { resolveStudio = resolve; });

export function connectStudio(callbacks) {
  studio = callbacks;
  resolveStudio();
}

export const intro = directAtelier ? null : initMarauderIntro({
  getOathCopy: () => {
    const bot = t("oathMainBottom");
    return {
      topWords: t("oathMainTop"),
      bottomPrefix: Array.isArray(bot) ? bot.slice(0, 3) : ["I am ", "about ", "to "],
      highlightWord: Array.isArray(bot) ? bot[3] : "hum.",
    };
  },
  onInteract: () => studio?.onInteract(),
  onOpening: async () => {
    if (!studio) await studioReady;
    studio.onOpening();
  },
  onOpened: () => studio.onOpened(),
});
