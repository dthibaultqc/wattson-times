const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const tabs = document.querySelectorAll(".region-tab");
const cols = document.querySelectorAll(".region-col");
tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.region;
    tabs.forEach((t) => {
      const on = t === tab;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    cols.forEach((col) => {
      const match = target === "all" || col.dataset.regionCol === target;
      col.classList.toggle("mobile-hidden", !match);
    });
  });
});

const rail = document.querySelector("[data-kiosque]");
if (rail) {
  const prev = document.querySelector("[data-kiosque-prev]");
  const next = document.querySelector("[data-kiosque-next]");
  const cardStep = () => {
    const card = rail.querySelector(".mini");
    const gap = 16;
    return card ? card.getBoundingClientRect().width + gap : 236;
  };
  const sync = () => {
    const max = rail.scrollWidth - rail.clientWidth - 2;
    if (prev) prev.disabled = rail.scrollLeft <= 2;
    if (next) next.disabled = rail.scrollLeft >= max;
  };
  prev?.addEventListener("click", () => rail.scrollBy({ left: -cardStep(), behavior: reduced ? "auto" : "smooth" }));
  next?.addEventListener("click", () => rail.scrollBy({ left: cardStep(), behavior: reduced ? "auto" : "smooth" }));
  rail.addEventListener("scroll", sync, { passive: true });
  sync();

  let dragging = false;
  let startX = 0;
  let startScroll = 0;
  rail.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    dragging = true;
    startX = e.clientX;
    startScroll = rail.scrollLeft;
    rail.setPointerCapture(e.pointerId);
  });
  rail.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    rail.scrollLeft = startScroll - (e.clientX - startX);
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    const step = cardStep();
    rail.scrollTo({ left: Math.round(rail.scrollLeft / step) * step, behavior: reduced ? "auto" : "smooth" });
  };
  rail.addEventListener("pointerup", endDrag);
  rail.addEventListener("pointercancel", endDrag);
}
