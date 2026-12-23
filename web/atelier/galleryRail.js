/**
 * Horizontal Gallery Rail Controller (Studio Atelier Only)
 * Manages edge-fade feathering classes, subtle prev/next navigation arrows,
 * vertical-wheel-to-horizontal scrolling, resize sync, and active-card centering.
 */

export function initGalleryRails(overlay) {
  const controllers = [];

  if (overlay) {
    overlay.querySelectorAll("[data-gallery-shell]").forEach((shell) => {
      const rail = shell.querySelector("[data-gallery-rail]");
      const prevBtn = shell.querySelector("[data-rail-prev]");
      const nextBtn = shell.querySelector("[data-rail-next]");
      if (!rail) return;

      const sync = () => {
        const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
        const canLeft = rail.scrollLeft > 4;
        const canRight = maxScroll - rail.scrollLeft > 4;
        shell.classList.toggle("can-scroll-left", canLeft);
        shell.classList.toggle("can-scroll-right", canRight);
        rail.classList.toggle("has-overflow", maxScroll > 4);
        if (prevBtn) prevBtn.disabled = !canLeft;
        if (nextBtn) nextBtn.disabled = !canRight;
      };

      const stepScroll = (dir) => {
        const delta = Math.max(180, Math.round(rail.clientWidth * 0.56)) * dir;
        rail.scrollBy({ left: delta, behavior: "smooth" });
      };

      if (prevBtn) prevBtn.addEventListener("click", () => stepScroll(-1));
      if (nextBtn) nextBtn.addEventListener("click", () => stepScroll(1));
      rail.addEventListener("scroll", sync, { passive: true });
      rail.addEventListener(
        "wheel",
        (e) => {
          if (rail.scrollWidth <= rail.clientWidth + 2) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            rail.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );
      window.addEventListener("resize", sync, { passive: true });

      controllers.push({ shell, rail, sync });
    });
  }

  const refreshAll = () => {
    for (const ctrl of controllers) {
      ctrl.sync();
    }
  };

  const centerCard = (btn) => {
    const rail = btn && btn.closest("[data-gallery-rail]");
    if (!rail || rail.scrollWidth <= rail.clientWidth + 4) return;
    btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };

  return { refreshAll, centerCard };
}
