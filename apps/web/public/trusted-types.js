// Trusted Types default policy (report-only for now, architecture 130.1). The Next.js runtime loads its chunks by
// setting script.src: only this host's /_next/static/ files, the web push service worker at the site root (T329)
// and the script hosts of the CSP pass. Anything else,
// and every HTML or script string, has no policy and is reported to /_telemetry. Loaded first, with the nonce.
(function () {
  'use strict';
  var tt = window.trustedTypes;
  if (!tt || typeof tt.createPolicy !== 'function') return;
  var ALLOWED = [
    { origin: window.location.origin, path: /^\/_next\/static\// },
    { origin: window.location.origin, path: /^\/firebase-messaging-sw\.js$/ },
    { origin: 'https://www.gstatic.com', path: /^\// },
    { origin: 'https://maps.googleapis.com', path: /^\// },
    { origin: 'https://www.google.com', path: /^\/recaptcha\// },
  ];
  try {
    tt.createPolicy('default', {
      createScriptURL: function (value) {
        var url;
        try {
          url = new URL(value, document.baseURI);
        } catch (e) {
          return null;
        }
        for (var i = 0; i < ALLOWED.length; i++) {
          if (url.origin === ALLOWED[i].origin && ALLOWED[i].path.test(url.pathname)) return value;
        }
        return null;
      },
    });
  } catch (e) {
    // A default policy already exists: keep it.
  }
})();
