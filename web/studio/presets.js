/**
 * Studio timbre stamps, style presets, tree icons, and parameter helpers.
 */

export const STAMPS = [
  {
    id: "sleigh_bells",
    color: "#dfd1b4",
    glow: "rgba(223, 209, 180, 0.52)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 5V4a3 3 0 0 1 6 0v1 M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M4 12h16 M9 16l3 2 3-2 M12 18v3"/>
    </svg>`,
  },
  {
    id: "piano",
    color: "#d9b782",
    glow: "rgba(217, 183, 130, 0.50)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 5h18v14H3z M7.5 12v7 M12 5v14 M16.5 12v7 M6.5 5v7h2V5 M15.5 5v7h2V5"/>
    </svg>`,
  },
  {
    id: "celesta",
    color: "#dde3e1",
    glow: "rgba(221, 227, 225, 0.52)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 13h18v6H3z M7 14v3 M11 14v3 M15 14v3 M18 14v3 M11 2q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5Z M19 3v4 M17 5h4"/>
    </svg>`,
  },
  {
    id: "strings",
    color: "#fff3d6",
    glow: "rgba(255, 243, 214, 0.58)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 3l3 3 M20 4 8 16 M14 7C10 4 8 7 9 10Q10 13 7 12C1 11 1 16 5 19S13 22 12 17Q11 14 14 15C17 16 20 13 17 10 M7 14l3 3 M14 21l8-12"/>
    </svg>`,
  },
  {
    id: "flute",
    color: "#b9c2be",
    glow: "rgba(185, 194, 190, 0.48)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M2 19 19 2l3 3L5 22z M5 16l3 3 M16 5l3 3 M9 15l.3-.3 M11.5 12.5l.3-.3 M14 10l.3-.3 M17.5 6.5l.4-.4"/>
    </svg>`,
  },
  {
    id: "harp",
    color: "#d6dbd7",
    glow: "rgba(214, 219, 215, 0.48)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 5Q9 1 13 6T20 4L17 20H8L4 5Z M4 5l11 15 M9 4v7 M12 5v10 M15 8v10 M7 21h11"/>
    </svg>`,
  },
  {
    id: "double_bass",
    color: "#c5ccd2",
    glow: "rgba(197, 204, 210, 0.50)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 2h2v2h-2v14 M10 4h4 M10 8C5 7 7 11 8 12S3 17 8 20Q12 22 16 20C21 17 15 13 16 12S19 7 14 8 M10 16h4 M12 21v2 M18 4l2 15"/>
    </svg>`,
  },
  {
    id: "saxophone",
    color: "#cfb584",
    glow: "rgba(207, 181, 132, 0.52)",
    svg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 5l4-2q3-1 4 3l3 11q1 3 3 0l-1-5 M15 12l7-2 M21 11l-1 7c-1 5-7 5-9 0L9 7 6 6 M10 10l2-.5 M11 13l2-.5 M12 16l2-.5"/>
    </svg>`,
  },
];

export const STYLE_PRESET_ORDER = ["warm_piano", "jazz_lounge", "dreamy_orch", "cozy_lofi"];

export const STYLE_PRESET_STAMPS = {
  warm_piano: { piano: 1, strings: 1, sleigh_bells: 1 },
  jazz_lounge: { piano: 1, double_bass: 1, saxophone: 1 },
  dreamy_orch: { strings: 1, flute: 1, harp: 1, celesta: 1 },
  cozy_lofi: { piano: 1, double_bass: 1, celesta: 1 },
};

export const STYLE_PRESET_GLOW = {
  warm_piano: "rgba(235, 208, 151, 0.28)",
  jazz_lounge: "rgba(232, 168, 108, 0.30)",
  dreamy_orch: "rgba(205, 224, 255, 0.30)",
  cozy_lofi: "rgba(196, 170, 240, 0.30)",
};

export const STYLE_PRESET_ICONS = {
  warm_piano: `<rect x="3.5" y="5.5" width="17" height="13" rx="2" /><line x1="9" y1="5.5" x2="9" y2="18.5" /><line x1="15" y1="5.5" x2="15" y2="18.5" /><line x1="9" y1="5.5" x2="9" y2="12.5" stroke-width="2.6" /><line x1="15" y1="5.5" x2="15" y2="12.5" stroke-width="2.6" />`,
  jazz_lounge: `<path d="M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" /><path d="M9 17.5V5.5l10-2v12" /><path d="M19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" />`,
  dreamy_orch: `<path d="M12 3.2l2.1 5.6 5.9 0.4-4.5 3.8 1.4 5.8L12 15.8l-4.9 3 1.4-5.8-4.5-3.8 5.9-0.4z" />`,
  cozy_lofi: `<circle cx="12" cy="12" r="8.2" /><circle cx="12" cy="12" r="2.2" /><path d="M12 6.8a5.2 5.2 0 0 1 5.2 5.2" opacity="0.65" />`,
};

export const TREE_STYLE_ICONS = {
  ribbon: `<path d="M12 3.2c-1.8 1.5 2.4 2.4 0 3.9-2.8 1.7 3.6 2.7 0 4.6-3.9 2 4.8 3.2 0 5.3-4.6 1.8 5.2 2.4 6.2 2.6" /><line x1="6" y1="20" x2="18" y2="20" opacity="0.65" />`,
  stardust: `<polygon points="12,3.2 19.2,18.4 4.8,18.4" opacity="0.28" stroke-dasharray="1.8 2.4" /><circle cx="12" cy="4.4" r="1.15" fill="currentColor" stroke="none" /><circle cx="9.6" cy="9.4" r="0.9" fill="currentColor" stroke="none" /><circle cx="14.2" cy="10.2" r="0.85" fill="currentColor" stroke="none" /><circle cx="11.8" cy="13.2" r="1.05" fill="currentColor" stroke="none" /><circle cx="7.9" cy="15.8" r="0.95" fill="currentColor" stroke="none" /><circle cx="15.9" cy="16.1" r="0.95" fill="currentColor" stroke="none" /><circle cx="12.2" cy="17.4" r="0.85" fill="currentColor" stroke="none" /><line x1="5.5" y1="20.2" x2="18.5" y2="20.2" stroke-dasharray="1.5 2.3" opacity="0.7" />`,
};

export function createDefaultStampLevels() {
  return Object.fromEntries(STAMPS.map(({ id }) => [id, 0]));
}

export function getActiveWeights(stampLevels) {
  return Object.fromEntries(STAMPS.filter(({ id }) => stampLevels[id]).map(({ id }) => [id, 1]));
}
