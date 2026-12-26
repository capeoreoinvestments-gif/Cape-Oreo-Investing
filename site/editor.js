(() => {
  "use strict";

  const API_ORIGIN = "https://cape-oreo-backend-3.onrender.com";
  const state = {
    token: "",
    snapshot: null,
    baseline: null,
    importedAt: null,
    dirty: false,
    clickMatches: [],
    defaults: {},
    lockedTextKeys: [
      "homePayoutsTitle", "homePayoutsSubtitle",
      "faqQ1", "faqA1", "faqQ2", "faqA2", "faqQ3", "faqA3", "faqQ4", "faqA4"
    ],
    rendererPinnedTextKeys: ["homePayoutsTitle", "homePayoutsSubtitle"]
  };

  const byId = (id) => document.getElementById(id);
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const stable = (value) => {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === "object") {
      return Object.keys(value).sort().reduce((out, key) => {
        out[key] = stable(value[key]);
        return out;
      }, {});
    }
    return value;
  };
  const same = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function labelFor(key) {
    return String(key).replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/[_-]+/g, " ").replace(/^./, (char) => char.toUpperCase());
  }

  function setStatus(id, text, kind) {
    const node = byId(id);
    node.textContent = text;
    node.className = "status" + (kind ? " " + kind : "");
  }

  function setMessage(text, kind) {
    const node = byId("message");
    node.textContent = text;
    node.className = "notice" + (kind ? " " + kind : "");
  }

  function setDraftDirty(dirty) {
    state.dirty = Boolean(dirty);
    byId("publishButton").disabled = !state.dirty || !state.snapshot || !state.token;
    setStatus("draftStatus", state.dirty ? "Unpublished changes" : "No draft changes", state.dirty ? "warn" : "ok");
    if (state.dirty) setMessage("You have unpublished changes. The public website has not been changed yet.", "warn");
  }

  async function api(path, options) {
    const opts = options || {};
    const headers = { "Accept": "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (state.token) headers["X-Owner-Token"] = state.token;

    let response;
    try {
      response = await fetch(API_ORIGIN + path, {
        method: opts.method || "GET",
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        cache: "no-store",
        signal: opts.signal
      });
    } catch (error) {
      throw new Error("Cannot reach the website backend. Check the connection and try again.");
    }

    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; }
    catch (_) { data = { error: raw.slice(0, 300) || ("HTTP " + response.status) }; }

    if (!response.ok || data.ok === false) {
      if (response.status === 401 && state.token) {
        state.token = "";
        lockEditor("Your owner session expired. Unlock again to continue.");
      }
      throw new Error(data.error || data.message || ("Request failed: HTTP " + response.status));
    }
    return data;
  }

  async function sha256Hex(value) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  const DEPOSIT_ADDRESS_SETTING_KEYS = new Set([
    "wallet", "wallets", "depositwallet", "depositwallets", "depositaddresses",
    "depositaddress", "cryptodepositaddresses", "cryptodepositaddress", "toaddress",
    "walletaddress", "walletaddresses", "receivingaddress", "receivingaddresses",
    "receivingwallet", "receivingwallets", "fystackwallet", "fystackwallets",
    "fystackaddresses", "fystackdepositaddresses", "qrcode", "addresspreview", "addresssource"
  ]);

  function containsDepositAddressSettings(value) {
    if (Array.isArray(value)) return value.some(containsDepositAddressSettings);
    if (!value || typeof value !== "object") return false;
    return Object.entries(value).some(([key, child]) => {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (DEPOSIT_ADDRESS_SETTING_KEYS.has(normalized)) {
        // The current live settings API still emits these two legacy keys as
        // empty arrays. Remove those empty placeholders, but reject any actual
        // wallet/address configuration so no address enters an editor draft.
        return !(["wallets", "depositwallets"].includes(normalized) && Array.isArray(child) && child.length === 0);
      }
      return containsDepositAddressSettings(child);
    });
  }

  function stripEmptyLegacyDepositSettings(value) {
    if (Array.isArray(value)) return value.map(stripEmptyLegacyDepositSettings);
    if (!value || typeof value !== "object") return value;
    return Object.entries(value).reduce((clean, [key, child]) => {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (["wallets", "depositwallets"].includes(normalized) && Array.isArray(child) && child.length === 0) return clean;
      clean[key] = stripEmptyLegacyDepositSettings(child);
      return clean;
    }, {});
  }

  const PLAN_RANGE_DEFAULTS = {
    starter: { min: 1000, max: 4999 },
    growth: { min: 5000, max: 19999 },
    premium: { min: 20000, max: 99999 },
    elite: { min: 100000, max: null }
  };

  const PLAN_PRESENTATION_DEFAULTS = {
    starter: {
      description: "No fixed return promised.",
      features: ["Market information", "Account tools", "Risk disclosures"],
      popular: false
    },
    growth: {
      description: "No fixed return promised.",
      features: ["Market information", "Account-ledger view", "Risk disclosures"],
      popular: false
    },
    premium: {
      description: "No fixed return promised.",
      features: ["Market information", "Account-ledger view", "Risk disclosures"],
      popular: true
    },
    elite: {
      description: "No fixed return promised.",
      features: ["Market information", "Account-ledger view", "Risk disclosures"],
      popular: false
    }
  };

  function isSafePlanReturnWording(value) {
    const wording = String(value || "").trim();
    if (!wording || wording.length > 120 || /\d+(?:\.\d+)?\s*%|\broi\b|\b(?:profit|earnings?|income)\b/i.test(wording)) return false;
    return /\b(?:no|not|never|without)\b[^.]{0,80}\breturns?\b|\breturns?\b[^.]{0,80}\b(?:not|never)\b[^.]{0,50}\b(?:promised|guaranteed|assured|fixed)\b/i.test(wording);
  }

  function hasIncompletePlanRanges(plans) {
    return Array.isArray(plans) && plans.some((plan) => {
      if (!plan || !String(plan.name || "").trim()) return false;
      const fallback = PLAN_PRESENTATION_DEFAULTS[String(plan.name || "").trim().toLowerCase()] || PLAN_PRESENTATION_DEFAULTS.growth;
      const minimum = Number(plan.min);
      const features = Array.isArray(plan.features) ? plan.features : [];
      return !Number.isFinite(minimum) || minimum <= 0 ||
        !isSafePlanReturnWording(plan.roi || plan.target_return) ||
        !String(plan.description || "").trim() || !features.length ||
        typeof plan.popular !== "boolean" || !String(plan.badgeText || "").trim() ||
        !String(plan.buttonText || "").trim() ||
        !fallback.features;
    });
  }

  function completePlanRanges(plans) {
    return (Array.isArray(plans) ? plans : []).map((plan) => {
      const item = Object.assign({}, plan || {});
      const nameKey = String(item.name || "").trim().toLowerCase();
      const rangeFallback = PLAN_RANGE_DEFAULTS[nameKey];
      const presentation = PLAN_PRESENTATION_DEFAULTS[nameKey] || PLAN_PRESENTATION_DEFAULTS.growth;
      const minimum = Number(item.min);
      if (rangeFallback && (!Number.isFinite(minimum) || minimum <= 0)) {
        item.min = rangeFallback.min;
        item.max = rangeFallback.max;
      }
      item.roi = isSafePlanReturnWording(item.roi || item.target_return)
        ? String(item.roi || item.target_return).trim()
        : "No fixed return promised.";
      if (!String(item.description || "").trim()) item.description = presentation.description;
      if (typeof item.features === "string") item.features = item.features.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (!Array.isArray(item.features) || !item.features.length) item.features = presentation.features.slice();
      else item.features = item.features.map((line) => String(line).trim()).filter(Boolean).slice(0, 5);
      if (typeof item.popular !== "boolean") item.popular = presentation.popular;
      if (!String(item.badgeText || "").trim()) item.badgeText = "MOST POPULAR";
      if (!String(item.buttonText || "").trim()) item.buttonText = "Choose {plan} tier →";
      return item;
    });
  }

  function normalizeSnapshot(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new Error("The website did not return a valid settings snapshot.");
    }
    if (containsDepositAddressSettings(input)) {
      throw new Error("Deposit addresses are Fystack-managed secrets and cannot be imported or edited in the Visual Editor.");
    }
    const snapshot = stripEmptyLegacyDepositSettings(clone(input));
    snapshot.site = snapshot.site && typeof snapshot.site === "object" ? snapshot.site : {};
    snapshot.texts = snapshot.texts && typeof snapshot.texts === "object" ? snapshot.texts : {};
    snapshot.faqItems = Array.isArray(snapshot.faqItems) ? snapshot.faqItems : [];
    snapshot.editorPlans = completePlanRanges(snapshot.editorPlans);
    snapshot.editorPayouts = Array.isArray(snapshot.editorPayouts) ? snapshot.editorPayouts : [];
    return snapshot;
  }

  const TEXT_SITE_FIELDS = {
    navLogo: ["siteName"],
    navTagline: ["tagline"],
    homeHeroTitle: ["heroTitle"],
    homeHeroSubtitle: ["heroSubtitle"],
    homeHeroBadge: ["announcement", "heroBadge"],
    homeHeroButton1: ["heroButton1", "heroButtonText"],
    homeHeroButton2: ["heroButton2", "heroButton2Text"],
    homePlansEyebrow: ["plansEyebrow"],
    homePlansTitle: ["plansTitle"],
    homePlansSubtitle: ["plansSubtitle"],
    homePlansCompareText: ["plansCompareText"],
    homeMarketTitle: ["marketTitle"],
    homeMarketSubtitle: ["marketRefreshText"],
    homePayoutsTitle: ["payoutsTitle"],
    homePayoutsSubtitle: ["payoutsSubtitle"],
    homeReferralTitle: ["referralTitle"],
    homeReferralSubtitle: ["referralSubtitle"],
    homeFaqTitle: ["faqTitle"],
    footerAbout: ["footerAbout"],
    footerCopyright: ["copyrightText"],
    dashLiveWarning: ["liveWarningText"]
  };
  const DUPLICATE_SITE_KEYS = new Set(Object.values(TEXT_SITE_FIELDS).flat().concat(["heroStats", "trustItems"]));

  function syncSiteFieldsFromTexts(snapshot) {
    Object.entries(TEXT_SITE_FIELDS).forEach(([textKey, siteKeys]) => {
      if (!Object.prototype.hasOwnProperty.call(snapshot.texts, textKey)) return;
      siteKeys.forEach((siteKey) => { snapshot.site[siteKey] = snapshot.texts[textKey]; });
    });

    snapshot.site.heroStats = [1, 2, 3].map((number, index) => ({
      label: String(snapshot.texts["homeHeroStat" + number + "Label"] || ""),
      value: String(snapshot.texts["homeHeroStat" + number + "Value"] || "")
    }));
    snapshot.site.trustItems = [1, 2, 3, 4].map((number) => ({
      label: String(snapshot.texts["homeTrust" + number + "Label"] || ""),
      value: String(snapshot.texts["homeTrust" + number + "Value"] || "")
    }));
    return snapshot;
  }

  function syncFaqTextFromItems(snapshot) {
    for (let number = 1; number <= 4; number++) {
      snapshot.texts["faqQ" + number] = "";
      snapshot.texts["faqA" + number] = "";
    }
    (snapshot.faqItems || []).slice(0, 4).forEach((item, index) => {
      snapshot.texts["faqQ" + (index + 1)] = String(item && item.q || "");
      snapshot.texts["faqA" + (index + 1)] = String(item && item.a || "");
    });
    return snapshot;
  }

  function createEffectiveSnapshot(input) {
    const hasExplicitFaqItems = Boolean(input && typeof input === "object" && Array.isArray(input.faqItems));
    const snapshot = normalizeSnapshot(input);
    const rawTexts = snapshot.texts;
    snapshot.texts = Object.assign({}, state.defaults, rawTexts || {});

    // When the backend has no explicit FAQ array, the public homepage uses
    // these four built-in defaults. Import them so the editor starts with what
    // visitors actually see rather than an empty FAQ list.
    if (!hasExplicitFaqItems) {
      snapshot.faqItems = [1, 2, 3, 4].map((number) => ({
        q: String(snapshot.texts["faqQ" + number] || ""),
        a: String(snapshot.texts["faqA" + number] || "")
      })).filter((item) => item.q || item.a);
    } else {
      syncFaqTextFromItems(snapshot);
    }

    // Older snapshots stored hero/trust pairs under site arrays. Preserve those
    // current live values when the newer text keys are absent or still empty.
    ["heroStats", "trustItems"].forEach((siteKey) => {
      const count = siteKey === "heroStats" ? 3 : 4;
      const sourceRows = Array.isArray(snapshot.site[siteKey]) ? snapshot.site[siteKey] : [];
      for (let index = 0; index < count; index++) {
        const number = index + 1;
        const row = sourceRows[index] || {};
        const labelKey = (siteKey === "heroStats" ? "homeHeroStat" : "homeTrust") + number + "Label";
        const valueKey = (siteKey === "heroStats" ? "homeHeroStat" : "homeTrust") + number + "Value";
        if (!String(rawTexts[labelKey] || "").trim() && String(row.label || "").trim()) snapshot.texts[labelKey] = String(row.label);
        if (!String(rawTexts[valueKey] || "").trim() && String(row.value || "").trim()) snapshot.texts[valueKey] = String(row.value);
      }
    });

    state.rendererPinnedTextKeys.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(state.defaults, key)) snapshot.texts[key] = state.defaults[key];
    });
    syncFaqTextFromItems(snapshot);
    return syncSiteFieldsFromTexts(snapshot);
  }

  async function unlock() {
    const passcode = byId("ownerPasscode").value;
    if (!passcode) {
      byId("loginMessage").textContent = "Enter your owner passcode.";
      byId("loginMessage").className = "notice warn";
      return;
    }

    byId("unlockButton").disabled = true;
    byId("unlockButton").textContent = "Checking owner access…";
    try {
      const result = await api("/api/owner/verify", {
        method: "POST",
        body: { ownerHash: await sha256Hex(passcode) }
      });
      if (!result || !result.ok || !result.ownerToken) {
        throw new Error(result && (result.error || result.message) || "Owner authentication failed.");
      }
      state.token = result.ownerToken;
      byId("ownerPasscode").value = "";
      byId("loginGate").classList.add("hidden");
      byId("editorApp").classList.remove("hidden");
      setStatus("connectionStatus", "Owner session active", "ok");
      await importLiveSettings();
    } catch (error) {
      state.token = "";
      byId("loginMessage").textContent = error.message;
      byId("loginMessage").className = "notice bad";
      byId("loginGate").classList.remove("hidden");
      byId("editorApp").classList.add("hidden");
    } finally {
      byId("unlockButton").disabled = false;
      byId("unlockButton").textContent = "Unlock and import live settings";
    }
  }

  async function importLiveSettings() {
    if (!state.token) throw new Error("Unlock with your owner passcode first.");
    byId("importButton").disabled = true;
    setStatus("importStatus", "Importing live website…", "warn");
    setMessage("Reading the current public website settings. Nothing is being changed.", "warn");

    try {
      const [result, defaultsResponse] = await Promise.all([
        api("/api/site/settings"),
        fetch("/editor-defaults.json?v=20261225-visual-editor-texts-v1", { cache: "no-store" })
      ]);
      if (!defaultsResponse.ok) throw new Error("The main website text defaults could not be loaded.");
      const defaults = await defaultsResponse.json();
      if (!defaults || typeof defaults !== "object" || Object.keys(defaults).length < 200) {
        throw new Error("The main website text defaults file is incomplete.");
      }
      state.defaults = defaults;
      const rawSnapshot = result.snapshot || result.settings || result;
      const planDefaultsAdded = hasIncompletePlanRanges(rawSnapshot.editorPlans);
      const snapshot = createEffectiveSnapshot(rawSnapshot);
      state.snapshot = snapshot;
      state.baseline = clone(snapshot);
      if (planDefaultsAdded) state.baseline.editorPlans = clone(rawSnapshot.editorPlans || []);
      state.importedAt = new Date();
      renderAll();
      setDraftDirty(planDefaultsAdded);
      setStatus("importStatus", planDefaultsAdded ? "Live settings imported · plans ready" : "Live settings imported", "ok");
      setMessage(planDefaultsAdded
        ? "Imported the current website settings and completed missing plan ranges using the existing homepage tiers. Review the plans, then publish when ready."
        : "Imported the current website settings successfully. Edit a value and publish when ready.", "good");
      byId("metricTexts").textContent = Object.keys(snapshot.texts).length + Object.keys(snapshot.site).length;
      byId("metricPlans").textContent = snapshot.editorPlans.length;
      byId("metricFaqs").textContent = snapshot.faqItems.length;
      byId("rawSnapshot").value = JSON.stringify(snapshot, null, 2);
      byId("previewFrame").src = "/?editorPreview=" + Date.now();
      return snapshot;
    } catch (error) {
      setStatus("importStatus", "Import failed", "bad");
      setMessage(error.message + " The previous draft has been left untouched.", "bad");
      throw error;
    } finally {
      byId("importButton").disabled = !state.token;
    }
  }

  function renderScalarField(path, key, value) {
    const pathAttr = escapeHtml(JSON.stringify(path));
    const title = escapeHtml(labelFor(key));
    const valueType = typeof value;

    if (valueType === "boolean") {
      return '<div class="switch-field"><label for="' + escapeHtml(path.join("-")) + '">' + title +
        '</label><input id="' + escapeHtml(path.join("-")) + '" type="checkbox" data-path="' + pathAttr +
        '" data-value-type="boolean" ' + (value ? "checked" : "") + '></div>';
    }

    const numeric = valueType === "number";
    const text = value == null ? "" : String(value);
    if (text.length > 100 || /subtitle|description|disclaimer|message|copy|content|terms/i.test(key)) {
      return '<div class="field"><label>' + title + '</label><textarea data-path="' + pathAttr +
        '" data-value-type="' + (numeric ? "number" : "string") + '">' + escapeHtml(text) +
        '</textarea></div>';
    }

    return '<div class="field"><label>' + title + '</label><input type="' + (numeric ? "number" : "text") +
      '" ' + (numeric ? 'step="any"' : "") + ' value="' + escapeHtml(text) + '" data-path="' + pathAttr +
      '" data-value-type="' + (numeric ? "number" : "string") + '"></div>';
  }

  function renderObjectFields(containerId, object, prefix, title, description) {
    const container = byId(containerId);
    const entries = Object.entries(object || {});
    let html = '<div class="card"><h2>' + escapeHtml(title) + '</h2><p>' + escapeHtml(description) + '</p>';
    const scalars = entries.filter(([, value]) => value == null || ["string", "number", "boolean"].includes(typeof value));
    const arrays = entries.filter(([, value]) => Array.isArray(value));
    if (scalars.length) {
      html += '<div class="field-grid" style="margin-top:14px">';
      scalars.forEach(([key, value]) => { html += renderScalarField([prefix, key], key, value); });
      html += "</div>";
    }
    arrays.forEach(([key, value]) => {
      if (key === "heroStats") html += renderHeroStats(value, [prefix, key]);
      else html += '<div class="notice" style="margin-top:12px">' + escapeHtml(labelFor(key)) +
        ' is retained in the imported settings. Edit structured rows in its dedicated section when available.</div>';
    });
    const objects = entries.filter(([, value]) => value && typeof value === "object" && !Array.isArray(value));
    objects.forEach(([key]) => {
      html += '<div class="notice" style="margin-top:12px">' + escapeHtml(labelFor(key)) +
        ' is retained unchanged in the imported settings.</div>';
    });
    if (!entries.length) html += '<div class="empty" style="margin-top:12px">No fields returned by the live website for this section.</div>';
    html += "</div>";
    container.innerHTML = html;
  }

  function renderHeroStats(stats, prefix) {
    const rows = Array.isArray(stats) ? stats : [];
    let html = '<div class="card"><h3>Hero statistics</h3><p>These displayed values and labels are imported as a connected pair.</p>';
    rows.forEach((row, index) => {
      html += '<div class="stat"><div class="item-head"><strong>Statistic ' + (index + 1) + '</strong></div>' +
        '<div class="mini-grid">' +
        '<div class="field"><label>Displayed value</label><input data-path="' + escapeHtml(JSON.stringify(prefix.concat([index, "value"]))) +
        '" data-value-type="preserve" value="' + escapeHtml(row && row.value != null ? row.value : "") + '"></div>' +
        '<div class="field"><label>Label</label><input data-path="' + escapeHtml(JSON.stringify(prefix.concat([index, "label"]))) +
        '" data-value-type="preserve" value="' + escapeHtml(row && row.label != null ? row.label : "") + '"></div>' +
        '</div></div>';
    });
    html += "</div>";
    return html;
  }

  function renderPlans() {
    const list = state.snapshot.editorPlans || [];
    const container = byId("plansList");
    if (!list.length) {
      container.innerHTML = '<div class="empty">No homepage plan settings were imported.</div>';
      return;
    }
    container.innerHTML = list.map((plan, index) => {
      const p = plan || {};
      const path = (key) => escapeHtml(JSON.stringify(["editorPlans", index, key]));
      const features = Array.isArray(p.features) ? p.features.join("\n") : "";
      return '<article class="plan">' +
        '<div class="plan-head"><strong>Plan ' + (index + 1) + '</strong><span class="status">Imported</span></div>' +
        '<div class="mini-grid">' +
        '<div class="field"><label>Plan name</label><input data-path="' + path("name") + '" value="' + escapeHtml(p.name || "") + '"></div>' +
        '<div class="field"><label>Minimum amount</label><input type="number" step="any" data-path="' + path("min") + '" data-value-type="number" value="' + escapeHtml(p.min == null ? "" : p.min) + '"></div>' +
        '<div class="field"><label>Maximum amount</label><input type="number" step="any" data-path="' + path("max") + '" data-value-type="nullable-number" value="' + escapeHtml(p.max == null ? "" : p.max) + '"></div>' +
        '<div class="field"><label>Duration</label><input data-path="' + path("duration") + '" value="' + escapeHtml(p.duration || "") + '"></div>' +
        '</div>' +
        '<div class="field" style="margin-top:10px"><label>Return and risk wording</label><textarea data-path="' + path("roi") + '">' + escapeHtml(p.roi || "No fixed return promised.") + '</textarea><small>This must remain clear that returns are not promised or guaranteed.</small></div>' +
        '<div class="field" style="margin-top:10px"><label>Card description</label><textarea data-path="' + path("description") + '">' + escapeHtml(p.description || "") + '</textarea></div>' +
        '<div class="field" style="margin-top:10px"><label>Features (one per line)</label><textarea data-path="' + path("features") + '" data-value-type="lines">' + escapeHtml(features) + '</textarea><small>Enter between 1 and 5 feature lines.</small></div>' +
        '<div class="switch-field" style="margin-top:10px"><label for="plan-popular-' + index + '">Show popular badge</label><input id="plan-popular-' + index + '" type="checkbox" data-path="' + path("popular") + '" data-value-type="boolean" ' + (p.popular ? "checked" : "") + '></div>' +
        '<div class="field" style="margin-top:10px"><label>Popular badge text</label><input data-path="' + path("badgeText") + '" value="' + escapeHtml(p.badgeText || "MOST POPULAR") + '"></div>' +
        '<div class="field" style="margin-top:10px"><label>Choose button text</label><input data-path="' + path("buttonText") + '" value="' + escapeHtml(p.buttonText || "Choose {plan} tier →") + '"><small>Use {plan} where the plan name should appear.</small></div>' +
        '</article>';
    }).join("");
  }

  function renderFaqs() {
    const list = state.snapshot.faqItems || [];
    const container = byId("faqsList");
    if (!list.length) {
      container.innerHTML = '<div class="empty">No FAQ entries yet. Use Add FAQ to create one.</div>';
      return;
    }
    container.innerHTML = list.map((item, index) => {
      const faq = item || {};
      return '<article class="faq">' +
        '<div class="item-head"><strong>Question ' + (index + 1) + '</strong><button type="button" class="btn btn-muted" data-remove-faq="' + index + '" aria-label="Delete question ' + (index + 1) + '">Delete</button></div>' +
        '<div class="field"><label>Question</label><input data-path="' + escapeHtml(JSON.stringify(["faqItems", index, "q"])) + '" value="' + escapeHtml(faq.q || "") + '"></div>' +
        '<div class="field" style="margin-top:10px"><label>Answer</label><textarea data-path="' + escapeHtml(JSON.stringify(["faqItems", index, "a"])) + '">' + escapeHtml(faq.a || "") + '</textarea></div>' +
        '</article>';
    }).join("");
  }

  function renderReadOnlyRecords() {
    const payoutCount = (state.snapshot.editorPayouts || []).length;
    const container = byId("recordsSummary");
    if (!container) return;
    container.textContent = payoutCount + " imported payout records · Deposit addresses are fetched directly from Fystack and are not stored in website settings.";
  }

  function textGroupFor(key) {
    if (/^nav/.test(key)) return "Navigation";
    if (/terms|privacy|risk/i.test(key)) return "Legal and risk information";
    if (/^dash|^account/.test(key)) return "Dashboard";
    if (/^login|^register|^verify|^reset/.test(key)) return "Login and registration";
    if (/^referral/.test(key)) return "Referral";
    if (/^footer|^social|^support|^contact/.test(key)) return "Footer and support";
    if (/^home|^hero|^trust|^plans|^market|^payout|^faq/.test(key)) return "Homepage";
    return "Other website text";
  }

  function renderTextSettings() {
    const groups = {};
    const query = (byId("textSearch") && byId("textSearch").value || "").trim().toLowerCase();
    Object.keys(state.defaults).filter((key) => {
      if (!query) return true;
      const value = state.snapshot.texts[key] == null ? "" : String(state.snapshot.texts[key]);
      return key.toLowerCase().includes(query) || labelFor(key).toLowerCase().includes(query) || value.toLowerCase().includes(query);
    }).forEach((key) => {
      const group = textGroupFor(key);
      if (!groups[group]) groups[group] = [];
      groups[group].push(key);
    });
    const container = byId("textFields");
    container.innerHTML = Object.entries(groups).map(([group, keys]) => {
      let html = '<div class="card"><h2>' + escapeHtml(group) + '</h2><div class="field-grid" style="margin-top:14px">';
      keys.forEach((key) => {
        const value = state.snapshot.texts[key];
        if (state.lockedTextKeys.includes(key)) {
          const note = state.rendererPinnedTextKeys.includes(key)
            ? "Currently fixed by the public page renderer and shown here for reference."
            : "Managed in the dedicated FAQs section so the public question and answer stay in sync.";
          html += '<div class="field"><label>' + escapeHtml(labelFor(key)) + '</label><input readonly value="' +
            escapeHtml(value) + '"><small>' + note + '</small></div>';
        } else {
          html += renderScalarField(["texts", key], key, value);
        }
      });
      return html + '</div></div>';
    }).join("");
  }

  function renderAll() {
    const uniqueSiteFields = Object.fromEntries(Object.entries(state.snapshot.site || {}).filter(([key]) => !DUPLICATE_SITE_KEYS.has(key)));
    renderObjectFields("siteFields", uniqueSiteFields, "site", "Site-wide settings", "Unique site settings that are not already represented by a linked text or homepage field.");
    renderTextSettings();
    renderPlans();
    renderFaqs();
    renderReadOnlyRecords();
  }

  function getPath(root, path) {
    return path.reduce((value, part) => value == null ? undefined : value[part], root);
  }

  function setPath(root, path, value) {
    if (!path.length) return;
    let target = root;
    for (let index = 0; index < path.length - 1; index++) {
      if (target[path[index]] == null || typeof target[path[index]] !== "object") return;
      target = target[path[index]];
    }
    target[path[path.length - 1]] = value;
  }

  function updateControl(control) {
    if (!control.matches("[data-path]") || !state.snapshot) return;
    const path = JSON.parse(control.dataset.path);
    const type = control.dataset.valueType || "string";
    let value;
    if (control.type === "checkbox") value = control.checked;
    else if (type === "number") {
      value = control.value === "" ? 0 : Number(control.value);
      if (!Number.isFinite(value)) {
        control.setCustomValidity("Enter a valid number.");
        control.reportValidity();
        return;
      }
      control.setCustomValidity("");
    } else if (type === "nullable-number") {
      value = control.value === "" ? null : Number(control.value);
      if (value !== null && !Number.isFinite(value)) return;
    } else if (type === "preserve") {
      const original = getPath(state.snapshot, path);
      value = typeof original === "number" ? Number(control.value) : control.value;
      if (typeof value === "number" && !Number.isFinite(value)) return;
    } else if (type === "lines") {
      value = control.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    } else value = control.value;
    setPath(state.snapshot, path, value);
    if (path[0] === "faqItems") syncFaqTextFromItems(state.snapshot);
    if (path[0] === "texts" || (path[0] === "site" && (path[1] === "heroStats" || path[1] === "trustItems"))) {
      syncSiteFieldsFromTexts(state.snapshot);
    }
    byId("rawSnapshot").value = JSON.stringify(state.snapshot, null, 2);
    setDraftDirty(!same(state.snapshot, state.baseline));
  }

  function findValueMatches(root, value, path, matches) {
    if (matches.length >= 40 || root == null) return;
    if (path.length === 2 && path[0] === "site" && DUPLICATE_SITE_KEYS.has(path[1])) return;
    if (typeof root === "string" || typeof root === "number") {
      if (path.length === 2 && path[0] === "texts" && state.lockedTextKeys.includes(path[1])) return;
      if (String(root).trim() === value.trim()) matches.push({ path: path.slice(), value: root });
      return;
    }
    if (Array.isArray(root)) {
      root.forEach((child, index) => findValueMatches(child, value, path.concat(index), matches));
      return;
    }
    if (typeof root === "object") {
      Object.keys(root).forEach((key) => {
        if (key !== "savedAt") findValueMatches(root[key], value, path.concat(key), matches);
      });
    }
  }

  function pathLabel(path) {
    return path.map((part) => typeof part === "number" ? "Item " + (part + 1) : labelFor(part)).join(" → ");
  }

  function receivePreviewClick(event) {
    const frame = byId("previewFrame");
    if (!state.snapshot || event.origin !== window.location.origin || event.source !== frame.contentWindow ||
        !event.data || event.data.type !== "CAPE_OREO_TEXT_CLICK") return;
    const text = String(event.data.text || "").trim();
    byId("clickedText").value = text;
    byId("replacementText").value = text;
    state.clickMatches = [];
    findValueMatches(state.snapshot, text, [], state.clickMatches);
    const select = byId("matchedField");
    select.innerHTML = '<option value="">Choose the matching imported setting…</option>' +
      state.clickMatches.map((match, index) => '<option value="' + index + '">' + escapeHtml(pathLabel(match.path)) + '</option>').join("");
    if (state.clickMatches.length === 1) select.value = "0";
    byId("applyClickButton").disabled = state.clickMatches.length === 0;
    byId("clickHelp").textContent = state.clickMatches.length
      ? state.clickMatches.length + " exact matching setting(s) found. Select the correct field, enter the replacement, and apply it to the draft."
      : "No exact match was found in imported site settings. This text is not editable through the current settings model.";
    showView("click");
  }

  function applyClickEdit() {
    const selected = byId("matchedField").value;
    const match = selected === "" ? null : state.clickMatches[Number(selected)];
    const replacement = byId("replacementText").value;
    if (!match) {
      setMessage("Select a matching imported setting first.", "warn");
      return;
    }
    if (!replacement.trim()) {
      setMessage("Enter the replacement text first.", "warn");
      return;
    }
    let nextValue = replacement;
    if (typeof match.value === "number") {
      nextValue = Number(replacement);
      if (!Number.isFinite(nextValue)) {
        setMessage("The selected setting is numeric. Enter a valid number.", "warn");
        return;
      }
    }
    setPath(state.snapshot, match.path, nextValue);
    if (match.path[0] === "faqItems") syncFaqTextFromItems(state.snapshot);
    if (match.path[0] === "texts") syncSiteFieldsFromTexts(state.snapshot);
    renderAll();
    byId("rawSnapshot").value = JSON.stringify(state.snapshot, null, 2);
    setDraftDirty(!same(state.snapshot, state.baseline));
    setMessage("Updated " + pathLabel(match.path) + " in the draft. Publish to update the website.", "good");
  }

  function showView(name) {
    const names = ["overview", "content", "plans", "faqs", "click", "advanced"];
    names.forEach((view) => byId("view-" + view).classList.toggle("hidden", view !== name));
    document.querySelectorAll("#editorNav [data-view]").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
    const titles = {
      overview: ["Overview", "Import the values the live website currently uses, then edit and publish selected settings."],
      content: ["Texts & numbers", "Edit imported text fields and numeric website settings."],
      plans: ["Plans", "Edit the homepage plan values imported from the live settings."],
      faqs: ["FAQs", "Edit the question and answer records used by the website."],
      click: ["Click to edit", "Select live website text and map it back to its imported setting."],
      advanced: ["Advanced data", "Inspect and edit the full imported website settings snapshot."]
    };
    byId("viewTitle").textContent = titles[name][0];
    byId("viewDescription").textContent = titles[name][1];
  }

  async function publishChanges() {
    if (!state.token || !state.snapshot || !state.importedAt) {
      setMessage("Unlock and import the live site settings before publishing.", "warn");
      return;
    }
    if (!state.dirty) {
      setMessage("There are no draft changes to publish.", "warn");
      return;
    }

    const invalidPlan = (state.snapshot.editorPlans || []).findIndex((plan) => {
      const item = plan || {};
      const minimum = Number(item.min);
      const maximum = item.max == null || item.max === "" ? null : Number(item.max);
      const features = Array.isArray(item.features) ? item.features : [];
      return !String(item.name || "").trim() || !Number.isFinite(minimum) || minimum <= 0 ||
        (maximum !== null && (!Number.isFinite(maximum) || maximum <= minimum)) ||
        !isSafePlanReturnWording(item.roi || item.target_return) ||
        features.length < 1 || features.length > 5 ||
        !String(item.description || "").trim() ||
        !String(item.badgeText || "").trim() || String(item.badgeText).length > 32 ||
        !String(item.buttonText || "").trim() || String(item.buttonText).length > 60;
    });
    if (invalidPlan >= 0) {
      setMessage("Plan " + (invalidPlan + 1) + " needs valid amounts, complete card text and features, and a clear no-return-promise disclosure.", "warn");
      showView("plans");
      return;
    }

    byId("publishButton").disabled = true;
    byId("publishButton").textContent = "Publishing…";
    try {
      const result = await api("/api/editor/publish", {
        method: "POST",
        body: {
          snapshot: state.snapshot,
          note: "Published from the 1investor Visual Editor"
        }
      });
      if (!result || result.ok !== true) {
        throw new Error(result && (result.error || result.message) || "The backend did not confirm the publish.");
      }

      const readBack = await api("/api/site/settings");
      const liveSnapshot = createEffectiveSnapshot(readBack.snapshot || readBack.settings || readBack);
      const compareKeys = Object.keys(state.snapshot).filter((key) => key !== "savedAt");
      const mismatches = compareKeys.filter((key) => !same(state.snapshot[key], liveSnapshot[key]));
      if (mismatches.length) {
        setStatus("importStatus", "Read-back mismatch", "bad");
        setMessage("The backend accepted the publish request, but the public website read-back differs in: " + mismatches.join(", ") + ". Do not assume all changes are live. Import again and inspect the differences.", "bad");
        return;
      }

      state.snapshot = liveSnapshot;
      state.baseline = clone(liveSnapshot);
      byId("rawSnapshot").value = JSON.stringify(liveSnapshot, null, 2);
      setDraftDirty(false);
      setStatus("importStatus", "Published and verified", "ok");
      setMessage("Published successfully. The live website settings were read back and match the edited values.", "good");
      if (result.version != null) byId("previewStatus").textContent = "Published v" + result.version;
      byId("previewFrame").src = "/?editorPreview=" + Date.now();
      renderAll();
    } catch (error) {
      setMessage("Publish was not fully verified: " + error.message + ". Reload the live settings before retrying.", "bad");
    } finally {
      byId("publishButton").textContent = "Publish changes";
      byId("publishButton").disabled = !state.dirty;
    }
  }

  function applyRawSnapshot() {
    try {
      const parsed = JSON.parse(byId("rawSnapshot").value);
      state.snapshot = createEffectiveSnapshot(parsed);
      renderAll();
      byId("rawSnapshot").value = JSON.stringify(state.snapshot, null, 2);
      setDraftDirty(!same(state.snapshot, state.baseline));
      setMessage("JSON applied to the local draft. It has not been published.", "good");
    } catch (error) {
      setMessage("Invalid settings JSON: " + error.message + ". The existing draft was not changed.", "bad");
    }
  }

  function addPlan() {
    state.snapshot.editorPlans.push({ name: "New plan", min: 0, max: null, duration: "", roi: "No fixed return promised" });
    renderPlans();
    byId("rawSnapshot").value = JSON.stringify(state.snapshot, null, 2);
    setDraftDirty(true);
  }

  function addFaq() {
    state.snapshot.faqItems.push({ q: "", a: "" });
    syncFaqTextFromItems(state.snapshot);
    renderFaqs();
    byId("rawSnapshot").value = JSON.stringify(state.snapshot, null, 2);
    setDraftDirty(true);
  }

  function removeFaq(index) {
    const items = state.snapshot && state.snapshot.faqItems;
    if (!Array.isArray(items) || !Number.isInteger(index) || index < 0 || index >= items.length) return;
    items.splice(index, 1);
    syncFaqTextFromItems(state.snapshot);
    renderFaqs();
    byId("rawSnapshot").value = JSON.stringify(state.snapshot, null, 2);
    setDraftDirty(true);
  }

  function lockEditor(message) {
    state.token = "";
    byId("loginGate").classList.remove("hidden");
    byId("editorApp").classList.add("hidden");
    setStatus("connectionStatus", "Locked", "bad");
    if (message) {
      byId("loginMessage").textContent = message;
      byId("loginMessage").className = "notice bad";
    }
  }

  function bindEvents() {
    byId("unlockButton").addEventListener("click", unlock);
    byId("ownerPasscode").addEventListener("keydown", (event) => {
      if (event.key === "Enter") unlock();
    });
    byId("importButton").addEventListener("click", async () => {
      if (state.dirty && !window.confirm("Discard your unpublished changes and import the latest live website settings?")) return;
      await importLiveSettings();
    });
    byId("publishButton").addEventListener("click", publishChanges);
    byId("editorNav").addEventListener("click", (event) => {
      const button = event.target.closest("[data-view]");
      if (button) showView(button.dataset.view);
    });
    document.addEventListener("input", (event) => {
      if (event.target.matches("[data-path]") && event.target.type !== "checkbox") updateControl(event.target);
    });
    document.addEventListener("change", (event) => {
      if (event.target.matches("[data-path]") && event.target.type === "checkbox") updateControl(event.target);
    });
    byId("addPlanButton").addEventListener("click", addPlan);
    byId("addFaqButton").addEventListener("click", addFaq);
    byId("faqsList").addEventListener("click", (event) => {
      const button = event.target.closest && event.target.closest("[data-remove-faq]");
      if (button) removeFaq(Number(button.dataset.removeFaq));
    });
    byId("textSearch").addEventListener("input", renderTextSettings);
    byId("enableClickButton").addEventListener("click", () => {
      const frame = byId("previewFrame");
      try {
        frame.contentWindow.postMessage({ type: "CAPE_OREO_ENABLE_CLICK_EDIT" }, window.location.origin);
        setMessage("Selection enabled. Click an editable text value in the live preview.", "good");
      } catch (error) {
        setMessage("The preview could not enable selection. Reload it and try again.", "bad");
      }
    });
    byId("disableClickButton").addEventListener("click", () => {
      const frame = byId("previewFrame");
      frame.contentWindow.postMessage({ type: "CAPE_OREO_DISABLE_CLICK_EDIT" }, window.location.origin);
      setMessage("Click selection disabled.", "good");
    });
    byId("applyClickButton").addEventListener("click", applyClickEdit);
    byId("applyRawButton").addEventListener("click", applyRawSnapshot);
    byId("formatRawButton").addEventListener("click", () => {
      try { byId("rawSnapshot").value = JSON.stringify(JSON.parse(byId("rawSnapshot").value), null, 2); }
      catch (error) { setMessage("The JSON is not valid: " + error.message, "bad"); }
    });
    byId("reloadPreviewButton").addEventListener("click", () => {
      byId("previewFrame").src = "/?editorPreview=" + Date.now();
    });
    byId("importButton").disabled = true;
    byId("publishButton").disabled = true;
    window.addEventListener("message", receivePreviewClick);
  }

  function checkBackend() {
    fetch(API_ORIGIN + "/api/health", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("HTTP " + response.status);
        setStatus("connectionStatus", "Backend reachable", "ok");
      })
      .catch(() => setStatus("connectionStatus", "Backend unavailable", "bad"));
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    checkBackend();
    showView("overview");
  });
})();