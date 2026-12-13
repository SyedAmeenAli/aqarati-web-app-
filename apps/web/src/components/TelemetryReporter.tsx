'use client';

import { useReportWebVitals } from 'next/web-vitals';
import { useEffect } from 'react';
import { sendTelemetry } from '../platform/telemetry';

type Metric = Parameters<Parameters<typeof useReportWebVitals>[0]>[0];

const reportVital = ({ name, value, rating }: Metric) => sendTelemetry({ kind: 'vital', name, value, rating });

/** Web Vitals and uncaught error types to /_telemetry. Renders nothing. */
export function TelemetryReporter() {
  useReportWebVitals(reportVital);
  useEffect(() => {
    const onError = (event: ErrorEvent) =>
      sendTelemetry({ kind: 'error', name: event.error instanceof Error ? event.error.name : 'Error' });
    window.addEventListener('error', onError);
    return () => window.removeEventListener('error', onError);
  }, []);
  return null;
}
