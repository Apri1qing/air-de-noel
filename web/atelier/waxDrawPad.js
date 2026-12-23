/**
 * Circular Brass Stamp Freehand Drawing Pad (Studio Atelier Only)
 * Handles pointer stroke capture, circular clipping, brush width selection,
 * undo/clear actions, and throttled live 3D wax relief re-rendering.
 */

export function initWaxDrawPad({
  canvas,
  brushSizesEl,
  undoBtn,
  clearBtn,
  getStrokes,
  setStrokes,
  onStrokeStart,
  onLiveChange,
  onCommitChange,
}) {
  let brushWidth = 0.062;
  let isDrawing = false;
  let activeStroke = null;
  let liveWaxRaf = null;

  const scheduleLiveChange = () => {
    if (liveWaxRaf || !onLiveChange) return;
    liveWaxRaf = requestAnimationFrame(() => {
      liveWaxRaf = null;
      onLiveChange();
    });
  };

  const redraw = () => {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const S = canvas.width;
    const cx = S * 0.5;
    const cy = S * 0.5;
    const R = S * 0.43;

    ctx.clearRect(0, 0, S, S);

    // Subtle engraved brass concentric guide ring
    ctx.save();
    ctx.strokeStyle = "rgba(235, 208, 151, 0.24)";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Draw user strokes
    const strokes = getStrokes ? getStrokes() : [];
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "#f7dfab";
    ctx.fillStyle = "#f7dfab";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const st of strokes) {
      if (!st.pts || st.pts.length === 0) continue;
      const lw = Math.max(2.4, (st.w || 0.062) * R * 1.45);
      ctx.lineWidth = lw;
      if (st.pts.length === 1) {
        const [x, y] = st.pts[0];
        ctx.beginPath();
        ctx.arc(cx + x * R, cy + y * R, lw * 0.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(cx + st.pts[0][0] * R, cy + st.pts[0][1] * R);
      for (let i = 1; i < st.pts.length - 1; i++) {
        const x0 = cx + st.pts[i][0] * R;
        const y0 = cy + st.pts[i][1] * R;
        const x1 = cx + st.pts[i + 1][0] * R;
        const y1 = cy + st.pts[i + 1][1] * R;
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
      }
      const last = st.pts[st.pts.length - 1];
      ctx.lineTo(cx + last[0] * R, cy + last[1] * R);
      ctx.stroke();
    }
    ctx.restore();
  };

  if (canvas) {
    const getNormPt = (e) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) / 0.43;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) / 0.43;
      const len = Math.hypot(nx, ny);
      if (len > 0.96) {
        return [(nx / len) * 0.96, (ny / len) * 0.96];
      }
      return [nx, ny];
    };

    canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      isDrawing = true;
      const pt = getNormPt(e);
      activeStroke = { w: brushWidth, pts: [pt] };
      const strokes = getStrokes ? getStrokes() : [];
      strokes.push(activeStroke);
      if (strokes.length > 55) {
        strokes.shift();
      }
      if (onStrokeStart) onStrokeStart();
      redraw();
      scheduleLiveChange();
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!isDrawing || !activeStroke) return;
      const pt = getNormPt(e);
      const prev = activeStroke.pts[activeStroke.pts.length - 1];
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.028) {
        activeStroke.pts.push(pt);
        redraw();
        scheduleLiveChange();
      }
    });

    const finishStroke = () => {
      if (!isDrawing) return;
      isDrawing = false;
      activeStroke = null;
      if (onCommitChange) onCommitChange();
    };
    canvas.addEventListener("pointerup", finishStroke);
    canvas.addEventListener("pointercancel", finishStroke);
  }

  if (brushSizesEl) {
    brushSizesEl.querySelectorAll("[data-brush-w]").forEach((btn) => {
      btn.addEventListener("click", () => {
        brushWidth = Number(btn.dataset.brushW) || 0.062;
        brushSizesEl.querySelectorAll("[data-brush-w]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });
  }

  if (undoBtn) {
    undoBtn.addEventListener("click", () => {
      const strokes = getStrokes ? getStrokes() : [];
      if (strokes.length > 0) {
        strokes.pop();
        redraw();
        if (onCommitChange) onCommitChange();
      }
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (setStrokes) {
        setStrokes([]);
      } else if (getStrokes) {
        getStrokes().length = 0;
      }
      redraw();
      if (onCommitChange) onCommitChange();
    });
  }

  return { redraw };
}
