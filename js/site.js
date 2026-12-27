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

  /* News ticker: shows active announcements from the admin page. */
  async function mountTicker() {
    const en = document.querySelector("#ticker-en .news-content");
    const ur = document.querySelector("#ticker-ur .news-content");
    if (!en) return;
    try {
      const all = await Store.list("announcements");
      const live = all.filter(a => a.active !== false).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      if (!live.length) return; // keep the default text in the HTML
      const enTxt = live.filter(a => a.text).map(a => "📢 " + a.text).join("   •   ");
      const urTxt = live.filter(a => a.textUrdu).map(a => "📢 " + a.textUrdu).join("   •   ");
      if (enTxt) en.textContent = enTxt + "   •   " + enTxt;
      if (ur) {
        if (urTxt) ur.textContent = urTxt + "   •   " + urTxt;
        else document.getElementById("ticker-ur").hidden = true;
      }
    } catch (e) { console.warn("ticker", e); }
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

  window.GC = { esc, fmtDate, fmtMoney, today, mountGroups, TYPE_LABEL };

  document.addEventListener("DOMContentLoaded", () => {
    mountChrome();
    mountTicker();
    document.querySelectorAll("[data-groups]").forEach(el => {
      const types = el.dataset.groups === "all" ? null : el.dataset.groups.split(",");
      mountGroups(el, { types, limit: Number(el.dataset.limit) || 0, upcomingOnly: el.dataset.upcoming === "1" });
    });
  });
})();
