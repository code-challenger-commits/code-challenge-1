import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';

const DEFAULT_OTLP_TRACES_ENDPOINT = 'http://localhost:4318/v1/traces';

let sdk: NodeSDK | null = null;

function getOtlpTracesEndpoint(): string {
  return process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || DEFAULT_OTLP_TRACES_ENDPOINT;
}

export function initializeTracing(): void {
  const enableTracing = process.env.ENABLE_TRACING !== 'false';

  if (!enableTracing) {
    return;
  }

  const serviceName = process.env.OTEL_SERVICE_NAME || 'product-crud-api';
  const traceExporter = new OTLPTraceExporter({
    url: getOtlpTracesEndpoint(),
  });

  sdk = new NodeSDK({
    serviceName,
    traceExporter,
    instrumentations: [
      getNodeAutoInstrumentations({
        // Customize instrumentation config
        '@opentelemetry/instrumentation-http': {
          enabled: true,
        },
        '@opentelemetry/instrumentation-express': {
          enabled: true,
        },
        '@opentelemetry/instrumentation-pg': {
          enabled: true,
        },
        '@opentelemetry/instrumentation-ioredis': {
          enabled: true,
        },
      }),
    ],
  });

  sdk.start();

  // Graceful shutdown
  process.on('SIGTERM', () => {
    if (sdk) {
      sdk
        .shutdown()
        .then(() => console.log('Tracing terminated'))
        .catch((error) => console.error('Error terminating tracing', error));
    }
  });
}

export function getTracingStatus(): { enabled: boolean; endpoint: string } {
  return {
    enabled: sdk !== null,
    endpoint: getOtlpTracesEndpoint(),
  };
}
