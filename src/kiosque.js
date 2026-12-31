const rail = document.querySelector("[data-kiosque]");
if (rail) {
  const prev = document.querySelector("[data-kiosque-prev]");
  const next = document.querySelector("[data-kiosque-next]");
  const step = () => Math.max(220, rail.clientWidth * 0.7);
  prev?.addEventListener("click", () => rail.scrollBy({ left: -step(), behavior: "smooth" }));
  next?.addEventListener("click", () => rail.scrollBy({ left: step(), behavior: "smooth" }));
}
