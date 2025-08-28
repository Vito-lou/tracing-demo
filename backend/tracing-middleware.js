// 模拟一个简单的追踪器
class Tracer {
    constructor() {
        this.spans = [];
    }

    startSpan(name, { parentTraceId, parentSpanId, attributes } = {}) {
        const span = {
            spanId: Math.random().toString(36).substr(2, 9),
            traceId: parentTraceId || Math.random().toString(36).substr(2, 9),
            parentSpanId: parentSpanId || null, // 关键：正确设置parentSpanId
            name: name,
            startTime: Date.now(),
            endTime: null,
            duration: null,
            attributes: attributes || {}
        };
        this.spans.push(span);
        return span;
    }

    endSpan(span) {
        span.endTime = Date.now();
        span.duration = span.endTime - span.startTime;
        // 模拟上报到收集器
        console.log('[Backend Span Reported]', JSON.stringify(span, null, 2));
        // 这里实际应该发送到 collector
        fetch('http://localhost:3001/collect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(span)
        }).catch(console.error);
    }
}

const tracer = new Tracer();

function tracingMiddleware(req, res, next) {
    // 1. 从请求头中提取 Trace context
    const traceparent = req.headers['traceparent'];
    let parentTraceId, parentSpanId;

    if (traceparent) {
        // 简单解析 traceparent 格式: 00-<trace-id>-<span-id>-<flags>
        const parts = traceparent.split('-');
        if (parts.length >= 3) {
            parentTraceId = parts[1];
            parentSpanId = parts[2];
            console.log(`[Middleware] 提取Trace信息: traceId=${parentTraceId}, parentSpanId=${parentSpanId}`);
        }
    }

    // 2. 创建服务器端 Span - 关键修复：传递parentSpanId
    const span = tracer.startSpan(`${req.method} ${req.path}`, {
        parentTraceId: parentTraceId,
        parentSpanId: parentSpanId, // 这里正确设置父SpanID
        attributes: {
            httpMethod: req.method,
            httpPath: req.path,
            clientIp: req.ip
        }
    });

    console.log(`[Middleware] 创建Span: ${span.spanId}, 父Span: ${span.parentSpanId}, Trace: ${span.traceId}`);

    // 3. 为当前请求存储 span 上下文
    req.traceContext = { span };

    // 4. 当请求完成时，结束 Span
    res.on('finish', () => {
        tracer.endSpan(span);
    });

    next();
}

module.exports = { tracingMiddleware, tracer };