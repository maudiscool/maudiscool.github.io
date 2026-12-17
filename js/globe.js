(() => {
  "use strict";

  const works = window.WORKS || [];
  const panel = document.getElementById("globe-panel");
  const holder = document.getElementById("globe");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Group places that are close together into one pin ---------- */
  const MERGE_KM = 150;
  const km = (a, b) => {
    const r = Math.PI / 180;
    const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  };
  const short = (place) => place.split(",")[0].replace(/ region$/, "");

  const pins = [];
  works.forEach((w) => {
    let pin = pins.find((p) => p.gallery === w.gallery && km(p, w) < MERGE_KM);
    if (!pin) {
      pin = { lat: w.lat, lon: w.lon, gallery: w.gallery, items: [], places: [] };
      pins.push(pin);
    }
    pin.items.push(w);
    if (!pin.places.includes(short(w.place))) pin.places.push(short(w.place));
    pin.lat = pin.items.reduce((s, i) => s + i.lat, 0) / pin.items.length;
    pin.lon = pin.items.reduce((s, i) => s + i.lon, 0) / pin.items.length;
  });
  pins.forEach((p) => {
    p.title = p.places.length > 3 ? `${p.places.slice(0, 3).join(", ")} and more` : p.places.join(", ");
    p.photos = p.items.filter((i) => i.type === "photo").length;
    p.films = p.items.length - p.photos;
    // The picture shown when you hover the pin: a highlight if there is one, otherwise the first photo.
    const hl = window.HIGHLIGHTS || [];
    const pick = p.items.find((w) => hl.includes(w.id)) || p.items.find((w) => w.type === "photo") || p.items[0];
    p.cover = pick.type === "video" ? pick.poster : pick.thumb;
  });
  const counts = (p) => [p.photos && `${p.photos} photo${p.photos > 1 ? "s" : ""}`, p.films && `${p.films} film${p.films > 1 ? "s" : ""}`]
    .filter(Boolean).join(" · ");
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- Map pins with a photo preview on hover ---------- */
  const tip = document.createElement("div");
  tip.className = "globe-tip pin-tip";
  tip.hidden = true;
  document.body.appendChild(tip);

  function showTip(p, el) {
    tip.innerHTML = `<img src="${esc(p.cover)}" alt=""><div class="tip-text"><strong>${esc(p.title)}</strong><span>${esc(p.gallery)} · ${esc(counts(p))}</span></div>`;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = r.left + r.width / 2 - w / 2;
    let y = r.top - h - 12;
    if (y < 70) y = r.bottom + 12;
    x = Math.max(8, Math.min(x, innerWidth - w - 8));
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  }
  const hideTip = () => { tip.hidden = true; };

  function makePin(p) {
    const el = document.createElement("div");
    el.className = "map-pin";
    const size = Math.round(18 + Math.sqrt(p.items.length) * 2.5);
    el.innerHTML = `<button type="button" style="--s:${size}px" aria-label="${esc(p.title)}: ${esc(counts(p))}">
      <svg viewBox="0 0 24 32" aria-hidden="true"><path d="M12 .8C5.8.8.8 5.8.8 12c0 8.4 11.2 19.2 11.2 19.2S23.2 20.4 23.2 12C23.2 5.8 18.2.8 12 .8z"/><circle cx="12" cy="12" r="4.3"/></svg></button>`;
    const b = el.firstElementChild;
    b.addEventListener("mouseenter", () => showTip(p, b));
    b.addEventListener("mouseleave", hideTip);
    b.addEventListener("click", () => { hideTip(); select(p); });
    return el;
  }

  /* ---------- The globe ---------- */
  let globe = null;
  try {
    if (typeof Globe !== "function") throw new Error("globe library missing");
    globe = new Globe(holder, { animateIn: !reduceMotion })
      .globeImageUrl("vendor/earth-blue-marble.jpg")
      .bumpImageUrl("vendor/earth-topology.png")
      .backgroundColor("rgba(0,0,0,0)")
      .atmosphereColor("#9cc3ff")
      .atmosphereAltitude(0.18)
      .htmlElementsData(pins)
      .htmlLat("lat").htmlLng("lon")
      .htmlAltitude(0.005)
      .htmlElement((p) => makePin(p))
      .htmlElementVisibilityModifier((el, visible) => el.classList.toggle("behind", !visible))
      .ringsData(reduceMotion ? [] : pins)
      .ringLat("lat").ringLng("lon")
      .ringColor(() => (t) => `rgba(230, 59, 46, ${1 - t})`)
      .ringMaxRadius(4)
      .ringPropagationSpeed(1.4)
      .ringRepeatPeriod(1800);

    const controls = globe.controls();
    controls.autoRotate = !reduceMotion;
    controls.autoRotateSpeed = 0.35;
    controls.minDistance = 140;
    controls.maxDistance = 600;
    controls.addEventListener("start", () => { controls.autoRotate = false; });

    const fit = () => globe.width(holder.clientWidth).height(holder.clientHeight);
    addEventListener("resize", fit);
    fit();
    globe.pointOfView({ lat: 5, lng: 105, altitude: 2.3 });
    addEventListener("load", () => pins.forEach((p) => { new Image().src = p.cover; }));
    window.siteGlobe = globe; // handy for checking the globe from the browser console
  } catch (err) {
    holder.classList.add("globe-off");
    holder.textContent = "";
  }

  /* ---------- Side panel ---------- */
  function overview() {
    const galleries = [...new Set(pins.map((p) => p.gallery))];
    panel.innerHTML = `<p class="eyebrow">All places</p><h2>${pins.length} spots, ${galleries.length} regions</h2>` +
      galleries.map((g) => `<h3>${esc(g)}</h3><ul class="place-list">` +
        pins.filter((p) => p.gallery === g).map((p) =>
          `<li><button type="button" data-pin="${pins.indexOf(p)}"><span>${esc(p.title)}</span><em>${p.items.length}</em></button></li>`
        ).join("") + `</ul>`).join("");
    panel.scrollTop = 0;
  }

  function select(pin) {
    if (globe) {
      globe.controls().autoRotate = false;
      globe.pointOfView({ lat: pin.lat, lng: pin.lon, altitude: 1.5 }, reduceMotion ? 0 : 1200);
    }
    panel.innerHTML = `<button type="button" class="panel-back">← All places</button>
      <p class="eyebrow">${esc(pin.gallery)}</p>
      <h2>${esc(pin.title)}</h2>
      <p class="panel-count">${esc(counts(pin))}</p>
      <ul class="panel-grid">` +
      pin.items.map((w, i) => `<li><button type="button" data-item="${i}" aria-label="${w.type === "video" ? "Play film" : "View photo"}: ${esc(w.title)}">
        <img src="${esc(w.type === "video" ? w.poster : w.thumb)}" alt="${esc(w.alt)}" loading="lazy">
        ${w.type === "video" ? '<span class="badge">Film</span>' : ""}
        <span class="panel-title">${esc(w.title)}</span></button></li>`).join("") +
      `</ul>`;
    panel.scrollTop = 0;
    panel.dataset.pin = pins.indexOf(pin);
  }

  panel.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.classList.contains("panel-back")) {
      overview();
      if (globe) globe.pointOfView({ altitude: 2.4 }, reduceMotion ? 0 : 1000);
    } else if (b.dataset.pin !== undefined) {
      select(pins[Number(b.dataset.pin)]);
    } else if (b.dataset.item !== undefined && window.openViewer) {
      window.openViewer(Number(b.dataset.item), pins[Number(panel.dataset.pin)].items);
    }
  });

  overview();
})();
