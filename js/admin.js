/* Ghadeeri Caravan admin panel */
{
    const $ = id => document.getElementById(id);
    const esc = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const money = n => (Number(n) || 0).toLocaleString("en-PK");
    const today = () => { const t = new Date(); return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"); };
    const fmtDate = s => {
        if (!s) return "";
        const p = String(s).slice(0, 10).split("-").map(Number);
        if (p.length < 3 || !p[0]) return esc(s);
        return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    };
    const fmtStamp = s => s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

    const PAY = { paid: "Paid in full", advance: "Advance paid", partial: "Partial, rest after return", unpaid: "Not paid yet" };
    const STATUS = { confirmed: "Confirmed", requested: "Requested", cancelled: "Cancelled" };
    const TYPE = { ziarat: "Ziarat", umrah: "Umrah", hajj: "Hajj" };

    const data = { groups: [], pilgrims: [], announcements: [], subscribers: [] };

    function toast(t) {
        document.querySelectorAll(".toast").forEach(x => x.remove());
        const d = document.createElement("div");
        d.className = "toast"; d.textContent = t;
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 3200);
    }
    function confirmBox(title, text) {
        return new Promise(res => {
            const dlg = $("confirmDlg");
            $("confirmTitle").textContent = title; $("confirmText").textContent = text;
            dlg.returnValue = "";
            dlg.addEventListener("close", () => res(dlg.returnValue === "yes"), { once: true });
            dlg.showModal();
        });
    }
    const failed = (e, what) => { console.error(e); toast("Couldn't " + what + ": " + (e && e.message || "please try again")); };

    /* ---------- Loading ---------- */
    async function loadAll() {
        const [g, p, a, s] = await Promise.all(["groups", "pilgrims", "announcements", "subscribers"].map(c => Store.list(c).catch(e => { console.error(c, e); return []; })));
        data.groups = g.sort((x, y) => (y.departure || "").localeCompare(x.departure || ""));
        data.pilgrims = p; data.announcements = a; data.subscribers = s;
        renderAll();
    }
    function renderAll() {
        $("c-groups").textContent = data.groups.length;
        $("c-pilgrims").textContent = data.pilgrims.filter(p => p.status !== "cancelled").length;
        $("c-ann").textContent = data.announcements.filter(a => a.active !== false).length;
        $("c-subs").textContent = data.subscribers.length;
        fillGroupSelects();
        renderDashboard(); renderGroups(); renderPilgrims(); renderAnnouncements(); renderSubscribers();
    }

    /* ---------- Tabs ---------- */
    function showTab(name) {
        document.querySelectorAll(".tab").forEach(t => t.classList.toggle("on", t.dataset.tab === name));
        document.querySelectorAll("[data-view]").forEach(v => v.hidden = v.dataset.view !== name);
        window.scrollTo(0, 0);
    }
    document.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => showTab(t.dataset.tab)));

    /* ---------- Helpers ---------- */
    const groupById = id => data.groups.find(g => g.id === id);
    const pilgrimsOf = gid => data.pilgrims.filter(p => p.groupId === gid && p.status !== "cancelled");
    const upcoming = () => data.groups.filter(g => !g.departure || g.departure >= today()).sort((a, b) => (a.departure || "9").localeCompare(b.departure || "9"));
    function moneySummary(list) {
        const total = list.reduce((s, p) => s + (Number(p.totalAmount) || 0), 0);
        const paid = list.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
        return { total, paid, due: Math.max(0, total - paid) };
    }

    async function hydrateImages(root) {
        for (const img of root.querySelectorAll("img[data-ref]")) {
            try { img.src = await Store.fileUrl(img.dataset.ref); } catch (e) {}
        }
        for (const a of root.querySelectorAll("a[data-ref]")) {
            try { a.href = await Store.fileUrl(a.dataset.ref); } catch (e) {}
        }
    }

    /* ---------- Dashboard ---------- */
    function groupCardHtml(g, withActions) {
        const list = pilgrimsOf(g.id);
        const seats = Number(g.seats) || 0;
        const pct = seats ? Math.min(100, Math.round(list.length / seats * 100)) : 0;
        const m = moneySummary(list);
        return `<div class="gcard">
            <span class="sub">${esc(TYPE[g.type] || "")}${g.event ? " · " + esc(g.event) : ""}${g.published === false ? " · hidden from website" : ""}</span>
            ${g.featured ? `<span class="pill feat">In the Latest bar</span>` : ""}
            <h3>${esc(g.title)}</h3>
            <span>${g.departure ? "Departs " + fmtDate(g.departure) : "Date not set"}${g.price ? " · " + money(g.price) + " PKR" : ""}</span>
            <span class="sub">${list.length}${seats ? " of " + seats : ""} pilgrims · ${esc({ open: "Registration open", full: "Full", closed: "Closed" }[g.status || "open"])}</span>
            ${seats ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ""}
            <span class="sub">Collected ${money(m.paid)} PKR · outstanding ${money(m.due)} PKR</span>
            <div class="form-actions" style="margin-top:8px">
                <button class="btn small navy" data-open-group="${esc(g.id)}">Pilgrim list</button>
                <button class="btn small ${g.featured ? "ghost" : ""}" data-feature-group="${esc(g.id)}">${g.featured ? "Remove from Latest bar" : "Feature in Latest bar"}</button>
                <button class="btn small ghost" data-notify-group="${esc(g.id)}">Tell subscribers</button>
                ${withActions ? `<button class="btn small ghost" data-edit-group="${esc(g.id)}">Edit</button>
                <button class="btn small danger" data-del-group="${esc(g.id)}">Delete</button>` : ""}
            </div>
        </div>`;
    }
    function renderDashboard() {
        const up = upcoming();
        const active = data.pilgrims.filter(p => up.some(g => g.id === p.groupId) && p.status !== "cancelled");
        const reqs = data.pilgrims.filter(p => p.status === "requested");
        const m = moneySummary(active);
        $("dashStats").innerHTML = [
            ["Upcoming groups", up.length, ""],
            ["Pilgrims in upcoming groups", active.length, "orange"],
            ["New website registrations", reqs.length, reqs.length ? "red" : ""],
            ["Collected (upcoming)", money(m.paid) + " PKR", "green"],
            ["Outstanding (upcoming)", money(m.due) + " PKR", "red"],
            ["Newsletter subscribers", data.subscribers.length, ""]
        ].map(([l, v, c]) => `<div class="stat ${c}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("");
        $("dashGroups").innerHTML = up.length ? up.map(g => groupCardHtml(g, false)).join("") : `<p class="muted">No upcoming groups. Use "Announce a group" to add one.</p>`;
        $("dashRequests").innerHTML = reqs.length ? reqs.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).map(p => `<tr>
            <td data-l="Name"><b>${esc(p.fullName)}</b></td>
            <td data-l="Group">${esc((groupById(p.groupId) || {}).title || p.groupTitle || "")}</td>
            <td data-l="Phone">${esc(p.phone)}</td>
            <td data-l="Type">${p.travelType === "family" ? "Family" : "Individual"}</td>
            <td data-l="Received">${fmtStamp(p.createdAt)}</td>
            <td class="row-actions"><button class="btn small" data-edit-pil="${esc(p.id)}">Review</button></td></tr>`).join("")
            : `<tr class="empty-row"><td colspan="6">No new registrations.</td></tr>`;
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

    /* ---------- Groups ---------- */
    function renderGroups() {
        $("groupList").innerHTML = data.groups.length ? data.groups.map(g => groupCardHtml(g, true)).join("") : `<p class="muted">No groups yet.</p>`;
    }
    let editingGroup = null, groupImage = null;
    const GF = ["title", "type", "event", "departure", "returnDate", "passportDeadline", "days", "price", "seats", "status", "services", "notes"];
    function openGroup(g) {
        editingGroup = g || null;
        groupImage = g && g.image || null;
        $("groupDlgTitle").textContent = g ? "Edit group" : "Announce a group";
        $("groupForm").reset();
        if (g) GF.forEach(k => { if (g[k] != null) $("g-" + k).value = g[k]; });
        $("g-published").checked = !g || g.published !== false;
        $("g-featured").checked = !!(g && g.featured);
        updateLinePreview();
        $("g-image").value = "";
        showGroupImage();
        $("groupDlg").showModal();
    }
    async function showGroupImage() {
        const prev = $("g-imgPrev");
        prev.hidden = !groupImage; $("g-imgClear").hidden = !groupImage;
        if (groupImage) prev.src = await Store.fileUrl(groupImage.ref).catch(() => "");
    }
    function formGroup() {
        const r = {}; GF.forEach(k => r[k] = $("g-" + k).value.trim());
        return r;
    }
    function updateLinePreview() {
        const on = $("g-featured").checked;
        $("g-linePreview").hidden = $("g-lineLabel").hidden = !on;
        if (on) $("g-linePreview").textContent = groupLine(Object.assign(formGroup(), { title: $("g-title").value.trim() || "(group name)" }), fmtDate);
    }
    $("groupForm").addEventListener("input", updateLinePreview);
    $("g-imgClear").addEventListener("click", () => { groupImage = null; $("g-image").value = ""; showGroupImage(); });
    $("groupForm").addEventListener("submit", async e => {
        if (!e.submitter || e.submitter.value !== "save") return;
        e.preventDefault();
        const btn = $("groupSave"); btn.disabled = true; btn.textContent = "Saving…";
        try {
            const rec = Object.assign({}, editingGroup || {});
            GF.forEach(k => rec[k] = $("g-" + k).value.trim());
            ["days", "price", "seats"].forEach(k => rec[k] = rec[k] === "" ? "" : Number(rec[k]));
            rec.published = $("g-published").checked;
            rec.featured = $("g-featured").checked;
            const file = $("g-image").files[0];
            if (file) groupImage = await Store.upload(file, { public: true });
            rec.image = groupImage;
            const saved = await Store.save("groups", rec);
            data.groups = data.groups.filter(g => g.id !== saved.id).concat(saved)
                .sort((x, y) => (y.departure || "").localeCompare(x.departure || ""));
            renderAll();
            $("groupDlg").close();
            toast(editingGroup ? "Group updated" : "Group announced");
            if (!editingGroup && saved.published !== false && data.subscribers.length) openNotify(saved);
        } catch (err) { failed(err, "save the group"); }
        finally { btn.disabled = false; btn.textContent = "Save group"; }
    });

    /* ---------- Pilgrims ---------- */
    function fillGroupSelects() {
        const opts = data.groups.map(g => `<option value="${esc(g.id)}">${esc(g.title)}${g.departure ? " (" + fmtDate(g.departure) + ")" : ""}</option>`).join("");
        const cur = $("pGroup").value;
        $("pGroup").innerHTML = `<option value="">All groups</option>` + opts;
        if (cur && groupById(cur)) $("pGroup").value = cur;
        else if (!cur && upcoming()[0]) $("pGroup").value = upcoming()[0].id;
        $("f-groupId").innerHTML = opts || `<option value="">Announce a group first</option>`;
    }
    function filteredPilgrims() {
        const gid = $("pGroup").value, q = $("pSearch").value.trim().toLowerCase(), pay = $("pPay").value;
        return data.pilgrims.filter(p =>
            (!gid || p.groupId === gid) &&
            (!pay || (p.paymentStatus || "unpaid") === pay) &&
            (!q || [p.fullName, p.passportNo, p.phone, p.familyName, p.cnic].join(" ").toLowerCase().includes(q))
        ).sort((a, b) => (a.familyName || a.fullName || "").localeCompare(b.familyName || b.fullName || "") || (a.fullName || "").localeCompare(b.fullName || ""));
    }
    function renderPilgrims() {
        const list = filteredPilgrims();
        const live = list.filter(p => p.status !== "cancelled");
        const m = moneySummary(live);
        const fams = new Set(live.filter(p => p.travelType === "family").map(p => (p.familyName || "").toLowerCase()));
        const count = k => live.filter(p => (p.paymentStatus || "unpaid") === k).length;
        $("pStats").innerHTML = [
            ["Pilgrims", live.length, ""],
            ["Families", fams.size, ""],
            ["Paid in full", count("paid"), "green"],
            ["Advance / partial", count("advance") + count("partial"), "orange"],
            ["Not paid yet", count("unpaid"), "red"],
            ["Collected", money(m.paid) + " PKR", "green"],
            ["Outstanding", money(m.due) + " PKR", "red"]
        ].map(([l, v, c]) => `<div class="stat ${c}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("");
        const showGroup = !$("pGroup").value;
        $("pRows").innerHTML = list.length ? list.map(p => {
            const pay = p.paymentStatus || "unpaid", st = p.status || "confirmed";
            const g = groupById(p.groupId);
            return `<tr>
                <td>${p.photo ? `<img class="thumb" data-ref="${esc(p.photo.ref)}" alt="">` : `<span class="thumb none">${esc((p.fullName || "?")[0])}</span>`}</td>
                <td data-l="Name"><b>${esc(p.fullName)}</b>${p.guardianName ? `<div class="sub">s/o, d/o, w/o ${esc(p.guardianName)}</div>` : ""}${showGroup && g ? `<div class="sub">${esc(g.title)}</div>` : ""}</td>
                <td data-l="Passport">${esc(p.passportNo)}${p.passportExpiry ? `<div class="sub">exp. ${fmtDate(p.passportExpiry)}</div>` : ""}</td>
                <td data-l="Travelling">${p.travelType === "family" ? `Family<div class="sub">${esc(p.familyName)}${p.relation ? " · " + esc(p.relation) : ""}</div>` : "Individual"}</td>
                <td data-l="Phone">${esc(p.phone)}</td>
                <td data-l="Payment"><span class="pill p-${esc(pay)}">${esc(PAY[pay] || pay)}</span></td>
                <td data-l="Paid / total">${money(p.paidAmount)} / ${money(p.totalAmount)}</td>
                <td data-l="Documents" class="doclinks">${p.photo ? `<a data-ref="${esc(p.photo.ref)}" href="#" target="_blank" rel="noopener">Photo</a>` : ""}${p.passportCopy ? `<a data-ref="${esc(p.passportCopy.ref)}" href="#" target="_blank" rel="noopener">Passport</a>` : ""}${!p.photo && !p.passportCopy ? `<span class="sub">None yet</span>` : ""}</td>
                <td data-l="Status"><span class="pill s-${esc(st)}">${esc(STATUS[st] || st)}</span></td>
                <td class="row-actions"><button class="btn small ghost" data-edit-pil="${esc(p.id)}">Edit</button> <button class="btn small danger" data-del-pil="${esc(p.id)}">Delete</button></td>
            </tr>`;
        }).join("") : `<tr class="empty-row"><td colspan="10">No pilgrims here yet. Use "Add a pilgrim" or import an Excel file.</td></tr>`;
        hydrateImages($("pRows"));
    }
    ["pGroup", "pSearch", "pPay"].forEach(id => $(id).addEventListener("input", renderPilgrims));

    let editingPil = null, pilPhoto = null, pilPassport = null;
    const PF = ["groupId", "fullName", "guardianName", "gender", "dob", "passportNo", "passportExpiry", "cnic", "phone", "city", "travelType", "familyName", "relation", "paymentStatus", "status", "totalAmount", "paidAmount", "paymentNotes", "familyMembers", "notes"];
    function syncFamily() {
        const fam = $("f-travelType").value === "family";
        $("fam1").hidden = !fam; $("fam2").hidden = !fam;
    }
    $("f-travelType").addEventListener("change", syncFamily);
    $("f-groupId").addEventListener("change", () => {
        const g = groupById($("f-groupId").value);
        if (g && g.price && !$("f-totalAmount").value) $("f-totalAmount").value = g.price;
    });
    async function openPilgrim(p) {
        if (!data.groups.length) { toast("Announce a group first, then add pilgrims to it."); showTab("groups"); return; }
        editingPil = p || null;
        pilPhoto = p && p.photo || null; pilPassport = p && p.passportCopy || null;
        $("pilDlgTitle").textContent = p ? (p.status === "requested" ? "Review registration" : "Edit pilgrim") : "Add a pilgrim";
        $("pilForm").reset();
        if (p) PF.forEach(k => { if (p[k] != null) $("f-" + k).value = p[k]; });
        else {
            $("f-groupId").value = $("pGroup").value || (upcoming()[0] || data.groups[0]).id;
            const g = groupById($("f-groupId").value);
            if (g && g.price) $("f-totalAmount").value = g.price;
        }
        if (p && p.status === "requested") $("f-status").value = "confirmed"; // reviewing confirms by default
        $("famMembersBox").hidden = !(p && p.familyMembers);
        const fams = [...new Set(data.pilgrims.map(x => x.familyName).filter(Boolean))];
        $("familyList").innerHTML = fams.map(f => `<option value="${esc(f)}">`).join("");
        syncFamily();
        $("f-photoPrev").hidden = !pilPhoto;
        if (pilPhoto) $("f-photoPrev").src = await Store.fileUrl(pilPhoto.ref).catch(() => "");
        $("f-passportPrev").textContent = pilPassport ? "On file: " + pilPassport.name : "";
        $("pilDlg").showModal();
    }
    $("pilForm").addEventListener("submit", async e => {
        if (!e.submitter || e.submitter.value !== "save") return;
        e.preventDefault();
        const btn = $("pilSave"); btn.disabled = true; btn.textContent = "Saving…";
        try {
            const rec = Object.assign({}, editingPil || {});
            PF.forEach(k => rec[k] = $("f-" + k).value.trim());
            rec.passportNo = rec.passportNo.toUpperCase();
            ["totalAmount", "paidAmount"].forEach(k => rec[k] = rec[k] === "" ? "" : Number(rec[k]));
            if (rec.travelType !== "family") { rec.familyName = ""; rec.relation = ""; }
            const g = groupById(rec.groupId); rec.groupTitle = g ? g.title : "";
            if (!editingPil) rec.source = "admin";
            const ph = $("f-photo").files[0], pp = $("f-passportCopy").files[0];
            if (ph) { btn.textContent = "Uploading photo…"; pilPhoto = await Store.upload(ph); }
            if (pp) { btn.textContent = "Uploading passport…"; pilPassport = await Store.upload(pp); }
            rec.photo = pilPhoto; rec.passportCopy = pilPassport;
            const saved = await Store.save("pilgrims", rec);
            data.pilgrims = data.pilgrims.filter(x => x.id !== saved.id).concat(saved);
            renderAll();
            $("pilDlg").close();
            toast(editingPil ? "Pilgrim updated" : "Pilgrim added");
        } catch (err) { failed(err, "save the pilgrim"); }
        finally { btn.disabled = false; btn.textContent = "Save pilgrim"; }
    });

    /* ---------- Excel ---------- */
    const COLS = [
        ["Full name", "fullName"], ["Father/Husband name", "guardianName"], ["Gender", "gender"], ["Date of birth", "dob"],
        ["Passport number", "passportNo"], ["Passport expiry", "passportExpiry"], ["CNIC", "cnic"], ["Phone", "phone"], ["City", "city"],
        ["Family or individual", "travelType"], ["Family name", "familyName"], ["Relation", "relation"],
        ["Payment status", "paymentStatus"], ["Total amount", "totalAmount"], ["Amount paid", "paidAmount"], ["Balance", "_balance"],
        ["Payment notes", "paymentNotes"], ["Status", "status"], ["Notes", "notes"], ["Photo on file", "_photo"], ["Passport copy on file", "_pp"]
    ];
    const PAY_IN = { "paid in full": "paid", paid: "paid", full: "paid", advance: "advance", "advance paid": "advance", partial: "partial", "partial, rest after return": "partial", "not paid yet": "unpaid", unpaid: "unpaid", "": "unpaid" };
    async function saveFile(filename, wb) {
        const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        if (Store.mode === "claude") {
            const dl = await window.claude.use("downloads");
            if (!dl) throw new Error("Downloads aren't available in this preview");
            await dl.save({ filename, data: blob });
        } else {
            XLSX.writeFile(wb, filename);
        }
    }
    function sheetFrom(rows, widths) {
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws["!cols"] = widths.map(w => ({ wch: w }));
        return ws;
    }
    $("xlsExport").addEventListener("click", async () => {
        if (!window.XLSX) return toast("The Excel tool is still loading. Try again in a moment.");
        const g = groupById($("pGroup").value);
        const list = filteredPilgrims();
        const rows = [COLS.map(c => c[0])].concat(list.map(p => COLS.map(([, k]) => {
            if (k === "_balance") return Math.max(0, (Number(p.totalAmount) || 0) - (Number(p.paidAmount) || 0));
            if (k === "_photo") return p.photo ? "Yes" : "No";
            if (k === "_pp") return p.passportCopy ? "Yes" : "No";
            if (k === "paymentStatus") return PAY[p[k] || "unpaid"];
            if (k === "status") return STATUS[p[k] || "confirmed"];
            if (k === "travelType") return p[k] === "family" ? "Family" : "Individual";
            return p[k] == null ? "" : p[k];
        })));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, sheetFrom(rows, COLS.map(c => Math.max(12, c[0].length + 2))), "Pilgrims");
        const name = (g ? g.title : "All groups").replace(/[^\w\- ]+/g, "").trim() || "Pilgrims";
        try { await saveFile(name + " - pilgrims.xlsx", wb); } catch (e) { failed(e, "download the file"); }
    });
    $("xlsTemplate").addEventListener("click", async () => {
        if (!window.XLSX) return toast("The Excel tool is still loading. Try again in a moment.");
        const head = COLS.filter(c => !c[1].startsWith("_")).map(c => c[0]);
        const example = ["Ali Raza", "Hasan Raza", "Male", "1980-05-14", "AB1234567", "2029-03-01", "42101-1234567-1", "+92 300 1234567", "Karachi", "Family", "Raza family", "Self", "Advance paid", 250000, 50000, "Rest after return", "Confirmed", ""];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, sheetFrom([head, example], head.map(h => Math.max(12, h.length + 2))), "Pilgrims");
        try { await saveFile("Pilgrim list template.xlsx", wb); } catch (e) { failed(e, "download the template"); }
    });
    $("xlsImport").addEventListener("change", async e => {
        const file = e.target.files[0]; e.target.value = "";
        if (!file) return;
        const gid = $("pGroup").value;
        if (!gid) return toast("Choose a group first, then import its Excel file.");
        try {
            const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
            const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });
            const byHead = {}; COLS.forEach(([h, k]) => byHead[h.toLowerCase()] = k);
            const g = groupById(gid);
            let added = 0, updated = 0;
            for (const r of rows) {
                const rec = {};
                for (const [h, v] of Object.entries(r)) {
                    const k = byHead[String(h).trim().toLowerCase()];
                    if (!k || k.startsWith("_")) continue;
                    rec[k] = v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim();
                }
                if (!rec.fullName) continue;
                rec.passportNo = (rec.passportNo || "").toUpperCase();
                rec.travelType = /fam/i.test(rec.travelType || "") ? "family" : "individual";
                rec.paymentStatus = PAY_IN[(rec.paymentStatus || "").toLowerCase()] || "unpaid";
                rec.status = /cancel/i.test(rec.status || "") ? "cancelled" : /request/i.test(rec.status || "") ? "requested" : "confirmed";
                ["totalAmount", "paidAmount"].forEach(k => rec[k] = rec[k] === "" || rec[k] == null ? "" : Number(String(rec[k]).replace(/[^\d.]/g, "")) || 0);
                const existing = rec.passportNo && data.pilgrims.find(p => p.groupId === gid && p.passportNo === rec.passportNo);
                const merged = Object.assign({}, existing || { source: "excel" }, rec, { groupId: gid, groupTitle: g.title });
                const saved = await Store.save("pilgrims", merged);
                data.pilgrims = data.pilgrims.filter(x => x.id !== saved.id).concat(saved);
                existing ? updated++ : added++;
            }
            renderAll();
            toast(`Imported: ${added} added, ${updated} updated (matched by passport number)`);
        } catch (err) { failed(err, "read that Excel file"); }
    });

    /* ---------- Announcements ---------- */
    function renderAnnouncements() {
        const feat = data.groups.filter(g => g.featured && g.published !== false);
        $("annFeatNote").hidden = !feat.length;
        $("annFeatNote").textContent = feat.length ? "Right now the Latest bar is showing featured groups (" + feat.map(g => g.title).join(", ") + "), so these announcements are hidden. Remove the groups from the Latest bar to show them again." : "";
        const list = data.announcements.slice().sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        $("annRows").innerHTML = list.length ? list.map(a => `<tr>
            <td data-l="English">${esc(a.text)}</td>
            <td data-l="Urdu" lang="ur" dir="rtl" class="urdu">${esc(a.textUrdu)}</td>
            <td data-l="Posted">${fmtStamp(a.createdAt)}</td>
            <td data-l="Showing"><label class="check"><input type="checkbox" data-toggle-ann="${esc(a.id)}" ${a.active !== false ? "checked" : ""}> On website</label></td>
            <td class="row-actions"><button class="btn small danger" data-del-ann="${esc(a.id)}">Delete</button></td></tr>`).join("")
            : `<tr class="empty-row"><td colspan="5">No announcements yet. The home page shows its default licence news until you post one.</td></tr>`;
    }
    $("annForm").addEventListener("submit", async e => {
        e.preventDefault();
        const text = $("annText").value.trim(), textUrdu = $("annUrdu").value.trim();
        if (!text && !textUrdu) return toast("Write the announcement first.");
        try {
            const saved = await Store.save("announcements", { text, textUrdu, active: true });
            data.announcements.push(saved); $("annForm").reset(); renderAll(); toast("Announcement posted");
        } catch (err) { failed(err, "post the announcement"); }
    });

    /* ---------- Subscribers ---------- */
    function renderSubscribers() {
        const list = data.subscribers.slice().sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        $("subRows").innerHTML = list.length ? list.map(s => `<tr>
            <td data-l="Name"><b>${esc(s.name)}</b></td><td data-l="Email">${esc(s.email)}</td><td data-l="WhatsApp">${esc(s.phone)}</td>
            <td data-l="City">${esc(s.city)}</td><td data-l="Interested in">${esc((s.interests || []).map(i => TYPE[i] || i).join(", "))}</td>
            <td data-l="Joined">${fmtStamp(s.createdAt)}</td>
            <td class="row-actions"><button class="btn small danger" data-del-sub="${esc(s.id)}">Remove</button></td></tr>`).join("")
            : `<tr class="empty-row"><td colspan="7">No subscribers yet.</td></tr>`;
    }
    $("subsExport").addEventListener("click", async () => {
        if (!window.XLSX) return toast("The Excel tool is still loading. Try again in a moment.");
        const head = ["Name", "Email", "WhatsApp", "City", "Interested in", "Joined"];
        const rows = [head].concat(data.subscribers.map(s => [s.name, s.email, s.phone, s.city, (s.interests || []).join(", "), (s.createdAt || "").slice(0, 10)]));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, sheetFrom(rows, [22, 28, 18, 14, 20, 12]), "Subscribers");
        try { await saveFile("Newsletter subscribers.xlsx", wb); } catch (e) { failed(e, "download the file"); }
    });
    async function copy(text, what) {
        try { await navigator.clipboard.writeText(text); toast("Copied " + what); }
        catch (e) { toast("Couldn't copy. Your browser blocked it."); }
    }
    $("copyPhones").addEventListener("click", () => copy(data.subscribers.map(s => s.phone).filter(Boolean).join("\n"), "WhatsApp numbers"));
    $("copyEmails").addEventListener("click", () => copy(data.subscribers.map(s => s.email).filter(Boolean).join(", "), "emails"));


    /* ---------- Notify subscribers (email, SMS, WhatsApp; no paid API) ---------- */
    const CFG = window.GC_CONFIG || {};
    let notifyGroup = null;
    function waNumber(p) {
        let d = String(p || "").replace(/\D/g, "");
        if (d.startsWith("00")) d = d.slice(2);
        if (d.startsWith("0")) d = "92" + d.slice(1);
        if (d.length === 10 && d.startsWith("3")) d = "92" + d;
        return d.length >= 10 ? d : "";
    }
    const chunk = (arr, n) => arr.reduce((o, x, i) => (i % n ? o[o.length - 1].push(x) : o.push([x]), o), []);
    function notifyMessage(g) {
        const link = (CFG.siteUrl || "").replace(/\/?$/, "/") + "register.html#" + g.id;
        return "Assalam o Alaikum! Ghadeeri Caravan has announced a new group.\n\n" +
            groupLine(g, s => new Date(s + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })).replace(/^New group: /, "").replace(/ · register now$/, "") +
            "\n\nRegister here: " + link + "\nOr WhatsApp us: " + (CFG.phone || "");
    }
    function openNotify(g) {
        notifyGroup = g;
        $("n-group").textContent = g.title;
        $("n-text").value = notifyMessage(g);
        $("n-onlyLabel").textContent = "Only people interested in " + (TYPE[g.type] || "this kind of trip");
        renderNotify();
        $("notifyDlg").showModal();
    }
    function renderNotify() {
        const g = notifyGroup; if (!g) return;
        const only = $("n-onlyType").checked;
        const subs = data.subscribers.filter(s => !only || !(s.interests || []).length || (s.interests || []).includes(g.type));
        const emails = [...new Set(subs.map(s => (s.email || "").trim()).filter(e => /@/.test(e)))];
        const phones = subs.map(s => ({ name: s.name, num: waNumber(s.phone) })).filter(x => x.num);
        const text = $("n-text").value;
        const subject = "New group: " + g.title;
        $("n-count").textContent = `${subs.length} subscribers: ${emails.length} with email, ${phones.length} with a phone number.`;
        $("n-email").innerHTML = emails.length ? chunk(emails, 40).map((b, i, all) =>
            `<a class="btn small" href="mailto:${encodeURIComponent(CFG.email || "")}?bcc=${encodeURIComponent(b.join(","))}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}">${all.length > 1 ? `Email batch ${i + 1} (${b.length})` : `Email all ${b.length}`}</a>`).join("")
            : `<span class="sub">No subscriber emails yet.</span>`;
        $("n-sms").innerHTML = phones.length ? chunk(phones.map(p => "+" + p.num), 20).map((b, i, all) =>
            `<a class="btn small ghost" href="sms:${b.join(",")}?body=${encodeURIComponent(text)}">${all.length > 1 ? `SMS batch ${i + 1} (${b.length})` : `SMS all ${b.length}`}</a>`).join("")
            : `<span class="sub">No subscriber phone numbers yet.</span>`;
        $("n-wa").innerHTML = phones.length ? phones.map(p =>
            `<a href="https://wa.me/${p.num}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">${esc(p.name || "+" + p.num)}<span>Send</span></a>`).join("")
            : `<span class="sub">No subscriber phone numbers yet.</span>`;
    }
    $("n-onlyType").addEventListener("change", renderNotify);
    $("n-text").addEventListener("input", renderNotify);
    $("n-wa").addEventListener("click", e => { const a = e.target.closest("a"); if (a) a.classList.add("sent"); });
    $("n-copy").addEventListener("click", () => copy($("n-text").value, "message"));

    /* ---------- Delegated clicks ---------- */
    document.addEventListener("click", async e => {
        const t = e.target.closest("button, input[data-toggle-ann]");
        if (!t) return;
        const d = t.dataset;
        if (d.new === "group") openGroup();
        else if (d.new === "pilgrim") openPilgrim();
        else if (d.editGroup) openGroup(groupById(d.editGroup));
        else if (d.notifyGroup) openNotify(groupById(d.notifyGroup));
        else if (d.featureGroup) {
            const g = groupById(d.featureGroup);
            try {
                const saved = await Store.save("groups", Object.assign({}, g, { featured: !g.featured }));
                Object.assign(g, saved); renderAll();
                toast(saved.featured ? "Now showing in the Latest bar" : "Removed from the Latest bar");
            } catch (err) { failed(err, "update the Latest bar"); }
        }
        else if (d.openGroup) { $("pGroup").value = d.openGroup; $("pSearch").value = ""; $("pPay").value = ""; renderPilgrims(); showTab("pilgrims"); }
        else if (d.editPil) openPilgrim(data.pilgrims.find(p => p.id === d.editPil));
        else if (d.delGroup) {
            const g = groupById(d.delGroup), n = data.pilgrims.filter(p => p.groupId === g.id).length;
            if (!await confirmBox("Delete " + g.title + "?", n ? `Its ${n} pilgrim records stay saved but won't belong to any group.` : "This removes it from the website.")) return;
            try { await Store.remove("groups", g.id); data.groups = data.groups.filter(x => x.id !== g.id); renderAll(); toast("Group deleted"); } catch (err) { failed(err, "delete"); }
        }
        else if (d.delPil) {
            const p = data.pilgrims.find(x => x.id === d.delPil);
            if (!await confirmBox("Delete " + p.fullName + "?", "Their details and payment record will be removed. To keep a record, set their status to Cancelled instead.")) return;
            try { await Store.remove("pilgrims", p.id); data.pilgrims = data.pilgrims.filter(x => x.id !== p.id); renderAll(); toast("Pilgrim deleted"); } catch (err) { failed(err, "delete"); }
        }
        else if (d.delAnn) {
            if (!await confirmBox("Delete this announcement?", "It will stop showing on the website.")) return;
            try { await Store.remove("announcements", d.delAnn); data.announcements = data.announcements.filter(x => x.id !== d.delAnn); renderAll(); } catch (err) { failed(err, "delete"); }
        }
        else if (d.delSub) {
            if (!await confirmBox("Remove this subscriber?", "They will no longer be on your newsletter list.")) return;
            try { await Store.remove("subscribers", d.delSub); data.subscribers = data.subscribers.filter(x => x.id !== d.delSub); renderAll(); } catch (err) { failed(err, "remove"); }
        }
        else if (d.toggleAnn) {
            const a = data.announcements.find(x => x.id === d.toggleAnn);
            try { const saved = await Store.save("announcements", Object.assign({}, a, { active: t.checked })); Object.assign(a, saved); renderAll(); } catch (err) { failed(err, "update"); }
        }
    });

    /* ---------- Start ---------- */
    const MODE_NOTE = {
        claude: "Preview mode: data is saved in this Claude preview's own database. Only you (and people you give edit access) can use this admin page.",
        supabase: "Live: connected to your Supabase database.",
        local: "Demo mode: data is saved only in this browser. Connect the free Supabase database (see SETUP.md) before going live."
    };
    async function start() {
        const mode = await Store.ready();
        const note = $("modeNote");
        note.textContent = MODE_NOTE[mode]; note.classList.toggle("live", mode === "supabase");
        $("logoutBtn").hidden = mode !== "supabase";
        if (!(await Store.isAdmin())) {
            if (mode === "supabase") { $("loginView").hidden = false; $("appView").hidden = true; return; }
            document.body.innerHTML = `<div class="form-card login"><h1>Admin only</h1><p>You need edit access to use this page.</p><p><a href="index.html">Back to the website</a></p></div>`;
            return;
        }
        $("loginView").hidden = true; $("appView").hidden = false;
        await loadAll();
    }
    $("loginForm").addEventListener("submit", async e => {
        e.preventDefault();
        try {
            await Store.login($("loginEmail").value.trim(), $("loginPass").value);
            if (!(await Store.isAdmin())) { await Store.logout(); throw new Error("This account is not an admin."); }
            $("loginMsg").hidden = true; start();
        } catch (err) { $("loginMsg").textContent = err.message || "Sign in failed"; $("loginMsg").hidden = false; }
    });
    $("logoutBtn").addEventListener("click", async e => { e.preventDefault(); await Store.logout(); location.reload(); });
    start();
}
