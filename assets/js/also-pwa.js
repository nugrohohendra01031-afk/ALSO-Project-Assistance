// ALSO Project Assistant: install the app from the browser (Android/Chrome/Edge install prompt; iPhone/iPad hint).
// Any element with data-install-app becomes the "Install app" button; it stays hidden when installing isn't possible
// or the app is already installed. Registers sw.js, which caches nothing (see that file).
(function () {
  var deferred = null;
  var lang = function () { try { return (window.workspaceLanguage || new URLSearchParams(location.search).get("lang")) === "id" ? "id" : "en" } catch (e) { return "en" } };
  // The Android app (android/, a Trusted Web Activity) opens ALSO with ?source=android, and Chrome gives it the referrer
  // android-app://com.alsoengineers.projectassistant/. Remembered for that app window only (sessionStorage), so ALSO in an
  // ordinary Chrome tab is never treated as the app. Read by also-drive.js and index.html (same key) and below.
  try { if (/[?&]source=android(&|$)/.test(location.search) || /^android-app:\/\/com\.alsoengineers\.projectassistant(\/|$)/.test(document.referrer || "")) sessionStorage.setItem("also.androidApp", "1") } catch (e) {}
  var androidApp = function () { try { return sessionStorage.getItem("also.androidApp") === "1" } catch (e) { return false } };
  window.alsoAndroidApp = androidApp;
  var standalone = function () { try { return androidApp() || window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true } catch (e) { return false } };
  var ios = function () { var u = navigator.userAgent || ""; return /iPad|iPhone|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) };
  function buttons() { return Array.prototype.slice.call(document.querySelectorAll("[data-install-app]")) }
  function show(on) { buttons().forEach(function (b) { b.hidden = !on; b.textContent = lang() === "id" ? "Pasang aplikasi" : "Install app" }) }
  function update() { show(!standalone() && (!!deferred || ios())) }
  function hint() {
    var id = lang() === "id";
    alert(id ? "Untuk memasang ALSO di iPhone atau iPad: ketuk tombol Bagikan di Safari, lalu pilih \u201cTambahkan ke Layar Utama\u201d." : "To install ALSO on iPhone or iPad: tap the Share button in Safari, then choose \u201cAdd to Home Screen\u201d.");
  }
  window.alsoInstallApp = function () {
    if (deferred) { var d = deferred; deferred = null; d.prompt(); (d.userChoice || Promise.resolve()).then(update, update); return }
    if (ios()) hint();
  };
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; update() });
  window.addEventListener("appinstalled", function () { deferred = null; update() });
  document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-install-app]"); if (b) { e.preventDefault(); window.alsoInstallApp() } });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", update); else update();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(function (e) { console.warn("ALSO install support:", e) });
})();
