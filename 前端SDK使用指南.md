# 前端追踪 SDK 使用指南

## 1. SDK 架构概览

### 1.1 分层架构

前端追踪 SDK 采用 6 层架构设计：

```
┌─────────────────────────────────────────┐
│           核心API层                      │
│  wrapWithTracing | TracingConfig        │
│  TracingReporter                        │
├─────────────────────────────────────────┤
│           追踪引擎层                     │
│  TraceContext | SpanManager             │
│  IdGenerator                            │
├─────────────────────────────────────────┤
│          异步上下文层                    │
│  AsyncLocalStorage | ContextPropagation │
│  CrossFrameSupport                      │
├─────────────────────────────────────────┤
│          网络拦截层                      │
│  XMLHttpRequestInterceptor | FetchInterceptor │
│  HeaderInjector | ServiceMatcher       │
├─────────────────────────────────────────┤
│          数据处理层                      │
│  SpanCollector | BatchProcessor         │
│  DataValidator                          │
├─────────────────────────────────────────┤
│          上报传输层                      │
│  RealtimeReporter | BatchReporter       │
│  RetryManager                           │
└─────────────────────────────────────────┘
```

### 1.2 核心功能模块

#### 核心 API 层

- **wrapWithTracing**: 唯一对外暴露的函数包装接口
- **TracingConfig**: 配置管理，支持动态配置
- **TracingReporter**: 手动上报接口

#### 追踪引擎层

- **TraceContext**: 维护 traceId/spanId/parentSpanId
- **SpanManager**: Span 生命周期管理
- **IdGenerator**: 生成唯一 ID

#### 异步上下文层

- **AsyncLocalStorage**: Zone.js 封装，解决异步上下文丢失
- **ContextPropagation**: 跨函数调用传递上下文
- **CrossFrameSupport**: 跨 iframe 支持

#### 网络拦截层

- **XMLHttpRequestInterceptor**: 劫持 XMLHttpRequest，拦截所有 HTTP 请求
- **FetchInterceptor**: 劫持 Fetch API，拦截所有 fetch 请求
- **HeaderInjector**: 注入追踪头
- **ServiceMatcher**: 判断哪些服务需要追踪

#### 数据处理层

- **SpanCollector**: 收集 Span 数据
- **BatchProcessor**: 批量处理
- **DataValidator**: 数据验证

#### 上报传输层

- **RealtimeReporter**: 实时上报（错误/慢请求）
- **BatchReporter**: 批量上报（正常请求）
- **RetryManager**: 重试管理

## 2. 快速开始

### 2.1 安装和初始化

```javascript
// 1. 安装SDK
npm install @company/tracing-sdk

// 2. 初始化配置
import { initTracing } from '@company/tracing-sdk';

initTracing({
  collectorEndpoint: 'http://trace-collector:3001/collect',
  samplingRate: 0.1,
  batchSize: 50,
  flushInterval: 5000,
  tracedServices: [
    'http://localhost:3000/api/*',
    'http://service-a/api/*',
    'http://service-b/api/*'
  ]
});
```

### 2.2 基本使用

```javascript
import { wrapWithTracing } from "@company/tracing-sdk";

// 包装业务函数
const tracedEventLogic = wrapWithTracing(
  eventLogic_234234,
  "eventLogic_234234",
  {
    resourceId: "logic_234234",
    component: "Button",
    forceTrace: true,
  }
);

// 执行包装后的函数
const result = await tracedEventLogic({ test: "data" });
```

## 3. 核心接口详解

### 3.1 wrapWithTracing 接口

```javascript
/**
 * 包装函数添加追踪功能
 * @param {Function} originalFunction - 原始函数
 * @param {string} spanName - Span名称
 * @param {Object} options - 配置选项
 * @param {string} options.resourceId - 资源ID（必填）
 * @param {Object} options.attributes - 自定义属性
 * @param {boolean} options.forceTrace - 强制追踪
 * @returns {Function} 包装后的函数
 */
function wrapWithTracing(originalFunction, spanName, options = {})
```

### 3.2 配置管理接口

```javascript
import { TracingConfig } from "@company/tracing-sdk";

// 动态更新采样率
TracingConfig.updateSamplingRate(0.2);

// 添加需要追踪的服务
TracingConfig.addTracedService("http://new-service/api/*");

// 移除追踪服务
TracingConfig.removeTracedService("http://old-service/api/*");

// 更新全局属性
TracingConfig.setGlobalAttribute("environment", "production");
```

### 3.3 手动上报接口

```javascript
import { TracingReporter } from "@company/tracing-sdk";

// 手动上报错误
TracingReporter.reportError(error, {
  resourceId: "manual_error",
  component: "ErrorHandler",
});

// 手动上报自定义事件
TracingReporter.reportEvent("user_action", {
  resourceId: "user_click",
  action: "button_click",
  userId: "user_123",
});
```

## 4. 实际应用场景

### 4.1 页面编辑器集成

```javascript
// 在eventListParser中统一包装
export const eventListParser = (eventLists, context) => {
  return eventLists.map((eventConfig) => {
    return async function actionFn(paramArgs) {
      const { logicId, logicType } = eventConfig.config;
      const businessFunction = getBusinessFunction(logicId);

      // 直接使用wrapWithTracing
      const tracedFunction = wrapWithTracing(businessFunction, logicId, {
        resourceId: eventConfig.resourceId,
        component: eventConfig.component,
        logicType: logicType,
        forceTrace: true,
      });

      return await tracedFunction(paramArgs);
    };
  });
};
```

### 4.2 HTTP 请求自动追踪

```javascript
// SDK通过劫持XMLHttpRequest和Fetch API，拦截所有HTTP请求
// 无论使用axios、fetch、还是原生xhr，都会被自动拦截

initTracing({
  tracedServices: [
    "http://localhost:3000/api/*",
    "http://service-a/api/*",
    "http://service-b/api/*",
  ],
});

// 以下所有请求都会被自动拦截并注入追踪头：

// 1. axios请求（任意实例）
const response1 = await axios.post("/api/service-a", data);

// 2. fetch请求
const response2 = await fetch("/api/service-b", {
  method: "POST",
  body: JSON.stringify(data),
});

// 3. 原生XMLHttpRequest
const xhr = new XMLHttpRequest();
xhr.open("POST", "/api/service-c");
xhr.send(JSON.stringify(data));

// 4. 第三方库的HTTP请求（如果基于xhr或fetch）
const response3 = await someThirdPartyLib.request("/api/service-d");

// SDK自动注入追踪头：
// traceparent: 00-trace_abc123-span_001-01
// x-resource-id: logic_234234
// x-custom-fields: userId=user123,env=prod
```

### 4.3 跨 iframe 场景

```javascript
// 父页面
const tracedFunction = wrapWithTracing(parentFunction, "parentFunction", {
  resourceId: "parent_page",
});

// 子iframe中的函数会自动继承追踪上下文
// SDK通过postMessage自动传递上下文信息
```

## 5. 数据格式说明

### 5.1 Span 数据结构

```javascript
{
  spanId: "span_001",           // 当前Span唯一ID
  traceId: "trace_abc123",      // 追踪ID
  parentSpanId: "span_000",     // 父Span ID
  resourceId: "logic_234234",   // 资源ID
  name: "eventLogic_234234",    // Span名称
  timestamp: 1756362932343,     // 创建时间戳
  attributes: {                 // 业务属性
    component: "Button",
    action: "onClick",
    userId: "user_123"
  }
}
```

### 5.2 HTTP 请求头格式

```javascript
headers: {
  "traceparent": "00-trace_abc123-span_001-01",  // W3C标准格式
  "x-resource-id": "logic_234234",               // 资源ID
  "content-type": "application/json"
}
```

### 5.3 上报数据格式

```javascript
// POST /collect
{
  source: "frontend",
  timestamp: 1756362932343,
  spans: [
    {
      spanId: "span_001",
      traceId: "trace_abc123",
      parentSpanId: "span_000",
      resourceId: "logic_234234",
      name: "eventLogic_234234",
      timestamp: 1756362932343,
      attributes: { ... }
    }
  ]
}
```

## 6. 最佳实践

### 6.1 resourceId 命名规范

- 页面: `page_${pageId}`
- 按钮: `btn_${buttonId}`
- 逻辑: `logic_${logicId}`
- 服务: `service_${serviceId}`

### 6.2 性能优化建议

- 合理设置采样率（生产环境建议 0.1-0.2）
- 使用批量上报减少网络开销
- 避免在高频函数中使用 forceTrace

### 6.3 错误处理

- SDK 内部错误不会影响业务逻辑
- 上报失败会自动重试
- 支持降级模式，SDK 异常时自动禁用追踪

这样的 SDK 设计确保了业务代码的零侵入，同时提供了强大的追踪能力。
