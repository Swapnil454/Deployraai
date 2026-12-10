import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { getConfig } from './config';

// Creates the exporter that sends spans to YOUR ingestor,
// not to any public OTEL endpoint.
export function createExporter() {
  const config = getConfig();

  return new OTLPTraceExporter({
    url: `${config.collectorUrl}/v1/traces`,
    headers: {
      // Bearer token or raw project ID scoped to this project — validated by ingestor
      'Authorization': `Bearer ${config.token}`,
      'x-tracepilot-project-id': config.projectId || config.token,
      'X-YourPlatform-Project': config.projectId,
      'X-YourPlatform-Deploy': config.deployId,
      'Content-Type': 'application/json',
    },
    // Send spans in small batches, quickly — don't wait
    timeoutMillis: 5000,
  });
}

export function createMetricExporter() {
  const config = getConfig();

  return new OTLPMetricExporter({
    url: `${config.collectorUrl}/v1/metrics`,
    headers: {
      'Authorization': `Bearer ${config.token}`,
      'x-tracepilot-project-id': config.projectId || config.token,
      'X-YourPlatform-Project': config.projectId,
      'X-YourPlatform-Deploy': config.deployId,
      'Content-Type': 'application/json',
    },
    timeoutMillis: 5000,
  });
}
