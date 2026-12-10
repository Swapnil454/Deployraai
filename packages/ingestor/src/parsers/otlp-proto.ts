import protobuf from 'protobufjs';

// Programmatic OTLP v1 Trace + Metrics protobuf schema matching standard
// opentelemetry/proto/{collector,trace,metrics,common,resource}/v1/*.proto
const root = new protobuf.Root();

const AnyValue = new protobuf.Type('AnyValue')
  .add(new protobuf.Field('stringValue', 1, 'string', 'optional'))
  .add(new protobuf.Field('boolValue', 2, 'bool', 'optional'))
  .add(new protobuf.Field('intValue', 3, 'int64', 'optional'))
  .add(new protobuf.Field('doubleValue', 4, 'double', 'optional'))
  .add(new protobuf.Field('bytesValue', 7, 'bytes', 'optional'));

const KeyValue = new protobuf.Type('KeyValue')
  .add(new protobuf.Field('key', 1, 'string'))
  .add(new protobuf.Field('value', 2, 'AnyValue'));

const Resource = new protobuf.Type('Resource')
  .add(new protobuf.Field('attributes', 1, 'KeyValue', 'repeated'));

const InstrumentationScope = new protobuf.Type('InstrumentationScope')
  .add(new protobuf.Field('name', 1, 'string'))
  .add(new protobuf.Field('version', 2, 'string'));

const Status = new protobuf.Type('Status')
  .add(new protobuf.Field('message', 2, 'string'))
  .add(new protobuf.Field('code', 3, 'int32'));

const SpanEvent = new protobuf.Type('SpanEvent')
  .add(new protobuf.Field('timeUnixNano', 1, 'fixed64'))
  .add(new protobuf.Field('name', 2, 'string'))
  .add(new protobuf.Field('attributes', 3, 'KeyValue', 'repeated'));

const Span = new protobuf.Type('Span')
  .add(new protobuf.Field('traceId', 1, 'bytes'))
  .add(new protobuf.Field('spanId', 2, 'bytes'))
  .add(new protobuf.Field('traceState', 3, 'string'))
  .add(new protobuf.Field('parentSpanId', 4, 'bytes'))
  .add(new protobuf.Field('name', 5, 'string'))
  .add(new protobuf.Field('kind', 6, 'int32'))
  .add(new protobuf.Field('startTimeUnixNano', 7, 'fixed64'))
  .add(new protobuf.Field('endTimeUnixNano', 8, 'fixed64'))
  .add(new protobuf.Field('attributes', 9, 'KeyValue', 'repeated'))
  .add(new protobuf.Field('events', 11, 'SpanEvent', 'repeated'))
  .add(new protobuf.Field('status', 15, 'Status'));

const ScopeSpans = new protobuf.Type('ScopeSpans')
  .add(new protobuf.Field('scope', 1, 'InstrumentationScope'))
  .add(new protobuf.Field('spans', 2, 'Span', 'repeated'));

const ResourceSpans = new protobuf.Type('ResourceSpans')
  .add(new protobuf.Field('resource', 1, 'Resource'))
  .add(new protobuf.Field('scopeSpans', 2, 'ScopeSpans', 'repeated'));

const ExportTraceServiceRequest = new protobuf.Type('ExportTraceServiceRequest')
  .add(new protobuf.Field('resourceSpans', 1, 'ResourceSpans', 'repeated'));

const NumberDataPoint = new protobuf.Type('NumberDataPoint')
  .add(new protobuf.Field('startTimeUnixNano', 2, 'fixed64'))
  .add(new protobuf.Field('timeUnixNano', 3, 'fixed64'))
  .add(new protobuf.Field('asDouble', 4, 'double', 'optional'))
  .add(new protobuf.Field('asInt', 6, 'sfixed64', 'optional'))
  .add(new protobuf.Field('attributes', 7, 'KeyValue', 'repeated'));

const Gauge = new protobuf.Type('Gauge')
  .add(new protobuf.Field('dataPoints', 1, 'NumberDataPoint', 'repeated'));

const Sum = new protobuf.Type('Sum')
  .add(new protobuf.Field('dataPoints', 1, 'NumberDataPoint', 'repeated'));

const Metric = new protobuf.Type('Metric')
  .add(new protobuf.Field('name', 1, 'string'))
  .add(new protobuf.Field('description', 2, 'string'))
  .add(new protobuf.Field('unit', 3, 'string'))
  .add(new protobuf.Field('gauge', 5, 'Gauge', 'optional'))
  .add(new protobuf.Field('sum', 7, 'Sum', 'optional'));

const ScopeMetrics = new protobuf.Type('ScopeMetrics')
  .add(new protobuf.Field('scope', 1, 'InstrumentationScope'))
  .add(new protobuf.Field('metrics', 2, 'Metric', 'repeated'));

const ResourceMetrics = new protobuf.Type('ResourceMetrics')
  .add(new protobuf.Field('resource', 1, 'Resource'))
  .add(new protobuf.Field('scopeMetrics', 2, 'ScopeMetrics', 'repeated'));

const ExportMetricsServiceRequest = new protobuf.Type('ExportMetricsServiceRequest')
  .add(new protobuf.Field('resourceMetrics', 1, 'ResourceMetrics', 'repeated'));

for (const t of [
  AnyValue,
  KeyValue,
  Resource,
  InstrumentationScope,
  Status,
  SpanEvent,
  Span,
  ScopeSpans,
  ResourceSpans,
  ExportTraceServiceRequest,
  NumberDataPoint,
  Gauge,
  Sum,
  Metric,
  ScopeMetrics,
  ResourceMetrics,
  ExportMetricsServiceRequest,
]) {
  root.add(t);
}

function bytesToHex(val: any): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Uint8Array || Buffer.isBuffer(val)) {
    return Buffer.from(val).toString('hex');
  }
  return String(val);
}

export function decodeOTLPTracesBuffer(buf: Buffer): any {
  const msg = ExportTraceServiceRequest.decode(buf);
  const obj = ExportTraceServiceRequest.toObject(msg, {
    longs: String,
    enums: Number,
    defaults: false,
  }) as any;

  if (Array.isArray(obj.resourceSpans)) {
    for (const rs of obj.resourceSpans) {
      for (const ss of rs.scopeSpans || []) {
        for (const sp of ss.spans || []) {
          sp.traceId = bytesToHex(sp.traceId);
          sp.spanId = bytesToHex(sp.spanId);
          sp.parentSpanId = bytesToHex(sp.parentSpanId);
        }
      }
    }
  }
  return obj;
}

export function decodeOTLPMetricsBuffer(buf: Buffer): any {
  const msg = ExportMetricsServiceRequest.decode(buf);
  return ExportMetricsServiceRequest.toObject(msg, {
    longs: String,
    enums: Number,
    defaults: false,
  });
}
