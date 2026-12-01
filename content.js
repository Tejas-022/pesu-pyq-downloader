(() => {
  if (!/search\.aspx/i.test(location.pathname)) return;
  if (document.getElementById("pyq-panel")) return;

  const BASE = location.origin + "/Search.aspx";
  const THIS_YEAR = new Date().getFullYear();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let found = [];        // {title, year, target, state(URLSearchParams), checked}
  let debugDumps = [];

  // ---------- UI ----------
  const css = `
  #pyq-panel{position:fixed;top:80px;right:16px;width:380px;max-height:82vh;z-index:99999;background:#fff;border:1px solid #1abc9c;
    border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.25);font:13px/1.4 system-ui,Segoe UI,Arial;color:#222;display:flex;flex-direction:column}
  #pyq-panel header{background:#1abc9c;color:#fff;padding:8px 12px;border-radius:9px 9px 0 0;display:flex;justify-content:space-between;align-items:center;font-weight:600}
  #pyq-panel header button{background:none;border:none;color:#fff;font-size:16px;cursor:pointer}
  #pyq-body{padding:10px 12px;overflow:auto}
  #pyq-panel label{display:block;margin:6px 0 2px;font-weight:600}
  #pyq-panel input[type=text],#pyq-panel select{width:100%;padding:5px 7px;border:1px solid #ccc;border-radius:5px;box-sizing:border-box}
  #pyq-panel .row{display:flex;gap:8px}#pyq-panel .row>div{flex:1}
  #pyq-panel .btn{margin-top:10px;width:100%;padding:8px;border:none;border-radius:6px;background:#1abc9c;color:#fff;font-weight:600;cursor:pointer}
  #pyq-panel .btn:disabled{background:#9bd;cursor:wait}
  #pyq-panel .btn.alt{background:#34495e}
  #pyq-list{margin-top:8px;border:1px solid #eee;border-radius:6px;max-height:34vh;overflow:auto}
  #pyq-list .it{display:flex;gap:6px;padding:5px 6px;border-bottom:1px solid #f2f2f2;font-size:12px}
  #pyq-list .it b{color:#16a085}
  #pyq-status{margin-top:8px;font-size:12px;color:#555;white-space:pre-wrap}
  #pyq-panel .chk{font-weight:normal;display:flex;gap:6px;align-items:center;margin-top:6px}
  #pyq-fab{position:fixed;right:16px;bottom:20px;z-index:99999;background:#1abc9c;color:#fff;border:none;border-radius:24px;padding:10px 16px;font-weight:600;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.3);display:none}`;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);

  const panel = document.createElement("div");
  panel.id = "pyq-panel";
  panel.innerHTML = `
    <header><span>📄 PYQ Downloader</span><button id="pyq-min" title="Minimise">—</button></header>
    <div id="pyq-body">
      <div id="pyq-login"></div>
      <label>Subject name</label>
      <input type="text" id="pyq-subj" placeholder="e.g. Heat Transfer">
      <div class="row">
        <div><label>Last</label>
          <select id="pyq-years">${[1,2,3,4,5,6,8,10].map(n=>`<option value="${n}" ${n===5?"selected":""}>${n} year${n>1?"s":""}</option>`).join("")}</select></div>
        <div><label>Course code (optional)</label><input type="text" id="pyq-code" placeholder="e.g. ME351"></div>
      </div>
      <label>Batch from (unticks older batches)</label>
      <select id="pyq-batch"><option value="0">Any batch</option>${
        Array.from({ length: THIS_YEAR - 2000 - 14 }, (_, k) => THIS_YEAR - 2000 - k).map((b) =>
          `<option value="${b}" ${b === THIS_YEAR - 2000 - 5 ? "selected" : ""}>UE${b} and newer</option>`).join("")
      }</select>
      <label class="chk"><input type="checkbox" id="pyq-exact" checked> Title must start with the subject name</label>
      <label class="chk"><input type="checkbox" id="pyq-qp" checked> Question papers only</label>
      <button class="btn" id="pyq-find">1. Find papers</button>
      <div id="pyq-list"></div>
      <label class="chk"><input type="checkbox" id="pyq-cover" checked> Add a title page before each paper</label>
      <label class="chk"><input type="checkbox" id="pyq-sep"> Also save each paper separately</label>
      <button class="btn" id="pyq-go" disabled>2. Download &amp; merge into one PDF</button>
      <button class="btn alt" id="pyq-debug" style="display:none">Save debug info</button>
      <div id="pyq-status"></div>
    </div>`;
  document.body.appendChild(panel);
  const fab = document.createElement("button");
  fab.id = "pyq-fab"; fab.textContent = "📄 PYQ"; document.body.appendChild(fab);

  const $ = (id) => document.getElementById(id);
  const status = (t) => { $("pyq-status").textContent = t; };
  $("pyq-min").onclick = () => { panel.style.display = "none"; fab.style.display = "block"; };
  fab.onclick = () => { panel.style.display = "flex"; fab.style.display = "none"; };
  const pageTitle = document.querySelector("#txtTitle"); if (pageTitle && pageTitle.value) $("pyq-subj").value = pageTitle.value;

  const isGuest = () => /Logged in as Guest/i.test(document.body.innerText);
  if (isGuest()) $("pyq-login").innerHTML =
    `<div style="background:#fff4e5;border:1px solid #f0b37e;padding:6px 8px;border-radius:6px;font-size:12px">
      You're browsing as <b>Guest</b>. You can search, but to download, sign in with your library credentials first
      (click any "Download" link on the page to get the sign-in box), then reload this page.</div>`;

  // ---------- helpers ----------
  function formState(doc) {
    const p = new URLSearchParams();
    const f = doc.forms[0];
    for (const el of f.querySelectorAll("input[type=hidden],input[type=text],select")) if (el.name) p.set(el.name, el.value);
    return p;
  }
  async function post(params) {
    const r = await fetch(BASE, { method: "POST", body: params, credentials: "include" });
    return r;
  }
  function parseResults(html) {
    const d = new DOMParser().parseFromString(html, "text/html");
    const items = [...d.querySelectorAll("a[id^=GridView1_lnkdownload_]")].map((a) => {
      const box = a.closest(".row");
      const t = box && box.querySelector('span[style*="font-weight"]');
      const title = t ? t.textContent.replace(/\s+/g, " ").trim() : "(untitled)";
      const year = parseInt(((box ? box.textContent : "").match(/Year,Ed:\s*(\d{4})/) || [])[1] || "0", 10);
      const target = ((a.getAttribute("href") || "").match(/__doPostBack\('([^']+)'/) || [])[1];
      // When signed in, the link carries the file path: fnDownload('digital/qp/xxxx.pdf')
      const path = ((a.getAttribute("onclick") || "").match(/fnDownload\(\s*['"]([^'"]+)['"]/) || [])[1] || null;
      return { title, year, target, path };
    });
    return { doc: d, items, hasNext: /Page\$Next/.test(html), total: (d.getElementById("Label2") || {}).textContent };
  }

  // ---------- step 1: search all pages ----------
  $("pyq-find").onclick = async () => {
    const subj = $("pyq-subj").value.trim();
    if (!subj) return status("Type a subject name first.");
    const nYears = +$("pyq-years").value, minYear = THIS_YEAR - nYears + 1;
    const code = $("pyq-code").value.trim().toLowerCase();
    $("pyq-find").disabled = true; $("pyq-go").disabled = true; $("pyq-list").innerHTML = ""; found = [];
    try {
      status("Loading search page…");
      const g = await fetch(BASE, { credentials: "include" });
      let doc = new DOMParser().parseFromString(await g.text(), "text/html");
      let p = formState(doc);
      p.set("txtTitle", subj); p.set("txtYear", ""); p.set("cmbCategory", "Digital Library");
      p.set("cmdSearch", "Search"); p.delete("txtPassword"); p.delete("txtMemberid");
      let res = parseResults(await (await post(p)).text());
      let page = 1, all = [];
      while (true) {
        const state = formState(res.doc);
        res.items.forEach((it) => all.push({ ...it, state }));
        status(`Scanning results… page ${page} (${all.length} of ${(res.total || "?").trim()})`);
        if (!res.hasNext || page > 60) break;
        const np = formState(res.doc); np.set("__EVENTTARGET", "GridView1"); np.set("__EVENTARGUMENT", "Page$Next");
        res = parseResults(await (await post(np)).text());
        page++;
      }
      allResults = all;
      applyFilters();
    } catch (e) { status("Search failed: " + e); }
    $("pyq-find").disabled = false;
  };

  // Batch number from course code: UE23ME351A → 23, UE20ME352 → 20, 13ME351/14ME352 → 14 (newest listed)
  function batchOf(title) {
    const codes = [...title.matchAll(/\b(?:UE|UG)?(\d{2})[A-Z]{2,3}\d{3}[A-Z]?\b/gi)].map((m) => +m[1]);
    return codes.length ? Math.max(...codes) : null;
  }

  let allResults = [];
  function applyFilters() {
    if (!allResults.length) return;
    const s = $("pyq-subj").value.trim().toLowerCase();
    const minYear = THIS_YEAR - +$("pyq-years").value + 1;
    const code = $("pyq-code").value.trim().toLowerCase();
    const minBatch = +$("pyq-batch").value;
    found = allResults
      .filter((it) => !$("pyq-qp").checked || /question paper/i.test(it.title))
      .filter((it) => it.year >= minYear)
      .map((it) => {
        const batch = batchOf(it.title);
        return { ...it, batch, checked: (!$("pyq-exact").checked || it.title.toLowerCase().startsWith(s)) &&
                                        (!code || it.title.toLowerCase().includes(code)) &&
                                        (!minBatch || batch === null || batch >= minBatch) };
      })
      .sort((a, b) => b.year - a.year || (b.batch || 0) - (a.batch || 0));
    renderList();
    const n = found.filter((f) => f.checked).length;
    status(`${allResults.length} results scanned. ${found.length} papers from ${minYear}–${THIS_YEAR}; ${n} ticked.\nUntick anything you don't want, then press step 2.`);
    $("pyq-go").disabled = n === 0;
  }
  ["pyq-years", "pyq-batch", "pyq-exact", "pyq-qp"].forEach((id) => $(id).addEventListener("change", applyFilters));
  $("pyq-code").addEventListener("input", applyFilters);

  function renderList() {
    const short = (t) => t.replace(/\[e resource : question paper\]\s*:?/i, "—");
    $("pyq-list").innerHTML = found.map((f, i) =>
      `<label class="it"><input type="checkbox" data-i="${i}" ${f.checked ? "checked" : ""}><span><b>${f.year}</b>${f.batch !== null ? ` <span style="background:#eef;border-radius:4px;padding:0 4px">UE${f.batch}</span>` : ""} ${short(f.title)}</span></label>`).join("")
      || `<div class="it">No papers matched.</div>`;
    $("pyq-list").querySelectorAll("input").forEach((cb) => cb.onchange = () => {
      found[+cb.dataset.i].checked = cb.checked;
      $("pyq-go").disabled = !found.some((f) => f.checked);
    });
  }

  // ---------- step 2: download each ----------
  const isPdf = (u8) => u8.length > 4 && u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46;
  const IGNORE = /(Manual|Printjls\d*)\.pdf$/i;

  function findUrls(html) {
    const out = [];
    const pats = [
      /fnDownload\(\s*['"]([^'"]+)['"]/gi,
      /window\.open\(\s*['"]([^'"]+)['"]/gi,
      /location(?:\.href)?\s*=\s*['"]([^'"]+)['"]/gi,
      /<(?:iframe|embed|object)[^>]+(?:src|data)\s*=\s*['"]([^'"]+)['"]/gi,
      /['"]([^'"\s<>]+\.pdf(?:\?[^'"\s<>]*)?)['"]/gi,
    ];
    for (const re of pats) for (const m of html.matchAll(re)) {
      const u = m[1].replace(/&amp;/g, "&").replace(/\\\//g, "/");
      if (!IGNORE.test(u.split("?")[0]) && !/^javascript:/i.test(u) && !out.includes(u)) out.push(u);
    }
    return out;
  }

  async function getBinary(url) {
    const abs = new URL(url, BASE).href;
    if (new URL(abs).origin === location.origin) {
      const r = await fetch(abs, { credentials: "include" });
      return { bytes: new Uint8Array(await r.arrayBuffer()), type: r.headers.get("content-type") || "", url: abs };
    }
    const resp = await chrome.runtime.sendMessage({ type: "fetchBinary", url: abs });
    if (!resp || !resp.b64) throw new Error(resp && resp.error || "fetch failed");
    const bin = atob(resp.b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { bytes: u8, type: resp.type, url: abs };
  }

  async function fetchPaper(item) {
    if (item.path) {
      const b = await getBinary(item.path);
      if (isPdf(b.bytes)) return b.bytes;
    }
    const p = new URLSearchParams(item.state);
    p.set("__EVENTTARGET", item.target); p.set("__EVENTARGUMENT", "");
    p.delete("cmdSearch"); p.delete("txtPassword"); p.delete("txtMemberid");
    const r = await post(p);
    const u8 = new Uint8Array(await r.arrayBuffer());
    if (isPdf(u8)) return u8;
    const html = new TextDecoder().decode(u8);
    if (/ShowPopup1\(\)/.test(html) && /Logged in as Guest/i.test(html)) throw new Error("NOT_LOGGED_IN");
    // The response re-renders the results; take THIS item's own link if present
    const rd = new DOMParser().parseFromString(html, "text/html");
    const own = [...rd.querySelectorAll("a[id^=GridView1_lnkdownload_]")].find((a) => (a.getAttribute("href") || "").includes(item.target));
    const ownPath = own && ((own.getAttribute("onclick") || "").match(/fnDownload\(\s*['"]([^'"]+)['"]/) || [])[1];
    if (ownPath) { const b = await getBinary(ownPath); if (isPdf(b.bytes)) return b.bytes; }
    if (/<a[^>]+lnkdownload/i.test(html)) { // results page without our link → don't guess another paper's file
      debugDumps.push({ title: item.title, status: r.status, finalUrl: r.url, html: html.slice(0, 200000) });
      throw new Error("NO_PDF");
    }
    // Otherwise look for the file link (one or two levels deep, e.g. a viewer page)
    let queue = findUrls(html), seen = new Set(), depth = 0;
    while (queue.length && depth < 2) {
      const next = [];
      for (const u of queue) {
        if (seen.has(u)) continue; seen.add(u);
        try {
          const b = await getBinary(u);
          if (isPdf(b.bytes)) return b.bytes;
          if (/html/i.test(b.type)) next.push(...findUrls(new TextDecoder().decode(b.bytes)).map((x) => new URL(x, b.url).href));
        } catch (_) {}
      }
      queue = next; depth++;
    }
    debugDumps.push({ title: item.title, status: r.status, finalUrl: r.url, html: html.slice(0, 200000) });
    throw new Error("NO_PDF");
  }

  function saveBlob(bytes, name) {
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }
  const safe = (s) => s.replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, "_").slice(0, 120);

  $("pyq-go").onclick = async () => {
    const picks = found.filter((f) => f.checked);
    if (!picks.length) return;
    $("pyq-go").disabled = true; $("pyq-find").disabled = true; debugDumps = []; $("pyq-debug").style.display = "none";
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const out = await PDFDocument.create();
    const font = await out.embedFont(StandardFonts.HelveticaBold);
    const ok = [], failed = [];
    for (let i = 0; i < picks.length; i++) {
      const it = picks[i];
      status(`Downloading ${i + 1}/${picks.length}: ${it.year} …`);
      try {
        const bytes = await fetchPaper(it);
        if ($("pyq-sep").checked) saveBlob(bytes, safe(`${it.year}_${it.title}`) + ".pdf");
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        if ($("pyq-cover").checked) {
          const pg = out.addPage([595, 842]);
          const words = it.title.replace(/\[e resource : question paper\]\s*:?/i, "").split(" ");
          let line = "", y = 470; const lines = [];
          for (const w of words) { if (font.widthOfTextAtSize(line + w, 20) > 480) { lines.push(line); line = ""; } line += w + " "; }
          lines.push(line);
          pg.drawText(String(it.year), { x: 57, y: 540, size: 44, font, color: rgb(0.1, 0.6, 0.5) });
          lines.forEach((l) => { pg.drawText(l.trim(), { x: 57, y, size: 20, font }); y -= 28; });
        }
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((pg) => out.addPage(pg));
        ok.push(it);
      } catch (e) {
        if (String(e.message) === "NOT_LOGGED_IN") { status("You're not signed in. Sign in to the library on this page, reload, and try again."); break; }
        failed.push(it);
      }
      await sleep(600); // be gentle with the library server
    }
    if (ok.length) {
      const subj = $("pyq-subj").value.trim() || "PYQ";
      const yrs = ok.map((o) => o.year);
      const name = safe(`${subj}_PYQs_${Math.min(...yrs)}-${Math.max(...yrs)}`) + ".pdf";
      saveBlob(await out.save(), name);
      status(`Done ✅ Merged ${ok.length} paper(s) into ${name}` + (failed.length ? `\n⚠ ${failed.length} failed:\n- ` + failed.map((f) => `${f.year} ${f.title}`).join("\n- ") : ""));
    } else if (failed.length) {
      status(`Couldn't get any PDFs (${failed.length} failed). Click "Save debug info" and send that file so the tool can be fixed for this site.`);
    }
    if (debugDumps.length) $("pyq-debug").style.display = "block";
    $("pyq-go").disabled = false; $("pyq-find").disabled = false;
  };

  $("pyq-debug").onclick = () => {
    const blob = new Blob([JSON.stringify(debugDumps, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "pyq_debug.json"; a.click();
  };
})();
