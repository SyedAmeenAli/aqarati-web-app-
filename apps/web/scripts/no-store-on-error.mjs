// Loaded before the server (node --import, see package.json start and the Dockerfile): any 5xx answer of the web
// server carries Cache-Control: no-store. proxy.ts sets the public pages' CDN cache header before the page renders;
// Next.js keeps it when that render fails, so without this a CDN or browser could keep an error page.
import { ServerResponse } from 'node:http';

const NO_STORE = 'no-store';
const writeHead = ServerResponse.prototype.writeHead;

/** @param {unknown} headers headers given to writeHead: an object, or a flat [name, value, ...] array */
function noStore(headers) {
  if (Array.isArray(headers)) {
    for (let i = 0; i + 1 < headers.length; i += 2) if (String(headers[i]).toLowerCase() === 'cache-control') headers[i + 1] = NO_STORE;
  } else if (headers && typeof headers === 'object') {
    for (const name of Object.keys(headers)) if (name.toLowerCase() === 'cache-control') headers[name] = NO_STORE;
  }
}

ServerResponse.prototype.writeHead = function patchedWriteHead(statusCode, ...rest) {
  if (Number(statusCode) >= 500) {
    if (!this.headersSent) this.setHeader('Cache-Control', NO_STORE);
    for (const arg of rest) noStore(arg);
  }
  return writeHead.call(this, statusCode, ...rest);
};
