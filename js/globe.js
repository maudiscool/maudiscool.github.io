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
      .pointsData(pins)
      .pointLat("lat").pointLng("lon")
      .pointColor(() => "#e0ad5a")
      .pointAltitude(0.03)
      .pointRadius((p) => 0.9 + Math.sqrt(p.items.length) * 0.22)
      .pointsMerge(false)
      .pointLabel((p) => `<div class="globe-tip"><img src="${esc(p.cover)}" alt=""><div class="tip-text"><strong>${esc(p.title)}</strong><span>${esc(p.gallery)} · ${esc(counts(p))}</span></div></div>`)
      .onPointClick((p) => select(p))
      .ringsData(reduceMotion ? [] : pins)
      .ringLat("lat").ringLng("lon")
      .ringColor(() => (t) => `rgba(224, 173, 90, ${1 - t})`)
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
