(function () {
  "use strict";
  var API = "https://cape-oreo-backend-3.onrender.com";
  var timer = null, loading = false, lastHeading = null;
  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }
  function moneyBtc(sats) {
    var n = Number(sats);
    return Number.isFinite(n) ? (n / 100000000).toFixed(8) + " BTC" : "0.00000000 BTC";
  }
  function fallbackCopy(value, done, status) {
    var field = document.createElement("textarea");
    field.value = value; field.setAttribute("readonly", "");
    field.style.position = "fixed"; field.style.opacity = "0";
    document.body.appendChild(field); field.select();
    var ok = false; try { ok = document.execCommand("copy"); } catch (_) {}
    field.remove();
    if (ok) done(); else status.textContent = "Copy was blocked. Select the address and copy it manually.";
  }
  function copyText(value, button, status) {
    if (!value) return;
    var done = function () {
      button.textContent = "Copied"; status.textContent = "Bitcoin address copied.";
      window.setTimeout(function () { button.textContent = "Copy address"; }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).then(done).catch(function () { fallbackCopy(value, done, status); });
    } else fallbackCopy(value, done, status);
  }
  function buildCard(data) {
    var card = make("section", "glass p-5 sm:p-6 mt-5");
    card.setAttribute("data-cape-btc-wallet", "true");
    var active = data.wallet_status === "receiving_enabled";
    var heading = make("div", "flex flex-wrap items-center justify-between gap-3");
    heading.appendChild(make("h2", "text-xl font-bold", "Bitcoin wallet"));
    heading.appendChild(make("span", "pill", active ? "BTC MAINNET · RECEIVING ACTIVE" :
      data.wallet_status === "assigned_not_receiving" ? "WALLET ASSIGNED · RECEIVING OFF" : "WALLET NOT ASSIGNED"));
    card.appendChild(heading);
    card.appendChild(make("p", "text-[14px] text-white/80 mt-3", data.message ||
      (active ? "Your Bitcoin wallet is ready." : "Do not send funds until receiving is enabled.")));
    if (data.wallet_status === "not_provisioned") {
      card.appendChild(make("p", "mt-4 rounded-lg border border-white/10 bg-white/5 p-3 text-[13px] text-white/70",
        "Your dedicated customer Bitcoin Hyper wallet has not yet been assigned. Contact Support if this is unexpected."));
      return card;
    }
    var stats = make("div", "grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4");
    var balance = make("div", "rounded-lg border border-white/10 bg-white/5 p-3");
    balance.appendChild(make("p", "text-xs text-white/60", "Confirmed BTC ledger balance"));
    balance.appendChild(make("p", "text-lg font-bold mt-1", data.balance_btc || moneyBtc(data.balance_sats)));
    stats.appendChild(balance);
    var transactions = Array.isArray(data.transactions) ? data.transactions : [];
    var count = make("div", "rounded-lg border border-white/10 bg-white/5 p-3");
    count.appendChild(make("p", "text-xs text-white/60", "Recent confirmed transactions"));
    count.appendChild(make("p", "text-lg font-bold mt-1", String(transactions.length)));
    stats.appendChild(count); card.appendChild(stats);
    var addressBox = make("div", "mt-4 rounded-lg border border-white/10 bg-black/20 p-3");
    addressBox.appendChild(make("p", "text-xs font-bold tracking-wide text-white/60", "BITCOIN MAINNET ADDRESS"));
    var address = active && data.address ? data.address : (data.address_preview || "Address not yet available");
    addressBox.appendChild(make("p", "mt-2 break-all font-mono text-[13px] sm:text-sm text-white", address));
    if (active && data.address) {
      var status = make("p", "mt-2 text-xs text-white/70", "");
      var button = make("button", "btn-gold mt-3 px-4 py-2 text-sm font-bold", "Copy address");
      button.type = "button"; button.addEventListener("click", function () { copyText(data.address, button, status); });
      addressBox.appendChild(button); addressBox.appendChild(status);
    } else {
      addressBox.appendChild(make("p", "mt-2 text-xs font-semibold text-amber-200",
        "The full address is withheld while receiving and settlement are disabled. Do not send BTC yet."));
    }
    card.appendChild(addressBox);
    var history = make("div", "mt-5");
    history.appendChild(make("h3", "font-bold text-base", "Bitcoin transaction history"));
    if (!transactions.length) {
      history.appendChild(make("p", "mt-2 text-sm text-white/65", "No confirmed Bitcoin deposits have been credited to this account."));
    } else {
      transactions.slice(0, 10).forEach(function (item) {
        var line = make("div", "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-white/10 py-3");
        var detail = make("div", "min-w-0");
        detail.appendChild(make("p", "font-mono text-xs break-all text-white/80", item.tx_hash || item.provider_transaction_id || "Confirmed BTC deposit"));
        detail.appendChild(make("p", "text-xs text-white/50 mt-1", item.created_at || ""));
        line.appendChild(detail);
        line.appendChild(make("p", "font-bold text-sm text-emerald-300", "+" + (item.amount_btc || moneyBtc(item.amount_sats))));
        history.appendChild(line);
      });
    }
    card.appendChild(history);
    return card;
  }
  async function attachWalletCard() {
    var heading = Array.from(document.querySelectorAll("h1")).find(function (node) {
      var text = (node.textContent || "").trim().toLowerCase();
      return text === "deposits are currently disabled" || text === "bitcoin deposit address" || text === "bitcoin wallet";
    });
    if (!heading) { lastHeading = null; return; }
    var page = heading.closest(".fade-up") || heading.parentElement;
    if (!page || page.querySelector("[data-cape-btc-wallet]") || heading === lastHeading || loading) return;
    loading = true; lastHeading = heading;
    try {
      var response = await fetch(API + "/api/bitcoin/wallet-status", {
        method: "GET", credentials: "include", cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (response.status === 401 || response.status === 403) return;
      if (!response.ok) throw new Error("Wallet status unavailable");
      var data = await response.json();
      if (!heading.isConnected || !page.isConnected || page.querySelector("[data-cape-btc-wallet]")) return;
      var card = buildCard(data || {});
      var firstParagraph = heading.nextElementSibling;
      if (firstParagraph && firstParagraph.tagName === "P" && firstParagraph.parentElement === heading.parentElement) {
        firstParagraph.insertAdjacentElement("afterend", card);
      } else heading.insertAdjacentElement("afterend", card);
    } catch (_) {
      // Preserve the site's existing disabled-deposit state if the status API is unavailable.
    } finally { loading = false; }
  }
  function schedule() { window.clearTimeout(timer); timer = window.setTimeout(attachWalletCard, 250); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", schedule, { once: true });
  else schedule();
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
})();
