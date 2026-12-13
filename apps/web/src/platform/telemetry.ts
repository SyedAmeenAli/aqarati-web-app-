/** Sends one event to /_telemetry with the page path only (never the query). Failures are ignored. */
export function sendTelemetry(event: { kind: 'vital' | 'error'; name: string; value?: number; rating?: string }): void {
  const body = JSON.stringify({ ...event, path: window.location.pathname });
  if (navigator.sendBeacon?.('/_telemetry', new Blob([body], { type: 'application/json' }))) return;
  fetch('/_telemetry', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(
    () => undefined,
  );
}
