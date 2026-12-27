/*
 * Store: one small data layer for the whole site.
 *
 * It picks a backend automatically:
 *   1. "claude"   - when the page runs as a Claude preview (artifact database)
 *   2. "supabase" - when js/config.js has a Supabase URL and key (the live site)
 *   3. "local"    - demo mode, data kept in this browser only
 *
 * Every backend offers the same calls:
 *   Store.ready()                  -> Promise<mode>
 *   Store.list(coll)               -> Promise<Array<record>>
 *   Store.save(coll, record)       -> Promise<record>   (adds id / timestamps)
 *   Store.remove(coll, id)         -> Promise<void>
 *   Store.upload(file, {public})   -> Promise<{ref, name, type, size}>  (public: shown on the website)
 *   Store.fileUrl(ref)             -> Promise<string>
 *   Store.isAdmin()                -> Promise<boolean>
 *   Store.login(email, password)   -> Promise<void>   (supabase only)
 *   Store.logout()                 -> Promise<void>
 *
 * Collections used: groups, announcements, subscribers, pilgrims.
 */
(function () {
  const cfg = window.GC_CONFIG || {};
  const PUBLIC_WRITE = ["subscribers", "pilgrims"]; // what visitors may add

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function stamp(rec) {
    const r = Object.assign({}, rec);
    const now = new Date().toISOString();
    if (!r.id) r.id = newId();
    if (!r.createdAt) r.createdAt = now;
    r.updatedAt = now;
    return r;
  }
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(res => setTimeout(() => res(null), ms))]);
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  /* ---------- Claude preview backend ---------- */
  function claudeBackend(db, assets, user) {
    return {
      mode: "claude",
      async list(coll) {
        const snap = await db.collection(coll).get();
        return snap.docs.map(d => Object.assign({}, d.data(), { id: d.id }));
      },
      async save(coll, rec) {
        const r = stamp(rec);
        const body = Object.assign({}, r); delete body.id;
        await db.doc(coll + "/" + r.id).set(JSON.parse(JSON.stringify(body)));
        return r;
      },
      async remove(coll, id) { await db.doc(coll + "/" + id).delete(); },
      async upload(file) {
        if (!assets) throw new Error("Uploads are only available to editors of this preview.");
        const a = await assets.upload(file);
        return { ref: "asset:" + a.id, name: file.name, type: file.type, size: file.size };
      },
      async fileUrl(ref) { return "/_blob/" + String(ref).replace(/^asset:/, ""); },
      async isAdmin() {
        if (!user) return true;
        try { const v = await user.canEdit(); return v !== false; } catch (e) { return true; }
      },
      async login() {}, async logout() {}
    };
  }

  /* ---------- Supabase backend (live site) ---------- */
  function supabaseBackend(sb) {
    const BUCKET = "documents";
    return {
      mode: "supabase",
      async list(coll) {
        const { data, error } = await sb.from("records").select("id,data").eq("coll", coll);
        if (error) throw error;
        return data.map(row => Object.assign({}, row.data, { id: row.id }));
      },
      async save(coll, rec) {
        const r = stamp(rec);
        const row = { id: r.id, coll, data: r };
        const admin = await this.isAdmin();
        // Visitors may only insert (they cannot read rows back).
        const q = admin ? sb.from("records").upsert(row) : sb.from("records").insert(row);
        const { error } = await q;
        if (error) throw error;
        return r;
      },
      async remove(coll, id) {
        const { error } = await sb.from("records").delete().eq("id", id).eq("coll", coll);
        if (error) throw error;
      },
      async upload(file, opts) {
        const folder = opts && opts.public ? "public/" : "private/";
        const path = folder + newId() + "-" + file.name.replace(/[^\w.\-]+/g, "_");
        const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type });
        if (error) throw error;
        return { ref: "sb:" + path, name: file.name, type: file.type, size: file.size };
      },
      async fileUrl(ref) {
        const path = String(ref).replace(/^sb:/, "");
        const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
        if (error) throw error;
        return data.signedUrl;
      },
      async isAdmin() {
        const { data } = await sb.auth.getSession();
        if (!data.session) return false;
        const { data: ok } = await sb.rpc("is_admin");
        return ok === true;
      },
      async login(email, password) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      },
      async logout() { await sb.auth.signOut(); }
    };
  }

  /* ---------- Demo backend (this browser only) ---------- */
  function localBackend() {
    const key = c => "gc_" + c;
    // window.GC_SEED (optional, used by the shareable demo copy) fills a collection until this browser saves its own.
    const seed = c => JSON.parse(JSON.stringify((window.GC_SEED || {})[c] || []));
    const read = c => {
      try { const v = localStorage.getItem(key(c)); return v == null ? seed(c) : JSON.parse(v); }
      catch (e) { return seed(c); }
    };
    const write = (c, rows) => localStorage.setItem(key(c), JSON.stringify(rows));
    return {
      mode: "local",
      async list(coll) { return read(coll); },
      async save(coll, rec) {
        const r = stamp(rec);
        const rows = read(coll).filter(x => x.id !== r.id);
        rows.push(r); write(coll, rows); return r;
      },
      async remove(coll, id) { write(coll, read(coll).filter(x => x.id !== id)); },
      async upload(file) {
        const url = await new Promise((res, rej) => {
          const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(file);
        });
        const id = newId();
        try { localStorage.setItem("gc_file_" + id, url); }
        catch (e) { throw new Error("Demo mode can't store files this large. Connect the free database (see SETUP.md)."); }
        return { ref: "local:" + id, name: file.name, type: file.type, size: file.size };
      },
      async fileUrl(ref) { return localStorage.getItem("gc_file_" + String(ref).replace(/^local:/, "")) || ""; },
      async isAdmin() { return true; },
      async login() {}, async logout() {}
    };
  }

  let backend = null;
  const readyP = (async () => {
    if (window.claude && typeof window.claude.use === "function") {
      const db = await withTimeout(window.claude.use("db"), 10000);
      if (db) {
        const [assets, user] = await Promise.all([
          withTimeout(window.claude.use("assets"), 5000),
          withTimeout(window.claude.use("user"), 5000)
        ]);
        backend = claudeBackend(db, assets, user);
        return backend.mode;
      }
    }
    if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
      try {
        if (!window.supabase) await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js");
        backend = supabaseBackend(window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey));
        return backend.mode;
      } catch (e) { console.error("Supabase failed to load", e); }
    }
    backend = localBackend();
    return backend.mode;
  })();

  const call = name => async (...args) => { await readyP; return backend[name](...args); };
  window.Store = {
    ready: () => readyP,
    get mode() { return backend ? backend.mode : null; },
    PUBLIC_WRITE,
    list: call("list"), save: call("save"), remove: call("remove"),
    upload: call("upload"), fileUrl: call("fileUrl"),
    isAdmin: call("isAdmin"), login: call("login"), logout: call("logout")
  };
})();
