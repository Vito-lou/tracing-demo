const express = require('express');
const cors = require('cors');  // 引入cors
const app = express();
const PORT = 3001;

app.use(cors());  // 允许所有跨域请求
app.use(express.json());

// 内存存储trace数据
const traces = new Map();

app.post('/collect', (req, res) => {
    const span = req.body;

    if (!traces.has(span.traceId)) {
        traces.set(span.traceId, []);
    }

    traces.get(span.traceId).push(span);
    console.log(`Span collected for trace: ${span.traceId}`);
    res.status(200).send('OK');
});

app.get('/traces', (req, res) => {
    res.json(Array.from(traces.entries()));
});

// 清空所有trace数据
app.post('/clear', (req, res) => {
    traces.clear();
    console.log('All traces cleared');
    res.json({ message: 'All traces cleared', count: 0 });
});

// 获取统计信息
app.get('/stats', (req, res) => {
    res.json({
        totalTraces: traces.size,
        totalSpans: Array.from(traces.values()).reduce((sum, spans) => sum + spans.length, 0)
    });
});

app.listen(PORT, () => {
    console.log(`Collector running on http://localhost:${PORT}`);
});