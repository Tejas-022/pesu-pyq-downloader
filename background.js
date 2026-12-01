// Fetches PDFs that live on a different host than library.pes.edu (content scripts can't, due to CORS).
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "fetchBinary") {
    fetch(msg.url, { credentials: "include" })
      .then(async (r) => {
        const buf = new Uint8Array(await r.arrayBuffer());
        // Send as a plain array chunk-safe base64 string
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        sendResponse({ ok: r.ok, status: r.status, type: r.headers.get("content-type") || "", b64: btoa(bin) });
      })
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true; // async
  }
});

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: "http://library.pes.edu/Search.aspx" });
});
