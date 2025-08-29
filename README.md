# 🔍 分布式追踪调试系统

这是一个完整的分布式追踪系统演示项目，展示了如何在前后端应用中实现链路追踪，帮助开发者理解和调试复杂的分布式调用链路。

## 📋 项目概述

本项目实现了一个完整的分布式追踪系统 1，包含：

- 🎯 **前端追踪 SDK** - 基于 Zone.js 的异步上下文传播
- 🚀 **后端追踪中间件** - Express.js 中间件自动注入追踪信息
- 📊 **数据收集器** - 集中收集和存储追踪数据
- 🌳 **可视化调试面板** - 树形结构展示调用链路

## 🏗️ 系统架构

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   前端应用       │    │   后端服务       │    │   数据收集器     │
│  (Vue.js)       │    │  (Express.js)   │    │  (Express.js)   │
├─────────────────┤    ├─────────────────┤    ├─────────────────┤
│ • 追踪SDK       │    │ • 追踪中间件     │    │ • 数据存储       │
│ • 异步上下文     │◄──►│ • Span创建      │◄──►│ • API接口       │
│ • HTTP拦截器    │    │ • 上下文传递     │    │ • 数据查询       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         └───────────────────────┼───────────────────────┘
                                 ▼
                    ┌─────────────────┐
                    │   调试面板       │
                    │   (HTML/JS)     │
                    ├─────────────────┤
                    │ • 树形展示       │
                    │ • 实时刷新       │
                    │ • 数据清理       │
                    └─────────────────┘
```

## 🔄 调用链路流程

### 完整调用链：事件 A → 事件 B → 服务 A → 服务 B

```mermaid
sequenceDiagram
    participant User as 用户
    participant EventA as 事件逻辑A
    participant EventB as 事件逻辑B
    participant ServiceA as 服务逻辑A
    participant ServiceB as 服务逻辑B
    participant Collector as 数据收集器

    User->>EventA: 触发测试
    Note over EventA: 创建根Span<br/>traceId: abc123<br/>spanId: span001<br/>parent: null

    EventA->>EventB: 调用事件B
    Note over EventB: 创建子Span<br/>traceId: abc123<br/>spanId: span002<br/>parent: span001

    EventB->>ServiceA: HTTP请求<br/>Header: traceparent=00-abc123-span002-01
    Note over ServiceA: 解析traceparent<br/>创建子Span<br/>traceId: abc123<br/>spanId: span003<br/>parent: span002

    ServiceA->>ServiceB: 内部调用
    Note over ServiceB: 创建子Span<br/>traceId: abc123<br/>spanId: span004<br/>parent: span003

    ServiceB-->>ServiceA: 返回结果
    ServiceA-->>EventB: 返回结果
    EventB-->>EventA: 返回结果
    EventA-->>User: 完成

    EventA->>Collector: 上报Span
    EventB->>Collector: 上报Span
    ServiceA->>Collector: 上报Span
    ServiceB->>Collector: 上报Span
```

## 🧩 核心实现原理

### 1. TraceId 和 SpanId 的生成与传递

#### 前端 (Frontend)

```javascript
// 1. 创建根Span
const span = tracer.startSpan("event_logic_a", {
  logicId: "EL-A",
  component: componentName,
});
// 生成: traceId: "abc123", spanId: "span001", parentSpanId: null

// 2. 异步上下文传播
tracer.withSpan(span, async () => {
  // 在这个上下文中，所有异步操作都能获取到当前span信息
  await eventLogicB(tracer, componentName);
});
```

#### HTTP 请求传递

```javascript
// axios拦截器自动注入traceparent头
config.headers["traceparent"] = `00-${traceId}-${spanId}-01`;
// 格式: 版本-traceId-parentSpanId-标志位
```

#### 后端 (Backend)

```javascript
// 1. 中间件解析traceparent头
const traceparent = req.headers["traceparent"];
const parts = traceparent.split("-");
const parentTraceId = parts[1]; // "abc123"
const parentSpanId = parts[2]; // "span002"

// 2. 创建子Span
const span = tracer.startSpan("service_logic_a", {
  parentTraceId: parentTraceId, // 继承traceId
  parentSpanId: parentSpanId, // 设置父SpanId
});
// 结果: traceId: "abc123", spanId: "span003", parentSpanId: "span002"
```

### 2. 异步上下文传播机制

#### Zone.js 实现 (前端)

```javascript
export class AsyncLocalStorage {
  run(store, callback) {
    const newZone = this.zone.fork({
      name: "TracingZone",
      properties: { store }, // 存储 {traceId, spanId}
    });
    return newZone.run(callback);
  }

  getStore() {
    return Zone.current.get("store"); // 获取当前上下文
  }
}
```

#### 上下文传递流程

```
事件A创建Zone上下文 {traceId: "abc123", spanId: "span001"}
    │
    ├─ 事件B在同一Zone中执行，能获取到父上下文
    │   └─ 创建子Span {traceId: "abc123", spanId: "span002", parent: "span001"}
    │
    └─ HTTP请求在同一Zone中，axios拦截器能获取到当前上下文
        └─ 自动注入 traceparent: "00-abc123-span002-01"
```

### 3. 数据收集与存储

#### Span 数据结构

```javascript
{
    spanId: "span001",           // 当前Span唯一ID
    traceId: "abc123",          // 追踪ID（整个调用链共享）
    parentSpanId: null,         // 父Span ID（根Span为null）
    name: "event_logic_a",      // Span名称
    startTime: 1756362932343,   // 开始时间戳
    endTime: 1756362932551,     // 结束时间戳
    duration: 208,              // 耗时（毫秒）
    attributes: {               // 自定义属性
        logicId: "EL-A",
        component: "测试组件"
    }
}
```

#### 收集器存储格式

```javascript
// Map<traceId, Span[]>
traces = {
    "abc123": [
        { spanId: "span001", name: "event_logic_a", parentSpanId: null, ... },
        { spanId: "span002", name: "event_logic_b", parentSpanId: "span001", ... },
        { spanId: "span003", name: "service_logic_a", parentSpanId: "span002", ... },
        { spanId: "span004", name: "service_logic_b", parentSpanId: "span003", ... }
    ]
}
```

## 🚀 快速开始

### 方式一：一键启动（推荐）

```bash
# 1. 安装根目录依赖和所有子项目依赖
npm run install-all

# 2. 一键启动所有服务
npm run dev
```

这将同时启动：

- 📊 **数据收集器** (http://localhost:3001)
- 🚀 **后端服务** (http://localhost:3000)
- 🎯 **前端应用** (http://localhost:5173)

### 方式二：分别启动

```bash
# 1. 分别安装依赖
cd frontend && npm install
cd ../backend && npm install
cd ../collector && npm install

# 2. 分别启动服务（需要3个终端）
# 终端1：启动数据收集器
cd collector && node simple-collector.js

# 终端2：启动后端服务
cd backend && npm start

# 终端3：启动前端服务
cd frontend && npm run dev
```

### 其他命令

```bash
# 清理所有node_modules
npm run clean

# 重新安装所有依赖
npm run clean && npm run install-all
```

### 3. 运行测试

1. 打开前端页面：http://localhost:5173
2. 点击"测试完整调用链（事件 A→ 事件 B→ 服务 A→ 服务 B）"
3. 打开调试面板：`debug-panel/index.html`
4. 点击"🔄 刷新数据"查看调用链路

## 📊 调试面板功能

### 树形结构展示

- 🌳 按照父子关系展示调用链路
- 🎨 不同层级使用不同颜色区分
- ⏱️ 显示每个节点的耗时信息
- 📋 展示详细的 Span 属性

### 实时监控

- 🔄 支持手动和自动刷新
- 📈 显示统计信息（总 Trace 数、总 Span 数）
- 🗑️ 支持清空历史数据

## 🔧 关键技术点

### 1. 前端异步上下文传播

- 使用 Zone.js 实现异步上下文传播
- axios 拦截器自动注入追踪头
- 支持 Promise、setTimeout 等异步操作

### 2. 后端中间件设计

- Express 中间件自动解析 traceparent 头
- 支持嵌套调用的 Span 创建
- 自动上报到数据收集器

### 3. 分布式追踪标准

- 遵循 W3C Trace Context 标准
- traceparent 头格式：`00-{trace-id}-{parent-id}-{flags}`
- 支持跨服务的追踪信息传递

## 🎯 应用场景

- 🐛 **问题排查**：快速定位分布式系统中的性能瓶颈
- 📈 **性能监控**：监控各个服务的响应时间
- 🔍 **调用链分析**：理解复杂业务流程的执行路径
- 🧪 **测试验证**：验证分布式事务的执行顺序

## 🔍 关键问题解答

### Q: 各个调用节点是如何知道当前属于的 traceId 和 parentSpanId 的？

**A: 通过三种机制实现上下文传递：**

1. **前端内部传递**：使用 Zone.js 的异步上下文

   ```javascript
   // 事件A创建Zone上下文
   tracer.withSpan(spanA, () => {
     // 事件B在同一Zone中，能获取到spanA的信息
     const parentContext = asyncLocalStorage.getStore();
     // parentContext = {traceId: "abc123", spanId: "span001"}
   });
   ```

2. **前后端传递**：通过 HTTP 头传递

   ```javascript
   // 前端axios拦截器自动注入
   headers["traceparent"] = "00-abc123-span002-01";

   // 后端中间件自动解析
   const [version, traceId, parentSpanId, flags] = traceparent.split("-");
   ```

3. **后端内部传递**：通过函数参数传递
   ```javascript
   // 服务A调用服务B时传递traceContext
   await callServiceB(req.traceContext, data);
   ```

### Q: 为什么需要 Zone.js？

**A: 解决 JavaScript 异步上下文丢失问题**

JavaScript 的异步操作（Promise、setTimeout 等）会导致上下文丢失：

```javascript
// 问题：异步操作中无法获取到父上下文
function badExample() {
  const context = getCurrentContext(); // {traceId: "abc123"}

  setTimeout(() => {
    const asyncContext = getCurrentContext(); // undefined ❌
  }, 100);
}

// 解决：Zone.js保持异步上下文
function goodExample() {
  zone.run(() => {
    setTimeout(() => {
      const asyncContext = getCurrentContext(); // {traceId: "abc123"} ✅
    }, 100);
  });
}
```

## 📊 性能考虑

### 1. 内存使用

- 收集器使用 Map 存储，支持自动清理
- 前端 SDK 轻量级，最小化内存占用

### 2. 网络开销

- 异步上报，不阻塞业务逻辑
- 可配置采样率减少数据量

### 3. CPU 开销

- Span 创建和结束操作极轻量
- Zone.js 开销可控，适合开发和测试环境

## 📝 扩展建议

1. **持久化存储**：将追踪数据存储到数据库
2. **采样策略**：实现智能采样减少性能开销
3. **告警机制**：基于追踪数据实现异常告警
4. **性能分析**：添加更多性能指标和分析功能
5. **集成 APM**：与 Jaeger、Zipkin 等专业 APM 系统集成
