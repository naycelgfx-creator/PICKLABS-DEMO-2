// Header, bottom tab bar and slide-in menu for the iPhone layout of PickLabs LIVE.
(() => {
  const menu = document.getElementById("pl-menu"), shade = document.getElementById("pl-shade"), tabs = document.getElementById("pl-tabs");
  const set = (open) => { document.body.classList.toggle("pl-nav", open); menu.setAttribute("aria-expanded", String(open)); };
  const navBtn = (name) => [...document.querySelectorAll(".pv-side nav button")].find((b) => b.textContent.trim() === name);
  const mark = () => { const cur = [...document.querySelectorAll(".pv-side nav button")].find((b) => b.classList.contains("on") || b.getAttribute("aria-current")); const name = cur?.textContent.trim(); tabs.querySelectorAll("[data-go]").forEach((b) => b.classList.toggle("on", b.dataset.go === name)); };
  menu.addEventListener("click", () => set(!document.body.classList.contains("pl-nav")));
  shade.addEventListener("click", () => set(false));
  tabs.addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (!b) return; set(false); navBtn(b.dataset.go)?.click(); window.scrollTo(0, 0); setTimeout(mark, 60); });
  document.addEventListener("click", (e) => { if (e.target.closest(".pv-side nav button")) { set(false); window.scrollTo(0, 0); setTimeout(mark, 60); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
  const t = setInterval(() => { if (document.querySelector(".pv-side nav button")) { clearInterval(t); mark(); } }, 300);
})();
