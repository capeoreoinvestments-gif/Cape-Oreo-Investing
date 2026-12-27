(() => {
  "use strict";

  const API_ORIGIN = "https://cape-oreo-backend-3.onrender.com";
  const plansSection = document.getElementById("section-plans");
  const grid = document.getElementById("publishedPlansGrid") ||
    (plansSection && plansSection.querySelector(".grid"));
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
        (maximum === null || (Number.isFinite(maximum) && maximum > minimum));
    });
    // Until a complete plan set has been published, keep the existing homepage cards visible.
    if (!ready) return;

    grid.innerHTML = plans.map((plan) => {
      const name = String(plan.name || "").trim();
      const maximum = plan.max == null || plan.max === "" ? null : Number(plan.max);
      const range = "$" + money(plan.min) + (maximum == null ? "+" : " — $" + money(maximum));
      const description = String(plan.description || "No fixed return promised.");
      const duration = String(plan.duration || "").trim();
      const rawReturnNote = String(plan.roi || "No fixed return promised.").trim();
      const safeReturnNote = /(?:no|not|never|without).{0,80}returns?|returns?.{0,80}(?:not|never).{0,50}(?:promised|guaranteed|assured|fixed)/i.test(rawReturnNote) &&
        !/(?:\d+(?:\.\d+)?\s*%|\broi\b|\b(?:profit|earnings?|income)\b)/i.test(rawReturnNote)
        ? rawReturnNote : "No fixed return promised.";
      const features = Array.isArray(plan.features) && plan.features.length
        ? plan.features
        : (name.toLowerCase() === "starter"
          ? ["Market information", "Account tools", "Risk disclosures"]
          : ["Market information", "Account-ledger view", "Risk disclosures"]);
      const popular = typeof plan.popular === "boolean" ? plan.popular : name.toLowerCase() === "premium";
      const badgeText = String(plan.badgeText || "MOST POPULAR");
      const buttonText = String(plan.buttonText || "Choose {plan} tier →").replace(/\{plan\}/g, name);
      return '<div class="tilt"><article class="p-6 h-full glass' + (popular ? ' border border-[#FFD700]/50' : '') + '">' +
        '<div class="flex justify-between items-center"><h3 class="text-2xl">' + escapeHtml(name) + '</h3>' +
        (popular ? '<span class="pill">' + escapeHtml(badgeText) + '</span>' : '') + '</div>' +
        '<p class="text-2xl serif mt-3">' + escapeHtml(range) + '</p>' +
        '<p class="mt-2 text-[15px] font-extrabold text-[#FFD700]">' + escapeHtml(safeReturnNote) + '</p>' +
        '<p class="mt-2 text-[15px] text-white/80">' + escapeHtml(description) + '</p>' +
        (duration ? '<p class="mt-2 text-[14px] text-white/70">Duration: ' + escapeHtml(duration) + '</p>' : '') +
        '<ul class="mt-4 space-y-2 text-[15px]">' + features.map((feature) => '<li>' + escapeHtml(feature) + '</li>').join("") + '</ul>' +
        '<button class="mt-5 w-full py-3.5 rounded-lg bg-[#020617] text-white font-bold">' + escapeHtml(buttonText) + '</button>' +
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
      const site = snapshot && snapshot.site && typeof snapshot.site === "object" ? snapshot.site : {};
      const texts = snapshot && snapshot.texts && typeof snapshot.texts === "object" ? snapshot.texts : {};
      const setCopy = (id, value) => {
        const node = document.getElementById(id);
        if (node && typeof value === "string" && value.trim()) node.textContent = value;
      };
      const setNodeCopy = (node, value) => {
        if (node && typeof value === "string" && value.trim()) node.textContent = value;
      };
      setCopy("publishedPlansEyebrow", site.plansEyebrow);
      setCopy("publishedPlansTitle", site.plansTitle);
      setCopy("publishedPlansSubtitle", site.plansSubtitle);
      setCopy("publishedPlansCompareText", site.plansCompareText);
      setCopy("publishedRiskDisclosure", site.footerText);
      if (site.referralSubtitle && site.referralSubtitle !== "Your permanent account referral code is available in the signed-in dashboard and can be copied to share.") {
        setCopy("publishedReferralSubtitle", site.referralSubtitle);
      }
      const payoutsSection = document.getElementById("section-payouts");
      if (payoutsSection) {
        setNodeCopy(payoutsSection.querySelector("h2"), texts.homePayoutsTitle || site.payoutsTitle);
        setNodeCopy(payoutsSection.querySelector("p:not(.eyebrow)"), texts.homePayoutsSubtitle || site.payoutsSubtitle);
      }
      render(snapshot && snapshot.editorPlans);
    })
    .catch(() => { /* Keep the existing published homepage cards as a safe fallback. */ });
})();
