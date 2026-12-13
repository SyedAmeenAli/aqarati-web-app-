// Web push service worker (T329), scope "/". FCM delivers the push (T311: notification { title, body },
// data { reference }, fcmOptions.link); this worker reads it without the Firebase SDK, so it needs no configuration
// and loads no other script. No fetch handler (pages are never intercepted) and no storage: a payload is never kept.
'use strict';

/** The page a push opens: this origin only, no user name or password; anything else opens the notifications page.
 * Same rule as src/features/push/link.ts (one test table checks both). */
function safePushLink(link, origin) {
  var inbox = origin + '/notifications';
  if (typeof link !== 'string' || link === '') return inbox;
  var url;
  try {
    url = new URL(link, origin);
  } catch (error) {
    return inbox;
  }
  if (url.origin !== origin || url.username !== '' || url.password !== '') return inbox;
  return url.href;
}

/** Title, body, link and reference of an FCM web push, or null when it has nothing to show. */
function readPush(data) {
  var payload;
  try {
    payload = data ? data.json() : null;
  } catch (error) {
    return null;
  }
  var notification = payload && payload.notification;
  if (!notification || typeof notification.title !== 'string' || notification.title === '') return null;
  var link = (payload.fcmOptions && payload.fcmOptions.link) || notification.click_action;
  var reference = payload.data && typeof payload.data.reference === 'string' ? payload.data.reference : undefined;
  return {
    title: notification.title,
    body: typeof notification.body === 'string' ? notification.body : '',
    link: safePushLink(link, self.location.origin),
    reference: reference,
  };
}

function windows() {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
}

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

/** How long a visible tab has to confirm it showed the push as a toast before the worker shows it itself. */
var ACK_MS = 1000;

/** Hands the push to a tab; resolves true once the tab confirms (only session pages listen), false otherwise. */
function handOff(client, push) {
  return new Promise(function (resolve) {
    var channel = new MessageChannel();
    var timer = setTimeout(function () {
      channel.port1.close();
      resolve(false);
    }, ACK_MS);
    channel.port1.onmessage = function () {
      clearTimeout(timer);
      channel.port1.close();
      resolve(true);
    };
    client.postMessage({ type: 'aqarati:push', title: push.title, body: push.body, link: push.link }, [channel.port2]);
  });
}

self.addEventListener('push', function (event) {
  var push = readPush(event.data);
  if (!push) return;
  event.waitUntil(
    windows()
      .then(function (list) {
        var visible = list.filter(function (client) {
          return client.visibilityState === 'visible';
        });
        // A visible session page shows a toast and confirms; a public page has no listener and never does.
        return Promise.all(
          visible.map(function (client) {
            return handOff(client, push);
          }),
        );
      })
      .then(function (answers) {
        if (answers.indexOf(true) !== -1) return undefined;
        var options = { body: push.body, data: { link: push.link } };
        if (push.reference) options.tag = push.reference;
        return self.registration.showNotification(push.title, options);
      }),
  );
});

/** A notification's click: a tab already on its page is focused, otherwise the page opens in a new window. */
function openNotification(notification) {
  var target = safePushLink(notification.data && notification.data.link, self.location.origin);
  return windows().then(function (list) {
    var open = list.find(function (client) {
      return client.url === target;
    });
    return open ? open.focus() : self.clients.openWindow(target);
  });
}

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(openNotification(event.notification));
});
