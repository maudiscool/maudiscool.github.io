(() => {
  "use strict";

  const works = window.WORKS || [];
  const $ = (sel) => document.querySelector(sel);
  const grid = $("#grid");
  // The home page shows only the picks from highlights.txt; work.html shows everything with filters.
  const highlightsOnly = grid && grid.dataset.mode === "highlights";
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const bigScreen = () => Math.max(screen.width, screen.height) * (devicePixelRatio || 1) >= 1900;

  const state = { type: "all", cat: "all", shown: [] };

  /* ---------- Header, hero, facts ---------- */
  const header = $(".site-header");
  const hasHero = !!$(".hero");
  const onScroll = () => header.classList.toggle("scrolled", !hasHero || scrollY > 40);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const hero = $(".hero-film");
  if (hero) {
    if (reduceMotion || saveData) {
      hero.removeAttribute("autoplay");
    } else {
      hero.src = bigScreen() && innerWidth > 900 ? hero.dataset.srcLarge : hero.dataset.srcSmall;
      hero.play().catch(() => {});
    }
  }

  const setText = (sel, text) => { const el = $(sel); if (el) el.textContent = text; };
  const setCount = (sel, n) => { const el = $(sel); if (el) el.dataset.count = el.textContent = n; };
  setCount("#fact-photos", works.filter((w) => w.type === "photo").length);
  setCount("#fact-films", works.filter((w) => w.type === "video").length);
  setText("#total-count", works.length);

  // Count the numbers (countries, photographs, films) up from 0 when they come into view
  const counters = document.querySelectorAll(".facts [data-count]");
  if (counters.length && !reduceMotion) {
    counters.forEach((el) => { el.textContent = "0"; });
    const counter = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      counter.disconnect();
      const start = Date.now(), length = 1800;
      const step = () => {
        const t = Math.min(1, (Date.now() - start) / length);
        const eased = 1 - Math.pow(1 - t, 3);
        counters.forEach((el) => { el.textContent = Math.round(Number(el.dataset.count) * eased); });
        if (t < 1) setTimeout(step, 40);
      };
      step();
    }, { threshold: 0.6 });
    counter.observe($(".facts"));
  }

  setText("#year", new Date().getFullYear());

  /* ---------- Filters (portfolio page only) ---------- */
  // Groups come from categories.txt (window.CATEGORIES); without it, everything is one group.
  const categories = window.CATEGORIES || [{ name: "All work", ids: works.map((w) => w.id) }];
  const catFilter = $("#category-filter");
  const typeFilter = $("#type-filter");
  const press = (group, attr, value) =>
    group && group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[attr] === value)));
  const setType = (type) => {
    state.type = type;
    press(typeFilter, "type", type);
    render();
  };
  if (catFilter && typeFilter) {
    const chip = (label, value, count) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.cat = value;
      b.setAttribute("aria-pressed", String(value === state.cat));
      b.innerHTML = `${label}<span class="n">${count}</span>`;
      return b;
    };
    catFilter.append(chip("All", "all", works.length));
    categories.forEach((c) => catFilter.append(chip(c.name, c.name, c.ids.length)));

    catFilter.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      state.cat = b.dataset.cat;
      press(catFilter, "cat", state.cat);
      render();
    });

    typeFilter.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) setType(b.dataset.type);
    });
    // "Films" links open this page with only films showing
    addEventListener("hashchange", () => { if (location.hash === "#films") setType("video"); });
  }

  /* ---------- Grid ---------- */
  const previews = new IntersectionObserver((entries) => {
    entries.forEach(({ target: v, isIntersecting }) => {
      if (isIntersecting) {
        if (!v.src) v.src = v.dataset.src;
        v.play().then(() => v.classList.add("playing")).catch(() => {});
      } else {
        v.pause();
      }
    });
  }, { threshold: 0.35 });

  function tile(w, i) {
    const li = document.createElement("li");
    li.className = "tile";
    li.style.setProperty("--ratio", (w.w / w.h).toFixed(4));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", `${w.type === "video" ? "Play film" : "View photo"}: ${w.title}, ${w.place}, ${w.year}`);
    btn.addEventListener("click", () => openViewer(i));

    const img = document.createElement("img");
    img.src = w.type === "video" ? w.poster : w.thumb;
    img.alt = w.alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.width = w.w;
    img.height = w.h;
    btn.append(img);

    if (w.type === "video") {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = "Film";
      li.append(badge);
      if (!reduceMotion && !saveData) {
        const v = document.createElement("video");
        v.muted = true;
        v.loop = true;
        v.playsInline = true;
        v.preload = "none";
        v.dataset.src = w.preview;
        v.setAttribute("aria-hidden", "true");
        btn.append(v);
        previews.observe(v);
      }
    }

    const info = document.createElement("span");
    info.className = "info";
    info.innerHTML = `<strong></strong><span></span>`;
    info.firstChild.textContent = w.title;
    info.lastChild.textContent = `${w.place} · ${w.year}`;
    btn.append(info);
    li.append(btn);
    return li;
  }

  function render() {
    previews.disconnect();
    if (highlightsOnly) {
      const byId = new Map(works.map((w) => [w.id, w]));
      state.shown = (window.HIGHLIGHTS || []).map((id) => byId.get(id)).filter(Boolean);
      if (!state.shown.length) state.shown = works.slice(0, 12); // never show an empty section
      grid.replaceChildren(...state.shown.map(tile));
      return;
    }
    // Portfolio page: one section per group, tidy equal-sized tiles
    const byId = new Map(works.map((w) => [w.id, w]));
    const groups = categories
      .filter((c) => state.cat === "all" || c.name === state.cat)
      .map((c) => ({ name: c.name, items: c.ids.map((id) => byId.get(id))
        .filter((w) => w && (state.type === "all" || w.type === state.type)) }))
      .filter((g) => g.items.length);
    state.shown = groups.flatMap((g) => g.items);
    let n = 0;
    grid.replaceChildren(...groups.map((g) => {
      const section = document.createElement("section");
      section.className = "group";
      const h = document.createElement("h3");
      h.innerHTML = `<span></span><span class="n"></span>`;
      h.firstChild.textContent = g.name;
      h.lastChild.textContent = g.items.length;
      const list = document.createElement("ul");
      list.className = "grid tidy";
      list.append(...g.items.map((w) => tile(w, n++)));
      section.append(h, list);
      return section;
    }));
  }

  if (grid) {
    if (location.hash === "#films" && typeFilter) state.type = "video", press(typeFilter, "type", "video");
    render();
  }

  /* ---------- Viewer ---------- */
  const viewer = $("#viewer");
  const stage = $("#viewer-stage");
  let current = 0;
  let viewerList = [];

  function show(i, dir) {
    const list = viewerList;
    current = (i + list.length) % list.length;
    const w = list[current];
    let el;
    if (w.type === "video") {
      el = document.createElement("video");
      el.src = bigScreen() && !saveData ? w.src : w.preview;
      el.poster = w.poster;
      el.controls = true;
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.autoplay = true;
    } else {
      el = document.createElement("img");
      el.style.backgroundImage = `url("${w.thumb}")`;
      el.src = w.src;
      el.alt = w.alt;
      el.decoding = "async";
    }
    el.width = w.w;
    el.height = w.h;
    if (dir) el.className = dir > 0 ? "in-next" : "in-prev";
    stage.replaceChildren(el);
    $("#viewer-title").textContent = w.title;
    $("#viewer-meta").textContent = `${w.place} · ${w.year}`;
    $("#viewer-count").textContent = `${String(current + 1).padStart(2, "0")} / ${String(list.length).padStart(2, "0")}`;

    const next = list[(current + 1) % list.length];
    if (next && next.type === "photo") new Image().src = next.src;
  }

  function openViewer(i, list) {
    viewerList = list || state.shown;
    show(i, 0);
    viewer.showModal();
    document.body.style.overflow = "hidden";
  }

  // The globe page opens the viewer with its own list of photos and films
  window.openViewer = openViewer;

  viewer.addEventListener("close", () => {
    stage.replaceChildren();
    document.body.style.overflow = "";
  });
  $("#viewer-close").addEventListener("click", () => viewer.close());
  $("#viewer-prev").addEventListener("click", () => show(current - 1, -1));
  $("#viewer-next").addEventListener("click", () => show(current + 1, 1));
  stage.addEventListener("click", (e) => { if (e.target === stage) viewer.close(); });
  viewer.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") show(current + 1, 1);
    if (e.key === "ArrowLeft") show(current - 1, -1);
  });

  let touchX = null;
  stage.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    touchX = null;
  });
})();

// Contact form: send in the background and show a short note instead of leaving the page.
(function () {
  const form = document.getElementById("contact-form");
  if (!form || !window.fetch) return;
  const status = document.getElementById("form-status");
  const button = form.querySelector(".form-send");
  // Where to come back to after sending without JavaScript: this page, whatever the web address is.
  form._next.value = location.origin + location.pathname + "#contact";
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form._honey.value) return;
    const subject = form.subject.value.trim();
    form._subject.value = subject ? "Website: " + subject : "New message from your website";
    button.disabled = true;
    status.className = "form-status";
    status.textContent = "Sending…";
    try {
      const res = await fetch(form.action.replace("formsubmit.co/", "formsubmit.co/ajax/"), {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || String(data.success) === "false") throw new Error(data.message || "failed");
      form.reset();
      status.className = "form-status ok";
      status.textContent = "Thanks! Your message is on its way. I'll get back to you soon.";
    } catch (err) {
      status.textContent = "That didn't work. Please email me at hello@maudpreseun.com instead.";
    } finally {
      button.disabled = false;
    }
  });
})();
