const express = require('express');
const cors = require('cors');
const { tracingMiddleware, tracer } = require('./tracing-middleware');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(tracingMiddleware); // 使用追踪中间件

// 模拟服务逻辑A
app.post('/api/service-a', async (req, res) => {
    // 使用中间件创建的span作为服务A的span
    const span = req.traceContext.span;
    console.log('span', span)
    // 更新span名称和属性，使其更明确地表示服务A的逻辑
    span.name = 'service_logic_a';
    span.attributes.service = 'Service-A';
    span.attributes.source = req.body.source;

    try {
        console.log(`[服务A] TraceID: ${span.traceId}, ParentSpanID: ${span.parentSpanId}, 来源: ${req.body.source}`);

        // 模拟处理时间
        await new Promise(resolve => setTimeout(resolve, 80));

        // 调用服务逻辑B
        const serviceBResult = await callServiceB(req.traceContext, req.body);

        res.json({
            status: 'service_a_complete',
            traceId: span.traceId,
            source: req.body.source,
            serviceBResult: serviceBResult,
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('服务A错误:', error);
        res.status(500).json({ error: error.message, traceId: span.traceId });
    }
});


// 模拟服务逻辑B
async function callServiceB(traceContext, data) {
    // 创建服务B的span - 关键修复：正确传递父Span信息
    const span = tracer.startSpan('service_logic_b', {
        parentTraceId: traceContext.span.traceId,
        parentSpanId: traceContext.span.spanId, // 这里设置父SpanID为服务A的SpanID
        attributes: {
            service: 'Service-B',
            calledBy: 'Service-A',
            data: JSON.stringify(data)
        }
    });

    try {
        console.log(`[服务B] TraceID: ${span.traceId}, 父Span: ${span.parentSpanId}, 处理数据:`, data);

        // 模拟服务B的处理
        await new Promise(resolve => setTimeout(resolve, 60));

        const result = {
            processed: true,
            steps: ['验证数据', '处理业务', '保存结果'],
            dataReceived: data,
            service: 'B',
            traceId: span.traceId,
            parentSpanId: span.parentSpanId
        };

        tracer.endSpan(span);
        return result;
    } catch (error) {
        span.attributes.error = error.message;
        tracer.endSpan(span);
        throw error;
    }
}

// 模拟API端点
app.get('/api/data', (req, res) => {
    // 模拟一些工作
    setTimeout(() => {
        // 可以在这里调用其他服务，继续传递 traceContext
        res.json({ message: 'Hello from backend!', traceId: req.traceContext.span.traceId });
    }, 100);
});

app.post('/api/process', (req, res) => {
    res.json({ status: 'processed', traceId: req.traceContext.span.traceId });
});

// 获取特定trace的详情
app.get('/api/trace/:traceId', (req, res) => {
    // 这里应该查询数据库，我们简单返回mock数据
    res.json({
        traceId: req.params.traceId,
        spans: [
            { name: 'event_logic_a', traceId: req.params.traceId, duration: 150 },
            { name: 'event_logic_b', traceId: req.params.traceId, duration: 50 },
            { name: 'service_logic_a', traceId: req.params.traceId, duration: 80 },
            { name: 'service_logic_b', traceId: req.params.traceId, duration: 60 }
        ]
    });
});


app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});