// When a public sports-data request is blocked by the browser (the source left out its cross-site
// permission header), ask the PickLabs relay for the same address instead. Other requests are untouched.
(function () {
  "use strict";
  if (window.__plNet) return;
  window.__plNet = true;
  var HOSTS = /^https:\/\/(site\.api\.espn\.com|site\.web\.api\.espn\.com|sports\.core\.api\.espn\.com|fantasy\.premierleague\.com)\//;
  var orig = window.fetch.bind(window);
  var relayFirst = {};
  function relay(url, init) {
    var opts = { method: "GET", headers: { accept: "application/json" } };
    if (init && init.signal) opts.signal = init.signal;
    return orig("/api/espn?u=" + encodeURIComponent(url), opts);
  }
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : input && input.url;
    var method = (init && init.method) || (input && input.method) || "GET";
    if (!url || !HOSTS.test(url) || String(method).toUpperCase() !== "GET") return orig(input, init);
    var key = url.split("?")[0];
    if (relayFirst[key]) return relay(url, init);
    return orig(input, init).catch(function (err) {
      if (init && init.signal && init.signal.aborted) throw err;
      relayFirst[key] = true;
      return relay(url, init).then(function (r) { if (!r.ok && r.status !== 404) throw err; return r; });
    });
  };
})();
