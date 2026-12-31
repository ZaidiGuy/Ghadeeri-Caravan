/* Shared header, footer, ticker and group cards for the public pages. */
(function () {
  const cfg = window.GC_CONFIG || {};

  const esc = v => String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  function fmtDate(s) {
    if (!s) return "";
    const [y, m, d] = String(s).split("-").map(Number);
    if (!y || !m || !d) return esc(s);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function fmtMoney(n) {
    if (n === "" || n == null || isNaN(Number(n))) return "";
    return Number(n).toLocaleString("en-PK") + " PKR";
  }
  function today() {
    const t = new Date();
    return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  }

  const NAV = [
    ["index.html", "Home"],
    ["Ziarat.html", "Ziarat"],
    ["Ummrah.html", "Hajj/Umrah"],
    ["register.html", "Register"],
    ["signup.html", "Newsletter"],
    ["contact.html", "Contact"]
  ];

  function header() {
    const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    const links = NAV.map(([href, label]) =>
      `<li><a href="${href}"${href.toLowerCase() === here ? ' class="active"' : ""}>${label}</a></li>`).join("");
    return `<header class="header">
      <a class="brand" href="index.html"><img src="./asset/image.png" alt="Ghadeeri Caravan logo"><span>Ghadeeri Caravan</span></a>
      <nav>
        <button class="hamburger-menu" aria-label="Open menu" aria-expanded="false"><span></span><span></span><span></span></button>
        <ul class="main-nav">${links}</ul>
      </nav>
    </header>`;
  }

  function footer() {
    return `<footer class="site-footer">
      <div class="foot-grid">
        <div>
          <img src="./asset/image.png" alt="" class="foot-logo">
          <p>Organising Ziarat, Umrah and Hajj journeys since 1990.</p>
        </div>
        <div>
          <h4>Contact</h4>
          <p><a href="https://wa.me/${esc(cfg.whatsapp)}">WhatsApp ${esc(cfg.phone)}</a></p>
          <p><a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a></p>
        </div>
        <div>
          <h4>Follow</h4>
          <p><a href="https://www.facebook.com/GhadeeriKarwaan">Facebook</a></p>
          <p><a href="https://www.instagram.com/ghadeerikarwan">Instagram</a></p>
          <p><a href="https://www.ziyarahcheck.com/operator/ghadeeri-karwaan">Reviews on ZiyarahCheck</a></p>
        </div>
      </div>
      <p class="copy">© ${new Date().getFullYear()} Ghadeeri Caravan. All rights reserved. · <a href="admin.html">Admin</a></p>
    </footer>`;
  }

  function mountChrome() {
    const h = document.getElementById("site-header");
    if (h) h.outerHTML = header();
    const f = document.getElementById("site-footer");
    if (f) f.outerHTML = footer();
    const btn = document.querySelector(".hamburger-menu");
    const nav = document.querySelector(".main-nav");
    if (btn && nav) btn.addEventListener("click", () => {
      const open = nav.classList.toggle("active");
      btn.setAttribute("aria-expanded", open);
    });
  }

  /* News bar: shows active announcements from the admin page, scrolling in a seamless loop. */
  async function mountTicker() {
    const bar = document.getElementById("ticker");
    if (!bar) return;
    const track = bar.querySelector(".ticker-track");
    try {
      const [all, groups] = await Promise.all([Store.list("announcements"), Store.list("groups").catch(() => [])]);
      // Featured groups take over the bar; otherwise show the active announcements.
      const featured = groups.filter(g => g.featured && g.published !== false)
        .sort((a, b) => (a.departure || "9").localeCompare(b.departure || "9"));
      const live = all.filter(a => a.active !== false).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      if (featured.length) {
        track.innerHTML = "";
        featured.forEach(g => {
          const a = document.createElement("a");
          a.className = "ticker-item";
          a.href = (g.status || "open") === "open" ? "register.html#" + g.id : (g.type === "ziarat" ? "Ziarat.html" : "Ummrah.html");
          const b = document.createElement("bdi");
          b.textContent = groupLine(g, fmtDate);
          a.appendChild(b);
          track.appendChild(a);
        });
      } else if (live.length) {
        track.innerHTML = "";
        live.forEach(a => {
          [[a.text, false], [a.textUrdu, true]].forEach(([t, ur]) => {
            if (!t) return;
            const s = document.createElement("span");
            s.className = "ticker-item" + (ur ? " ur" : "");
            const inner = document.createElement("bdi");
            if (ur) { inner.lang = "ur"; inner.dir = "rtl"; }
            inner.textContent = t;
            s.appendChild(inner);
            track.appendChild(s);
          });
        });
      }
    } catch (e) { console.warn("ticker", e); }
    startTicker(bar, track);
  }
  function groupLine(g, fmtD) {
    const parts = ["New group: " + g.title];
    if (g.departure) parts.push("departs " + fmtD(g.departure));
    if (g.days) parts.push(g.days + " days");
    if (g.price) parts.push(Number(g.price).toLocaleString("en-PK") + " PKR per person");
    if (g.passportDeadline) parts.push("passports due " + fmtD(g.passportDeadline));
    parts.push((g.status || "open") === "open" ? "register now" : (g.status === "full" ? "group full" : "registration closed"));
    return parts.join(" · ");
  }
  function startTicker(bar, track) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const items = [...track.children];
    if (!items.length) return;
    // Repeat the items until one set is wider than the bar, then copy that set once so the loop has no gap.
    const view = bar.querySelector(".ticker-viewport");
    let guard = 0;
    while (track.scrollWidth < view.clientWidth && guard++ < 10) items.forEach(i => track.appendChild(i.cloneNode(true)));
    const setWidth = track.scrollWidth;
    [...track.children].forEach(i => { const c = i.cloneNode(true); c.setAttribute("aria-hidden", "true"); track.appendChild(c); });
    track.style.setProperty("--ticker-time", Math.max(20, setWidth / 70) + "s"); // about 70px a second
    track.classList.add("run");
  }

  const DEFAULT_IMG = { ziarat: "./asset/ziarat.jpg", umrah: "./asset/kaaba.jpg", hajj: "./asset/kaaba.jpg" };
  const TYPE_LABEL = { ziarat: "Ziarat", umrah: "Umrah", hajj: "Hajj" };
  const STATUS_LABEL = { open: "Registration open", full: "Group full", closed: "Registration closed" };

  async function groupCard(g) {
    let img = DEFAULT_IMG[g.type] || DEFAULT_IMG.ziarat;
    if (g.image && g.image.ref) { try { img = await Store.fileUrl(g.image.ref); } catch (e) {} }
    const services = (g.services || "").split("\n").map(s => s.trim()).filter(Boolean);
    const status = g.status || "open";
    return `<article class="group-card">
      <div class="group-img"><img src="${esc(img)}" alt="" loading="lazy"><span class="badge ${esc(status)}">${esc(STATUS_LABEL[status] || status)}</span></div>
      <div class="group-body">
        <p class="group-type">${esc(TYPE_LABEL[g.type] || "")}${g.event ? " · " + esc(g.event) : ""}</p>
        <h3>${esc(g.title)}</h3>
        <dl>
          ${g.departure ? `<dt>Departure</dt><dd>${fmtDate(g.departure)}</dd>` : ""}
          ${g.returnDate ? `<dt>Return</dt><dd>${fmtDate(g.returnDate)}</dd>` : ""}
          ${g.passportDeadline ? `<dt>Passports due</dt><dd>${fmtDate(g.passportDeadline)}</dd>` : ""}
          ${g.days ? `<dt>Duration</dt><dd>${esc(g.days)} days</dd>` : ""}
        </dl>
        ${g.price ? `<p class="price">${esc(fmtMoney(g.price))}<small> per person</small></p>` : ""}
        ${services.length ? `<ul class="services">${services.map(s => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}
        ${g.notes ? `<p class="notes">${esc(g.notes)}</p>` : ""}
        ${status === "open" ? `<a class="btn" href="register.html#${esc(g.id)}">Register for this group</a>` :
          `<a class="btn ghost" href="https://wa.me/${esc(cfg.whatsapp)}">Ask on WhatsApp</a>`}
      </div>
    </article>`;
  }

  /* Render published groups into a container. opts: {types:[...], limit, upcomingOnly} */
  async function mountGroups(el, opts) {
    if (!el) return;
    opts = opts || {};
    el.innerHTML = `<p class="muted">Loading groups…</p>`;
    try {
      let groups = (await Store.list("groups")).filter(g => g.published !== false);
      if (opts.types) groups = groups.filter(g => opts.types.includes(g.type));
      if (opts.upcomingOnly) groups = groups.filter(g => !g.departure || g.departure >= today());
      groups.sort((a, b) => (a.departure || "9999").localeCompare(b.departure || "9999"));
      if (opts.limit) groups = groups.slice(0, opts.limit);
      if (!groups.length) {
        el.innerHTML = `<div class="empty"><p>No groups are announced right now.</p>
          <p>Join our <a href="signup.html">newsletter</a> or message us on <a href="https://wa.me/${esc(cfg.whatsapp)}">WhatsApp</a> to hear first when the next group opens.</p></div>`;
        return;
      }
      el.innerHTML = (await Promise.all(groups.map(groupCard))).join("");
    } catch (e) {
      console.error(e);
      el.innerHTML = `<p class="muted">Groups could not be loaded. Please try again later.</p>`;
    }
  }


  /* Newsletter pop-up: once a day until the visitor subscribes. */
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  function markSubscribed() { LS.set("gc_subscribed", "1"); }

  /* Pop-ups: a featured new group comes first; the newsletter box only shows on visits without it. */
  async function mountPopup() {
    const page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
    if (page === "signup.html" || page === "admin.html") return;
    if (page !== "register.html") {
      try {
        const groups = await Store.list("groups");
        const fresh = groups.filter(g => g.featured && g.published !== false &&
            LS.get("gc_grp_" + g.id) !== "never" && LS.get("gc_grp_" + g.id) !== today())
          .sort((a, b) => (a.departure || "9").localeCompare(b.departure || "9"));
        if (fresh.length) { setTimeout(() => showGroupPopup(fresh), 2500); return; }
      } catch (e) { console.warn("group pop-up", e); }
    }
    if (LS.get("gc_subscribed") === "1") return;
    if (LS.get("gc_popup_day") === today()) return;
    setTimeout(showPopup, 5000);
  }

  async function showGroupPopup(list) {
    if (document.querySelector(".nl-pop")) return;
    const g = list[0];
    list.forEach(x => LS.set("gc_grp_" + x.id, today()));
    const dlg = document.createElement("dialog");
    dlg.className = "nl-pop grp-pop";
    dlg.setAttribute("aria-labelledby", "grpTitle");
    const open = (g.status || "open") === "open";
    const page = g.type === "ziarat" ? "Ziarat.html" : "Ummrah.html";
    dlg.innerHTML = `
      <button class="nl-x" type="button" aria-label="Close">&times;</button>
      <div class="grp-img"><img alt=""><span class="grp-flag">New group announced</span></div>
      <div class="grp-body">
        <p class="group-type">${esc(TYPE_LABEL[g.type] || "")}${g.event ? " · " + esc(g.event) : ""}</p>
        <h2 id="grpTitle">${esc(g.title)}</h2>
        <dl>
          ${g.departure ? `<dt>Departure</dt><dd>${fmtDate(g.departure)}</dd>` : ""}
          ${g.days ? `<dt>Duration</dt><dd>${esc(g.days)} days</dd>` : ""}
          ${g.passportDeadline ? `<dt>Passports due</dt><dd>${fmtDate(g.passportDeadline)}</dd>` : ""}
        </dl>
        ${g.price ? `<p class="price">${esc(fmtMoney(g.price))}<small> per person</small></p>` : ""}
        <div class="grp-actions">
          ${open ? `<a class="btn" data-never href="register.html#${esc(g.id)}">Register now</a>` : ""}
          <a class="btn ghost" href="${page}">See full details</a>
        </div>
        ${list.length > 1 ? `<p class="sub">And ${list.length - 1} more new group${list.length > 2 ? "s" : ""}: <a href="index.html#upcoming">see all</a></p>` : ""}
        <label class="check grp-never"><input type="checkbox"> Don't show me this again</label>
      </div>`;
    const img = dlg.querySelector(".grp-img img");
    img.src = DEFAULT_IMG[g.type] || DEFAULT_IMG.ziarat;
    if (g.image && g.image.ref) Store.fileUrl(g.image.ref).then(u => { if (u) img.src = u; }).catch(() => {});
    document.body.appendChild(dlg);
    const never = () => list.forEach(x => LS.set("gc_grp_" + x.id, "never"));
    const close = () => { if (dlg.querySelector(".grp-never input").checked) never(); dlg.close(); dlg.remove(); };
    dlg.querySelector(".nl-x").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    dlg.addEventListener("cancel", () => { if (dlg.querySelector(".grp-never input").checked) never(); setTimeout(() => dlg.remove(), 0); });
    const reg = dlg.querySelector("[data-never]");
    if (reg) reg.addEventListener("click", never);
    dlg.showModal();
  }

  function showPopup() {
    if (LS.get("gc_subscribed") === "1" || document.querySelector(".nl-pop")) return;
    LS.set("gc_popup_day", today());
    const dlg = document.createElement("dialog");
    dlg.className = "nl-pop";
    dlg.setAttribute("aria-labelledby", "nlTitle");
    dlg.innerHTML = `
      <button class="nl-x" type="button" aria-label="Close">&times;</button>
      <img src="./asset/image.png" alt="" class="nl-logo">
      <h2 id="nlTitle">Hear about new groups first</h2>
      <p>Get a message when the next Ziarat, Umrah or Hajj group opens. Group announcements only, no spam.</p>
      <form novalidate>
        <input id="nl-name" placeholder="Your name" autocomplete="name" autofocus>
        <input id="nl-email" type="email" placeholder="Email" autocomplete="email">
        <input id="nl-phone" type="tel" placeholder="WhatsApp number" autocomplete="tel">
        <button class="btn" type="submit">Subscribe</button>
        <p class="nl-msg" hidden></p>
      </form>
      <button class="nl-later" type="button">Maybe later</button>`;
    document.body.appendChild(dlg);
    const close = () => { dlg.close(); dlg.remove(); };
    dlg.querySelector(".nl-x").addEventListener("click", close);
    dlg.querySelector(".nl-later").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    dlg.addEventListener("cancel", () => setTimeout(() => dlg.remove(), 0));
    const msg = dlg.querySelector(".nl-msg");
    const say = (t, ok) => { msg.textContent = t; msg.className = "nl-msg " + (ok ? "ok" : "err"); msg.hidden = false; };
    dlg.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault();
      const v = id => dlg.querySelector("#" + id).value.trim();
      const name = v("nl-name"), email = v("nl-email"), phone = v("nl-phone");
      if (!name) return say("Please enter your name.");
      if (!email && !phone) return say("Please enter an email or a WhatsApp number.");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say("That email address doesn't look right.");
      const btn = dlg.querySelector("button[type=submit]");
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        await Store.save("subscribers", { name, email, phone, city: "", interests: [], source: "popup" });
        markSubscribed();
        dlg.querySelector("form").innerHTML = `<p class="nl-msg ok">JazakAllah! You're subscribed. We'll be in touch when the next group opens.</p>`;
        dlg.querySelector(".nl-later").textContent = "Close";
      } catch (err) {
        console.error(err);
        say("Sorry, we couldn't save that. Please try again later.");
        btn.disabled = false; btn.textContent = "Subscribe";
      }
    });
    dlg.showModal();
  }

  window.GC = { esc, fmtDate, fmtMoney, today, mountGroups, TYPE_LABEL, markSubscribed };

  document.addEventListener("DOMContentLoaded", () => {
    mountChrome();
    mountTicker();
    mountPopup();
    document.querySelectorAll("[data-groups]").forEach(el => {
      const types = el.dataset.groups === "all" ? null : el.dataset.groups.split(",");
      mountGroups(el, { types, limit: Number(el.dataset.limit) || 0, upcomingOnly: el.dataset.upcoming === "1" });
    });
  });
})();
