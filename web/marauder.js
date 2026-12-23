/**
 * Marauder's Map ("活点地图") Interactive Wand Opening Ritual
 * 1:1 MinaLima folded parchment edition:
 * 1) Opens onto 100% BLANK 8-panel accordion parchment.
 * 2) Waving/holding the wand (or swiping on mobile) bleeds in the copperplate Hogwarts castle cover,
 *    flanking floorplans, walking footprints (including recipient's custom banner trail in Share mode!),
 *    and the localized oath scroll.
 * 3) Once 100% revealed, it HOLDS indefinitely (NO auto-open) and swings open
 *    from the center seam ONLY when the user explicitly clicks/taps the parchment.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

function estimateTextUnits(text) {
  let units = 0;
  for (const ch of String(text || "")) {
    // CJK / full-width glyphs are roughly 1.0 unit; Latin glyphs ~0.58 unit
    units += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 1.0 : 0.58;
  }
  return Math.max(2, units);
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function injectRecipientTrails(svgRoot, recipientName, senderName) {
  const cleanRecipient = String(recipientName || "").trim();
  if (!cleanRecipient) return;

  const footprintsGroup = svgRoot.querySelector(".marauder-footprints");
  if (!footprintsGroup) return;

  // Remove any previously injected dynamic guest trail
  footprintsGroup.querySelectorAll(".marauder-recipient-trail, .marauder-sender-trail").forEach((n) => n.remove());

  const recGroup = createSvgEl("g", { class: "marauder-recipient-trail" });

  // Five animated crimson-sepia footsteps approaching the Hogwarts Castle entrance (safe on both 16:9 & 9:16)
  const steps = [
    { x: 646, y: 744, rot: 54, cls: "fp-rec-1" },
    { x: 668, y: 726, rot: 46, cls: "fp-rec-2" },
    { x: 694, y: 716, rot: 58, cls: "fp-rec-3" },
    { x: 717, y: 700, rot: 50, cls: "fp-rec-4" },
    { x: 742, y: 690, rot: 44, cls: "fp-rec-5" },
  ];

  for (const st of steps) {
    const g = createSvgEl("g", {
      class: `fp-step-recipient ${st.cls}`,
      transform: `translate(${st.x}, ${st.y}) rotate(${st.rot}) scale(0.95)`,
    });
    const use = createSvgEl("use", { href: "#marauderFootprintPair" });
    g.appendChild(use);
    recGroup.appendChild(g);
  }

  // Authentic Marauder's Map folded parchment ribbon banner carrying the recipient's name
  const displayName = cleanRecipient.length > 20 ? `${cleanRecipient.slice(0, 19)}…` : cleanRecipient;
  const units = estimateTextUnits(displayName);
  const fontSize = units > 11 ? 12.2 : units > 7.5 ? 13.8 : 15.4;
  const halfW = Math.max(46, Math.min(86, Math.round(units * fontSize * 0.56 + 18)));
  const halfH = 14.5;

  const bannerAnchor = createSvgEl("g", {
    class: "recipient-banner-anchor",
    transform: "translate(712, 734) rotate(-7)",
  });
  const bannerFloat = createSvgEl("g", { class: "recipient-banner-group" });

  // Left & right folded ribbon swallowtails
  const leftTail = createSvgEl("polygon", {
    class: "recipient-banner-fold",
    points: `${-halfW + 6},${-halfH + 4} ${-halfW - 14},${-halfH + 8} ${-halfW - 7},${4} ${-halfW - 15},${halfH + 5} ${-halfW + 6},${halfH + 1}`,
  });
  const rightTail = createSvgEl("polygon", {
    class: "recipient-banner-fold",
    points: `${halfW - 6},${-halfH + 4} ${halfW + 14},${-halfH + 8} ${halfW + 7},${4} ${halfW + 15},${halfH + 5} ${halfW - 6},${halfH + 1}`,
  });

  // Gently arched main parchment banner body
  const bodyPath = createSvgEl("path", {
    class: "recipient-banner-body",
    d: `M ${-halfW},${-halfH + 2} Q 0,${-halfH - 5} ${halfW},${-halfH + 2} L ${halfW},${halfH - 1} Q 0,${halfH - 7} ${-halfW},${halfH - 1} Z`,
  });
  const innerLine = createSvgEl("path", {
    class: "recipient-banner-inner",
    d: `M ${-halfW + 4},${-halfH + 4.5} Q 0,${-halfH - 2} ${halfW - 4},${-halfH + 4.5} M ${-halfW + 4},${halfH - 3.5} Q 0,${halfH - 9.5} ${halfW - 4},${halfH - 3.5}`,
  });

  const nameText = createSvgEl("text", {
    class: "recipient-banner-name",
    x: "0",
    y: "3.2",
    "text-anchor": "middle",
    style: `font-size:${fontSize.toFixed(1)}px`,
  });
  nameText.textContent = displayName;

  bannerFloat.appendChild(leftTail);
  bannerFloat.appendChild(rightTail);
  bannerFloat.appendChild(bodyPath);
  bannerFloat.appendChild(innerLine);
  bannerFloat.appendChild(nameText);
  bannerAnchor.appendChild(bannerFloat);
  recGroup.appendChild(bannerAnchor);
  footprintsGroup.appendChild(recGroup);

  // Optional sender footsteps on the symmetrical open right castle lawn (above the right scroll curl)
  const cleanSender = String(senderName || "").trim();
  if (cleanSender) {
    const senderGroup = createSvgEl("g", { class: "marauder-sender-trail" });
    const sSteps = [
      { x: 1004, y: 720, rot: -52, cls: "fp-6" },
      { x: 982, y: 706, rot: -44, cls: "fp-7" },
      { x: 958, y: 694, rot: -56, cls: "fp-8" },
      { x: 934, y: 684, rot: -48, cls: "fp-9" },
    ];
    for (const st of sSteps) {
      const g = createSvgEl("g", {
        class: `fp-step-sender ${st.cls}`,
        transform: `translate(${st.x}, ${st.y}) rotate(${st.rot}) scale(0.86)`,
      });
      g.appendChild(createSvgEl("use", { href: "#marauderFootprintPair" }));
      senderGroup.appendChild(g);
    }
    const senderLabel = createSvgEl("text", {
      class: "fp-sender-label",
      x: "978",
      y: "726",
      "text-anchor": "middle",
      transform: "rotate(7 978 726)",
    });
    senderLabel.textContent = cleanSender.length > 16 ? `${cleanSender.slice(0, 15)}…` : cleanSender;
    senderGroup.appendChild(senderLabel);
    footprintsGroup.appendChild(senderGroup);
  }
}

function mountMarauderMarkup(overlay) {
  if (!overlay || overlay.querySelector("#mapFlapLeft")) return;
  const blankSrc = overlay.dataset.blankSrc || "";

  overlay.innerHTML = `
    <svg class="marauder-svg-defs" width="0" height="0" aria-hidden="true">
      <defs>
        <filter id="inkBleedFilter" x="-12%" y="-18%" width="124%" height="136%">
          <feTurbulence type="fractalNoise" baseFrequency="0.042" numOctaves="3" seed="7" result="noise" />
          <feDisplacementMap id="inkDisplace" in="SourceGraphic" in2="noise" scale="14" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <g id="marauderFootprintPair">
          <path d="M0 -8 C2.4 -8, 3.6 -5.2, 3.3 -2.2 C3.0 0.4, 2.0 2.0, 0 2.0 C-2.0 2.0, -3.0 0.4, -3.3 -2.2 C-3.6 -5.2, -2.4 -8, 0 -8 Z" />
          <path d="M-2.2 3.6 L2.2 3.6 C2.5 5.4, 1.8 7.4, 0 7.4 C-1.8 7.4, -2.5 5.4, -2.2 3.6 Z" />
        </g>
        <g id="marauderXmasWreath">
          <path fill="#1e7f36" stroke="#10441c" stroke-width="0.75" fill-rule="evenodd" d="M 0,-10.2 C 2.4,-10.5 4.2,-9.2 5.4,-7.9 C 7.4,-7.9 9.0,-6.2 8.7,-4.1 C 10.3,-2.5 10.6,-0.2 9.4,1.6 C 10.4,3.8 9.2,6.2 7.1,6.8 C 5.8,8.8 3.2,9.7 0.9,8.7 C 0,9.4 -0.9,8.7 -0.9,8.7 C -3.2,9.7 -5.8,8.8 -7.1,6.8 C -9.2,6.2 -10.4,3.8 -9.4,1.6 C -10.6,-0.2 -10.3,-2.5 -8.7,-4.1 C -9.0,-6.2 -7.4,-7.9 -5.4,-7.9 C -4.2,-9.2 -2.4,-10.5 0,-10.2 Z M 0,-4.6 A 4.6,4.6 0 1,0 0,4.6 A 4.6,4.6 0 1,0 0,-4.6 Z" />
          <circle cx="0" cy="-0.4" r="7.0" fill="none" stroke="#145c26" stroke-width="1.6" stroke-dasharray="3.2 1.8" />
          <g fill="#238c3d" stroke="#10441c" stroke-width="0.55">
            <polygon points="0,-11.0 1.7,-8.6 -1.7,-8.6" />
            <polygon points="7.5,-7.6 7.0,-4.8 4.8,-6.8" />
            <polygon points="10.7,0.2 8.2,1.9 8.2,-1.5" />
            <polygon points="7.6,7.0 4.8,6.6 6.8,4.4" />
            <polygon points="-7.5,-7.6 -4.8,-6.8 -7.0,-4.8" />
            <polygon points="-10.7,0.2 -8.2,-1.5 -8.2,1.9" />
            <polygon points="-7.6,7.0 -6.8,4.4 -4.8,6.6" />
          </g>
          <g fill="#ef2330" stroke="#6e0d12" stroke-width="0.45">
            <circle cx="-1.1" cy="-7.6" r="1.2" />
            <circle cx="1.2" cy="-7.5" r="1.15" />
            <circle cx="0" cy="-8.8" r="1.1" />
            <circle cx="-6.8" cy="-2.2" r="1.1" />
            <circle cx="-7.7" cy="-0.6" r="1.0" />
            <circle cx="6.8" cy="-2.2" r="1.1" />
            <circle cx="7.7" cy="-0.6" r="1.0" />
          </g>
          <circle cx="0" cy="-4.7" r="1.5" fill="#e6a817" stroke="#6b4406" stroke-width="0.45" />
          <g fill="#e6222e" stroke="#6e0d12" stroke-width="0.6" stroke-linejoin="round">
            <path d="M 0,7.5 C -2.8,5.1 -6.1,5.6 -5.4,8.2 C -4.9,9.9 -1.8,9.2 0,7.5 Z" />
            <path d="M 0,7.5 C 2.8,5.1 6.1,5.6 5.4,8.2 C 4.9,9.9 1.8,9.2 0,7.5 Z" />
            <path d="M -0.6,8.0 L -3.9,12.2 L -2.0,11.6 L -0.4,12.7 L 0,8.2 Z" />
            <path d="M 0.6,8.0 L 3.9,12.2 L 2.0,11.6 L 0.4,12.7 L 0,8.2 Z" />
            <circle cx="0" cy="7.6" r="1.45" />
          </g>
        </g>
        <g id="marauderHollySprig">
          <path fill="#1e7f36" stroke="#10441c" stroke-width="0.6" d="M 0,0 C -4.5,-2.8 -8.2,-1.5 -10.5,1.2 C -7.4,2.8 -3.6,2.2 0,0 Z" />
          <path fill="#238c3d" stroke="#10441c" stroke-width="0.6" d="M 0,0 C -2.6,-4.8 -0.6,-8.8 2.4,-10.2 C 3.8,-6.8 2.5,-3.2 0,0 Z" />
          <g fill="#e6222e" stroke="#6e0d12" stroke-width="0.45">
            <circle cx="0.6" cy="-0.4" r="1.4" />
            <circle cx="-1.5" cy="1.1" r="1.25" />
            <circle cx="2.0" cy="1.3" r="1.2" />
          </g>
        </g>
        <g id="marauderSnowflake" fill="none" stroke="#8c1d18" stroke-width="0.95" stroke-linecap="round">
          <line x1="0" y1="-8" x2="0" y2="8" />
          <line x1="-6.93" y1="-4" x2="6.93" y2="4" />
          <line x1="-6.93" y1="4" x2="6.93" y2="-4" />
          <path d="M -1.8,-5.5 L 0,-3.8 L 1.8,-5.5 M -1.8,5.5 L 0,3.8 L 1.8,5.5" />
          <path d="M -5.6,-1.2 L -3.3,-1.9 L -3.9,-4.3 M 5.6,1.2 L 3.3,1.9 L 3.9,4.3" />
          <path d="M -3.9,4.3 L -3.3,1.9 L -5.6,1.2 M 3.9,-4.3 L 3.3,-1.9 L 5.6,-1.2" />
          <circle cx="0" cy="0" r="1.4" />
        </g>
      </defs>
    </svg>

    <div class="map-flap map-flap-left" id="mapFlapLeft">
      <div class="map-sheet-inner">
        <div class="map-base-parchment">
          <img id="marauderBlankImg" alt="" draggable="false" />
          <div class="map-accordion-folds" aria-hidden="true"></div>
        </div>

        <div class="map-ink-layer">
          <svg class="map-master-svg" viewBox="0 0 1664 936" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <defs>
              <path id="oathArcTop" d="M 642,780 Q 788,828 934,778" />
              <path id="oathArcBottom" d="M 642,806 Q 788,854 934,804" />
            </defs>

            <image id="marauderInkImg" x="0" y="0" width="1664" height="936" preserveAspectRatio="none" />

            <g class="marauder-footprints">
              <g class="fp-step fp-1" transform="translate(566, 706) rotate(-14)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-2" transform="translate(581, 678) rotate(-8)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-3" transform="translate(571, 646) rotate(4)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-4" transform="translate(588, 616) rotate(10)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-5" transform="translate(580, 582) rotate(12)"><use href="#marauderFootprintPair" /></g>
              <text class="fp-label" x="598" y="654" transform="rotate(-12 598 654)">Moony</text>

              <g class="fp-step fp-6" transform="translate(1078, 704) rotate(10)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-7" transform="translate(1094, 674) rotate(4)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-8" transform="translate(1080, 642) rotate(-6)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-9" transform="translate(1096, 612) rotate(-10)"><use href="#marauderFootprintPair" /></g>
              <g class="fp-step fp-10" transform="translate(1084, 578) rotate(-14)"><use href="#marauderFootprintPair" /></g>
              <text class="fp-label" x="1108" y="646" transform="rotate(8 1108 646)">Padfoot</text>
            </g>

            <g class="marauder-xmas-accents">
              <use class="xmas-flake xmas-flake-1" href="#marauderSnowflake" transform="translate(618, 392) scale(1.05) rotate(12)" />
              <use class="xmas-flake xmas-flake-2" href="#marauderSnowflake" transform="translate(654, 488) scale(0.76) rotate(-18)" />
              <use class="xmas-flake xmas-flake-3" href="#marauderSnowflake" transform="translate(724, 338) scale(0.88) rotate(24)" />
              <use class="xmas-flake xmas-flake-1" href="#marauderSnowflake" transform="translate(942, 344) scale(0.92) rotate(-14)" />
              <use class="xmas-flake xmas-flake-2" href="#marauderSnowflake" transform="translate(1018, 476) scale(0.74) rotate(16)" />
              <use class="xmas-flake xmas-flake-3" href="#marauderSnowflake" transform="translate(1046, 386) scale(1.12) rotate(-22)" />
              <use class="xmas-holly" href="#marauderHollySprig" transform="translate(650, 774) rotate(-18) scale(0.92)" />
              <use class="xmas-holly" href="#marauderHollySprig" transform="translate(922, 772) rotate(18) scale(-0.92, 0.92)" />
            </g>

            <g class="oath-ink-group" filter="url(#inkBleedFilter)">
              <text class="oath-svg-line oath-line-top">
                <textPath href="#oathArcTop" startOffset="50%" text-anchor="middle"></textPath>
              </text>
              <text class="oath-svg-line oath-line-bottom">
                <textPath href="#oathArcBottom" startOffset="47.2%" text-anchor="middle"></textPath>
              </text>
              <g class="oath-wreath-anchor" transform="translate(865.8, 815.4) rotate(-10.6)">
                <g class="oath-word oath-wreath" data-word="7">
                  <use href="#marauderXmasWreath" />
                </g>
              </g>
            </g>
          </svg>
        </div>
      </div>
    </div>

    <div class="map-flap map-flap-right" id="mapFlapRight"></div>
    <canvas id="wandCanvas"></canvas>
  `;

  const blankImg = overlay.querySelector("#marauderBlankImg");
  if (blankImg && blankSrc) blankImg.src = blankSrc;
}

export function initMarauderIntro({
  onInteract,
  onOpening,
  onOpened,
  recipientName = "",
  senderName = "",
  getOathCopy = null,
} = {}) {
  const overlay = document.getElementById("marauderOverlay");
  if (overlay) {
    mountMarauderMarkup(overlay);
  }
  const wandCanvas = document.getElementById("wandCanvas");
  const flapLeft = document.getElementById("mapFlapLeft");
  const flapRight = document.getElementById("mapFlapRight");
  const inkDisplace = document.getElementById("inkDisplace");

  if (!overlay || !wandCanvas || !flapLeft || !flapRight) {
    if (onOpened) onOpened();
    return { updateCopy: () => {} };
  }

  // Inject recipient footsteps & banner into left sheet BEFORE mirroring into right flap
  const leftSheet = flapLeft.querySelector(".map-sheet-inner");
  const leftSvg = leftSheet ? leftSheet.querySelector(".map-master-svg") : null;
  if (leftSvg && recipientName) {
    injectRecipientTrails(leftSvg, recipientName, senderName);
    console.info("[Marauder] Injected recipient trail on Marauder's Map:", {
      recipientName,
      hasSender: Boolean(senderName),
    });
  }

  // Clone left full-sheet container synchronously into right flap with unique SVG path IDs
  if (leftSheet && !flapRight.querySelector(".map-sheet-inner")) {
    const rightSheet = leftSheet.cloneNode(true);
    const arcTop = rightSheet.querySelector("#oathArcTop");
    const arcBottom = rightSheet.querySelector("#oathArcBottom");
    if (arcTop) arcTop.id = "oathArcTopR";
    if (arcBottom) arcBottom.id = "oathArcBottomR";
    rightSheet.querySelectorAll("textPath").forEach((tp) => {
      const href = tp.getAttribute("href") || "";
      if (href === "#oathArcTop") tp.setAttribute("href", "#oathArcTopR");
      if (href === "#oathArcBottom") tp.setAttribute("href", "#oathArcBottomR");
    });
    flapRight.appendChild(rightSheet);
  }

  let wordElsByIndex = Array.from({ length: 8 }, (_, i) =>
    Array.from(overlay.querySelectorAll(`.oath-word[data-word="${i}"]`))
  );

  const positionOathWreaths = () => {
    overlay.querySelectorAll(".map-master-svg").forEach((svgEl) => {
      const arc = svgEl.querySelector("#oathArcBottom, #oathArcBottomR");
      const bottomTp = svgEl.querySelector(".oath-line-bottom textPath");
      const wreath = svgEl.querySelector(".oath-wreath-anchor");
      if (!arc || !bottomTp || !wreath) return;
      try {
        const totalLen = arc.getTotalLength();
        const textLen = bottomTp.getComputedTextLength();
        if (totalLen > 0 && textLen > 0) {
          const sWreath = Math.min(totalLen - 8, 0.472 * totalLen + textLen * 0.5 + 15.5);
          const p = arc.getPointAtLength(sWreath);
          const p0 = arc.getPointAtLength(Math.max(0, sWreath - 2));
          const p1 = arc.getPointAtLength(Math.min(totalLen, sWreath + 2));
          const angleRad = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          const angleDeg = (angleRad * 180) / Math.PI;
          const nx = Math.sin(angleRad);
          const ny = -Math.cos(angleRad);
          const x = p.x + nx * 6.5;
          const y = p.y + ny * 6.5;
          wreath.setAttribute("transform", `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`);
        }
      } catch {
        // Fallback transform already matches curve
      }
    });
  };

  let isReadyToOpen = false;
  let oathProgress = 0;

  const applyOathCopy = () => {
    if (typeof getOathCopy !== "function") {
      positionOathWreaths();
      return;
    }
    const copy = getOathCopy();
    if (!copy) return;

    const topParts = copy.topWords || ["I ", "solemnly ", "swear ", "that"];
    const bottomPrefix = copy.bottomPrefix || ["I am ", "about ", "to "];
    const highlight = copy.highlightWord || "hum.";

    // Scale bottom oath font slightly down when a long recipient name appears
    const bottomFullStr = bottomPrefix.join("") + highlight;
    const bottomUnits = estimateTextUnits(bottomFullStr);
    const customBottomSize = bottomUnits > 16 ? Math.max(14.5, 21 - (bottomUnits - 15) * 0.65) : null;

    overlay.querySelectorAll(".map-master-svg").forEach((svgEl) => {
      const topTp = svgEl.querySelector(".oath-line-top textPath");
      const botTp = svgEl.querySelector(".oath-line-bottom textPath");
      const botTextEl = svgEl.querySelector(".oath-line-bottom");

      if (topTp) {
        topTp.innerHTML = "";
        topParts.forEach((word, idx) => {
          const ts = createSvgEl("tspan", { class: "oath-word", "data-word": Math.min(3, idx) });
          ts.textContent = word;
          topTp.appendChild(ts);
        });
      }

      if (botTp) {
        botTp.innerHTML = "";
        bottomPrefix.forEach((word, idx) => {
          const ts = createSvgEl("tspan", { class: "oath-word", "data-word": Math.min(6, 4 + idx) });
          ts.textContent = word;
          botTp.appendChild(ts);
        });
        const hi = createSvgEl("tspan", { class: "oath-word oath-hum-red", "data-word": "6" });
        hi.textContent = highlight;
        if (customBottomSize) {
          hi.style.fontSize = `${(customBottomSize + 1.2).toFixed(1)}px`;
        }
        botTp.appendChild(hi);
      }

      if (botTextEl) {
        botTextEl.style.fontSize = customBottomSize ? `${customBottomSize.toFixed(1)}px` : "";
      }
    });

    wordElsByIndex = Array.from({ length: 8 }, (_, i) =>
      Array.from(overlay.querySelectorAll(`.oath-word[data-word="${i}"]`))
    );
    applyRevealProgress(oathProgress);
    positionOathWreaths();
  };

  const paper = overlay.querySelector("#marauderBlankImg");
  const showInk = () => {
    overlay.classList.remove("loading-paper");
    overlay.querySelectorAll(".map-ink-layer image").forEach((image) => {
      image.setAttribute("href", overlay.dataset.inkSrc);
    });
    positionOathWreaths();
    document.fonts.ready.then(positionOathWreaths);
  };
  if (paper.complete) showInk();
  else {
    overlay.classList.add("loading-paper");
    paper.addEventListener("load", showInk, { once: true });
    paper.addEventListener("error", showInk, { once: true });
  }

  const ctx = wandCanvas.getContext("2d");
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    wandCanvas.width = Math.floor(width * dpr);
    wandCanvas.height = Math.floor(height * dpr);
    positionOathWreaths();
  };
  resize();
  window.addEventListener("resize", resize);

  // Brief 3D flap settle-in onto the flat folded parchment
  requestAnimationFrame(() => overlay.classList.add("unfolded"));

  let pointerX = width * 0.5;
  let pointerY = height * 0.54;
  let smoothX = pointerX;
  let smoothY = pointerY;
  let lastX = pointerX;
  let lastY = pointerY;
  let hasMoved = false;
  let isPressing = false;
  let shimmerPulse = 0;
  let armedForOpenClick = false;
  let readyTimestamp = 0;
  let isDone = false;
  let isClosing = false;
  let rafId = 0;
  let lastTime = performance.now();

  const motes = [];
  const spawnMote = (x, y, vx = 0, vy = 0, bright = false) => {
    if (motes.length > 72) motes.shift();
    const r = Math.random();
    const kind = bright ? (r < 0.7 ? "gold" : "snow") : r < 0.6 ? "gold" : r < 0.82 ? "crimson" : "snow";
    motes.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 10,
      vx: vx * 0.14 + (Math.random() - 0.5) * 32,
      vy: vy * 0.14 - 16 - Math.random() * 28,
      life: 1.0,
      size: bright ? 2.2 + Math.random() * 2.4 : 1.2 + Math.random() * 1.7,
      kind,
    });
  };

  // Word-by-word reveal cadence for the oath scroll + wreath
  const wordRanges = [
    [0.16, 0.34],
    [0.26, 0.48],
    [0.40, 0.60],
    [0.52, 0.70],
    [0.62, 0.78],
    [0.72, 0.86],
    [0.78, 0.94],
    [0.85, 0.99],
  ];

  function applyRevealProgress(p) {
    const clamped = Math.max(0, Math.min(1, p));
    if (clamped <= 0.001) {
      overlay.style.setProperty("--ink-alpha", "0");
      overlay.style.setProperty("--wand-ink", "0");
      overlay.style.setProperty("--reveal-inner", "0%");
      overlay.style.setProperty("--reveal-mid", "0%");
      overlay.style.setProperty("--reveal-outer", "0%");
    } else {
      const inkAlpha = Math.min(1, clamped / 0.06);
      const wandInk = hasMoved || isPressing ? Math.min(0.95, clamped * 4.5) : 0;
      const inner = (Math.pow(clamped, 0.85) * 118).toFixed(1);
      const mid = (Math.pow(clamped, 0.8) * 134).toFixed(1);
      const outer = (Math.pow(clamped, 0.75) * 150).toFixed(1);
      overlay.style.setProperty("--ink-alpha", inkAlpha.toFixed(3));
      overlay.style.setProperty("--wand-ink", wandInk.toFixed(3));
      overlay.style.setProperty("--reveal-inner", `${inner}%`);
      overlay.style.setProperty("--reveal-mid", `${mid}%`);
      overlay.style.setProperty("--reveal-outer", `${outer}%`);
    }

    if (inkDisplace) {
      const dispScale = Math.max(0, (1 - Math.min(1, clamped * 1.04)) * 13);
      inkDisplace.setAttribute("scale", dispScale.toFixed(2));
    }

    wordElsByIndex.forEach((els, idx) => {
      const [s0, s1] = wordRanges[idx] || [0, 1];
      const w = Math.max(0, Math.min(1, (clamped - s0) / Math.max(0.01, s1 - s0)));
      const eased = w * w * (3 - 2 * w);
      for (const el of els) {
        el.style.opacity = eased.toFixed(3);
      }
    });
  }

  const enterReadyToOpen = () => {
    if (isReadyToOpen || isClosing) return;
    isReadyToOpen = true;
    oathProgress = 1.0;
    readyTimestamp = performance.now();
    // Require a fresh click/tap after release if user was holding down
    armedForOpenClick = !isPressing;
    shimmerPulse = 0.9;
    applyRevealProgress(1.0);
    overlay.classList.add("ready-to-open");
  };

  const cleanup = () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener("resize", resize);
    window.removeEventListener("pointerup", onPointerUp);
    overlay.removeEventListener("pointermove", onPointerMove);
    overlay.removeEventListener("pointerdown", onPointerDown);
    overlay.removeEventListener("click", onOverlayClick);
  };

  const triggerOpenMap = async (clickX = width * 0.5, clickY = height * 0.5) => {
    if (isClosing) return;
    isClosing = true;
    isReadyToOpen = true;
    oathProgress = 1.0;
    applyRevealProgress(1.0);
    shimmerPulse = 1.0;

    for (let k = 0; k < 18; k++) {
      spawnMote(clickX, clickY, (Math.random() - 0.5) * 180, (Math.random() - 0.5) * 180, true);
    }

    if (onOpening) await onOpening();

    requestAnimationFrame(() => {
      overlay.classList.add("opening");
      setTimeout(() => {
        isDone = true;
        cleanup();
        overlay.style.display = "none";
        if (onOpened) onOpened();
      }, 1280);
    });
  };

  const onPointerMove = (e) => {
    if (isClosing) return;
    pointerX = e.clientX;
    pointerY = e.clientY;
    if (!hasMoved) {
      hasMoved = true;
      lastX = pointerX;
      lastY = pointerY;
    }
    const dx = pointerX - lastX;
    const dy = pointerY - lastY;
    const dist = Math.hypot(dx, dy);
    lastX = pointerX;
    lastY = pointerY;

    if (!isReadyToOpen) {
      const isTouchLike = e.pointerType === "touch" || width < 720;
      const targetTravel = isTouchLike ? Math.max(240, width * 0.52) : Math.max(520, width * 0.58);
      oathProgress = Math.min(1, oathProgress + dist / targetTravel);
      if (oathProgress >= 1.0) {
        enterReadyToOpen();
      }
    }

    if (dist > 3) {
      spawnMote(pointerX, pointerY, dx * 6, dy * 6, false);
      if (dist > 20) spawnMote(pointerX, pointerY, dx * 4, dy * 4, true);
    }
  };

  const onPointerDown = (e) => {
    if (isClosing) return;
    isPressing = true;
    pointerX = e.clientX;
    pointerY = e.clientY;
    lastX = pointerX;
    lastY = pointerY;
    hasMoved = true;
    if (onInteract) onInteract();
    for (let k = 0; k < 6; k++) spawnMote(pointerX, pointerY, 0, 0, true);
  };

  const onPointerUp = () => {
    isPressing = false;
    if (isReadyToOpen && !armedForOpenClick) {
      armedForOpenClick = true;
    }
  };

  const onOverlayClick = (e) => {
    if (isClosing) return;
    if (!isReadyToOpen || !armedForOpenClick) return;
    if (performance.now() - readyTimestamp < 120) return;
    triggerOpenMap(e.clientX, e.clientY);
  };

  overlay.addEventListener("pointermove", onPointerMove);
  overlay.addEventListener("pointerdown", onPointerDown);
  overlay.addEventListener("click", onOverlayClick);
  window.addEventListener("pointerup", onPointerUp);

  const drawWand = (x, y, dt, timeSec) => {
    overlay.style.setProperty("--wand-x", `${x.toFixed(1)}px`);
    overlay.style.setProperty("--wand-y", `${y.toFixed(1)}px`);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // 1. Warm Lumos golden parchment glow pool beneath wand tip
    const readyGlow = isReadyToOpen && !isClosing ? 0.16 + Math.sin(timeSec * 3.4) * 0.08 : 0;
    const poolRadius = 115 + (shimmerPulse + readyGlow) * 95 + Math.sin(timeSec * 3.1) * 6;
    const lumos = ctx.createRadialGradient(x, y, 2, x, y, poolRadius);
    lumos.addColorStop(0, `rgba(255, 245, 210, ${Math.min(0.92, 0.48 + (shimmerPulse + readyGlow) * 0.35)})`);
    lumos.addColorStop(0.28, `rgba(242, 198, 108, ${Math.min(0.65, 0.24 + (shimmerPulse + readyGlow) * 0.22)})`);
    lumos.addColorStop(0.65, "rgba(180, 122, 54, 0.08)");
    lumos.addColorStop(1, "rgba(180, 122, 54, 0)");
    ctx.fillStyle = lumos;
    ctx.beginPath();
    ctx.arc(x, y, poolRadius, 0, Math.PI * 2);
    ctx.fill();

    // 2. Trailing golden-sepia, festive ruby & snow-crystal wand sparks
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt * 1.15;
      if (m.life <= 0) {
        motes.splice(i, 1);
        continue;
      }
      const r = m.size * (0.4 + 0.6 * m.life);
      if (m.kind === "snow") {
        const sr = r * 1.55;
        ctx.strokeStyle = `rgba(255, 250, 242, ${(m.life * 0.82).toFixed(3)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let a = 0; a < 3; a++) {
          const ang = (a * Math.PI) / 3 + m.life * 1.4;
          ctx.moveTo(m.x - Math.cos(ang) * sr, m.y - Math.sin(ang) * sr);
          ctx.lineTo(m.x + Math.cos(ang) * sr, m.y + Math.sin(ang) * sr);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle =
          m.kind === "crimson"
            ? `rgba(230, 46, 58, ${(m.life * 0.68).toFixed(3)})`
            : `rgba(255, 224, 148, ${(m.life * 0.78).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Carved Elder/Walnut Wand angled toward lower-right, tip resting cleanly at (x, y)
    const angle = 0.68;
    const len = width < 560 ? 132 : 176;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.save();
    ctx.translate(5, 8);
    ctx.strokeStyle = "rgba(28, 12, 6, 0.24)";
    ctx.lineWidth = 8.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.restore();

    const woodGrad = ctx.createLinearGradient(0, -5, 0, 5);
    woodGrad.addColorStop(0, "#5c341d");
    woodGrad.addColorStop(0.45, "#3a1e10");
    woodGrad.addColorStop(1, "#1e0e07");
    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.moveTo(0, -1.5);
    ctx.lineTo(len * 0.68, -3.5);
    ctx.lineTo(len, -5.0);
    ctx.lineTo(len, 5.0);
    ctx.lineTo(len * 0.68, 3.5);
    ctx.lineTo(0, 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(18, 8, 4, 0.72)";
    for (const bx of [len * 0.70, len * 0.80, len * 0.90]) {
      ctx.beginPath();
      ctx.ellipse(bx, 0, 4.2, 5.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(235, 208, 151, 0.28)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    const tipCore = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 13);
    tipCore.addColorStop(0, "rgba(255, 252, 236, 0.98)");
    tipCore.addColorStop(0.35, "rgba(255, 218, 135, 0.72)");
    tipCore.addColorStop(1, "rgba(255, 218, 135, 0)");
    ctx.fillStyle = tipCore;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  };

  // Apply localized copy & start completely blank before wand sweeps
  applyOathCopy();
  applyRevealProgress(0);

  const loop = (now) => {
    if (isDone) return;
    rafId = requestAnimationFrame(loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (!hasMoved) {
      const t = now * 0.001;
      pointerX = width * 0.5 + Math.sin(t * 1.1) * 34;
      pointerY = height * 0.58 + Math.cos(t * 1.7) * 14;
    }

    if (isPressing && !isReadyToOpen && !isClosing) {
      oathProgress = Math.min(1, oathProgress + dt * 0.86);
      if (Math.random() < 0.45) spawnMote(smoothX, smoothY, 0, 0, true);
      if (oathProgress >= 1.0) {
        enterReadyToOpen();
      }
    }

    shimmerPulse = Math.max(0, shimmerPulse - dt * 1.4);
    smoothX += (pointerX - smoothX) * Math.min(1, dt * 18);
    smoothY += (pointerY - smoothY) * Math.min(1, dt * 18);

    applyRevealProgress(oathProgress);
    drawWand(smoothX, smoothY, dt, now * 0.001);
  };

  rafId = requestAnimationFrame(loop);

  return {
    updateCopy: () => {
      if (!isDone) applyOathCopy();
    },
  };
}
