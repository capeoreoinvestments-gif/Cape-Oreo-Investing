(() => {
  "use strict";

  const API_ORIGIN = "https://cape-oreo-backend-3.onrender.com";
  const grid = document.getElementById("publishedPlansGrid");
  if (!grid) return;

  const escapeHtml = (value) => String(value == null ? "" : value).replace(/[&<>\"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[char]);
  const money = (value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(Number(value));

  function render(plans) {
    if (!Array.isArray(plans) || !plans.length) return;
    const ready = plans.every((plan) => {
      const minimum = Number(plan && plan.min);
      const maximum = plan && plan.max != null && plan.max !== "" ? Number(plan.max) : null;
      return plan && String(plan.name || "").trim() && Number.isFinite(minimum) && minimum > 0 &&
        (maximum === null || (Number.isFinite(maximum) && maximum >= minimum));
    });
    // Until a complete plan set has been published, keep the existing homepage cards visible.
    if (!ready) return;

    grid.innerHTML = plans.map((plan) => {
      const name = String(plan.name || "").trim();
      const maximum = plan.max == null || plan.max === "" ? null : Number(plan.max);
      const range = "$" + money(plan.min) + (maximum == null ? "+" : " — $" + money(maximum));
      const description = String(plan.description || "Reference range only — not a deposit requirement.");
      const duration = String(plan.duration || "").trim();
      const returnNote = String(plan.roi || "No fixed return promised").trim();
      const popular = name.toLowerCase() === "premium";
      return '<div class="tilt"><article class="p-6 h-full glass' + (popular ? ' border border-[#FFD700]/50' : '') + '">' +
        (popular ? '<div class="flex justify-between items-center"><h3 class="text-2xl">' + escapeHtml(name) + '</h3><span class="pill">POPULAR</span></div>' : '<h3 class="text-2xl">' + escapeHtml(name) + '</h3>') +
        '<p class="text-2xl serif mt-3">' + escapeHtml(range) + '</p>' +
        '<p class="mt-2 text-[15px] text-white/80">' + escapeHtml(description) + '</p>' +
        (duration ? '<p class="mt-2 text-[14px] text-white/70">Duration: ' + escapeHtml(duration) + '</p>' : '') +
        (returnNote ? '<p class="mt-2 text-[14px] text-white/70">' + escapeHtml(returnNote) + '</p>' : '') +
        '<ul class="mt-4 space-y-2 text-[15px]"><li>Market information</li><li>Account-ledger view</li><li>Risk disclosures</li><li>Support contact</li></ul>' +
        '<button class="mt-5 w-full py-3.5 rounded-lg bg-[#020617] text-white font-bold">View ' + escapeHtml(name) + ' Details →</button>' +
        '</article></div>';
    }).join("");
  }

  fetch(API_ORIGIN + "/api/site/settings", { cache: "no-store", headers: { Accept: "application/json" } })
    .then((response) => {
      if (!response.ok) throw new Error("Published plans are unavailable");
      return response.json();
    })
    .then((result) => {
      const snapshot = result && (result.snapshot || result.settings || result);
      render(snapshot && snapshot.editorPlans);
    })
    .catch(() => { /* Keep the existing published homepage cards as a safe fallback. */ });
})();
