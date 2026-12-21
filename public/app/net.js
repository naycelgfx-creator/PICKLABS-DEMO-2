// When a public sports-data request is blocked by the browser (the source left out its cross-site
// permission header), ask the PickLabs relay for the same address instead. Other requests are untouched.
(function () {
  "use strict";
  if (window.__plNet) return;
  window.__plNet = true;
  var HOSTS = /^https:\/\/(site\.api\.espn\.com|site\.web\.api\.espn\.com|sports\.core\.api\.espn\.com|fantasy\.premierleague\.com)\//;
  var orig = window.fetch.bind(window);
  // Address groups known to leave out the cross-site header go to the relay first, so the browser doesn't log an
  // error for each one. Any other group that fails once is remembered for the rest of the visit.
  var relayFirst = { "site.web.api.espn.com/apis/site/v2": true, "fantasy.premierleague.com/api/bootstrap-static": true };
  try { var savedFirst = JSON.parse(sessionStorage.getItem("pl.relayFirst") || "{}"); for (var k in savedFirst) relayFirst[k] = true; } catch (e) { /* storage blocked: use the built-in list */ }
  function group(url) { var m = /^https:\/\/([^/]+)\/([^/?]+)\/?([^/?]*)\/?([^/?]*)/.exec(url); return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join("/") : url; }
  function relay(url, init) {
    var opts = { method: "GET", headers: { accept: "application/json" } };
    if (init && init.signal) opts.signal = init.signal;
    return orig("/api/espn?u=" + encodeURIComponent(url), opts);
  }
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : input && input.url;
    var method = (init && init.method) || (input && input.method) || "GET";
    if (!url || !HOSTS.test(url) || String(method).toUpperCase() !== "GET") return orig(input, init);
    var key = group(url);
    if (relayFirst[key]) return relay(url, init);
    return orig(input, init).catch(function (err) {
      if (init && init.signal && init.signal.aborted) throw err;
      relayFirst[key] = true;
      try { var all = JSON.parse(sessionStorage.getItem("pl.relayFirst") || "{}"); all[key] = true; sessionStorage.setItem("pl.relayFirst", JSON.stringify(all)); } catch (e) { /* storage blocked */ }
      return relay(url, init).then(function (r) { if (!r.ok && r.status !== 404) throw err; return r; });
    });
  };
})();
