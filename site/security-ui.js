/* Security-only UI wiring. Keep executable behavior out of inline HTML attributes. */
try { localStorage.removeItem("cape-oreo-owner-passcode"); } catch (_) {}

const reload = document.getElementById("co-reload");
if (reload) reload.addEventListener("click", () => window.location.reload());

const closeError = document.getElementById("co-error-close");
if (closeError) {
  closeError.addEventListener("click", () => {
    const banner = document.getElementById("co-error");
    if (banner) banner.classList.remove("visible");
  });
}

try { window.CO_CLEAR_PRIVATE_CACHE?.(); } catch (_) {}
