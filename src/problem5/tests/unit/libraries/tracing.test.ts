import { getTracingStatus, initializeTracing } from '../../../src/libraries/observability/tracing';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';

jest.mock('@opentelemetry/sdk-node', () => ({
  NodeSDK: jest.fn().mockImplementation(() => ({
    start: jest.fn(),
    shutdown: jest.fn().mockResolvedValue(undefined),
  })),
}));

jest.mock('@opentelemetry/auto-instrumentations-node', () => ({
  getNodeAutoInstrumentations: jest.fn().mockReturnValue([]),
}));

jest.mock('@opentelemetry/exporter-trace-otlp-http', () => ({
  OTLPTraceExporter: jest.fn(),
}));

describe('tracing', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.ENABLE_TRACING;
    delete process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('getTracingStatus should report disabled when tracing was not initialized', () => {
    const status = getTracingStatus();

    expect(status.enabled).toBe(false);
    expect(status.endpoint).toBe('http://localhost:4318/v1/traces');
  });

  it('initializeTracing should skip when ENABLE_TRACING is false', () => {
    process.env.ENABLE_TRACING = 'false';

    initializeTracing();

    expect(getTracingStatus().enabled).toBe(false);
  });

  it('initializeTracing should start SDK when tracing is enabled', () => {
    process.env.ENABLE_TRACING = 'true';
    process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = 'http://jaeger:4318/v1/traces';

    initializeTracing();

    expect(getTracingStatus().enabled).toBe(true);
    expect(getTracingStatus().endpoint).toBe('http://jaeger:4318/v1/traces');
    expect(getNodeAutoInstrumentations).toHaveBeenCalledWith({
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
    });
  });
});
