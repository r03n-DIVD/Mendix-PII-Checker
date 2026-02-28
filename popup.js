async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function keyFromUrl(url) {
  try {
    const u = new URL(url);
    return `pii:${u.origin}:${u.pathname}`;
  } catch {
    return null;
  }
}

function renderList(title, items) {
  if (!items?.length) return `<div class="mxbt-h3">${title}</div><div style="opacity:.7">(none)</div>`;
  const li = items.map(x => `<li>${escapeHtml(x)}</li>`).join("");
  return `<div class="mxbt-h3">${title} (${items.length})</div><ul class="mxbt-ul">${li}</ul>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c]));
}

async function load() {
  const tab = await getActiveTab();
  const k = keyFromUrl(tab?.url || "");
  const status = document.getElementById("status");

  if (!k) {
    status.textContent = "No active tab URL.";
    return;
  }

  const data = (await chrome.storage.local.get(k))[k];

  if (!data) {
    status.textContent = "No findings yet. Browse a bit / trigger API calls, then refresh.";
    return;
  }

  status.textContent =
    `Updated: ${new Date(data.meta.lastUpdated).toLocaleString()} | sources: dom=${data.meta.sources.dom}, fetch=${data.meta.sources.fetch}, xhr=${data.meta.sources.xhr}`;

  document.getElementById("c_email").textContent = data.counts.email;
  document.getElementById("c_postcode").textContent = data.counts.postcode;
  document.getElementById("c_iban").textContent = data.counts.iban;
  document.getElementById("c_bsn").textContent = data.counts.bsn;

  const lists = document.getElementById("lists");
  lists.innerHTML =
    renderList("Emails (masked)", data.samples.email) +
    renderList("Postcodes", data.samples.postcode) +
    renderList("IBAN (masked, validated)", data.samples.iban) +
    renderList("BSN (masked, 11-proef)", data.samples.bsn);

  document.getElementById("export").onclick = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pii-sniffer-masked-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  document.getElementById("clear").onclick = async () => {
    await chrome.storage.local.remove(k);
    status.textContent = "Cleared.";
    document.getElementById("lists").innerHTML = "";
    ["c_email","c_postcode","c_iban","c_bsn"].forEach(id => (document.getElementById(id).textContent = "0"));
  };
}

document.getElementById("refresh").addEventListener("click", load);
load();
