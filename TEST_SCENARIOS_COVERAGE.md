# 🧪 测试场景覆盖分析

## 📊 当前测试场景完整覆盖

### ✅ 已覆盖的场景

#### 1. **基础调用场景**
- **简单点击（纯前端）** - 测试前端内部调用
- **调用API（前后端链路）** - 测试前后端基础通信
- **查看Trace数据** - 测试数据收集和展示

#### 2. **并发场景**
- **模拟多组件并发运行同一逻辑** - 测试并发执行
- **模拟多组件并发运行API调用** - 测试并发API调用
- **模拟多组件并发运行同一逻辑链** - 测试复杂并发场景

#### 3. **复杂调用链场景**
- **测试完整调用链（事件A→事件B→服务A→服务B）** - 测试深层嵌套调用
- **测试异步上下文** - 测试异步上下文传播

#### 4. **真实业务场景**
- **🎯 测试真实场景（页面编辑器）** - 模拟页面编辑器执行流程
- **🔄 测试复杂嵌套调用** - 测试复杂业务逻辑嵌套
- **⚡ 性能测试（并发调用）** - 测试大量并发性能

#### 5. **跨上下文场景** ⭐ 新增
- **🖼️ 测试跨iframe调用链** - 测试跨iframe上下文传播
- **📡 测试简单跨iframe通信** - 测试基础跨iframe通信
- **🗑️ 清理测试iframe** - 测试资源清理

## 🎯 跨iframe场景详细分析

### 场景描述
```
父页面 (主上下文)
├── 事件逻辑A (创建根span)
├── 调用iframe
│   └── iframe页面 (独立上下文)
│       ├── 事件逻辑B (继承父span)
│       └── 服务逻辑C (子span)
└── 服务逻辑D (回到父上下文)
```

### 技术挑战
1. **上下文隔离** - iframe有独立的JavaScript上下文
2. **追踪传播** - 需要通过postMessage传递追踪信息
3. **异步通信** - iframe调用是异步的，需要Promise处理
4. **错误处理** - 跨iframe的错误传播和处理

### 解决方案
```javascript
// 1. 父页面发送追踪上下文
iframe.contentWindow.postMessage({
    type: 'EXECUTE_EVENT_B',
    data: businessData,
    traceContext: {
        traceId: currentSpan.traceId,
        spanId: currentSpan.spanId
    }
}, origin);

// 2. iframe接收并恢复上下文
window.addEventListener('message', async (event) => {
    const { traceContext } = event.data;
    
    // 创建子span，继承父上下文
    const span = tracer.startSpan('eventLogicB_iframe', {
        parentTraceId: traceContext.traceId,
        parentSpanId: traceContext.spanId
    });
    
    // 在正确的上下文中执行业务逻辑
    await tracer.withSpan(span, async () => {
        // 业务逻辑执行
    });
});
```

## 🔍 还需要覆盖的场景

### ❌ 尚未覆盖的重要场景

#### 1. **跨窗口调用** (window.open)
```javascript
// 父窗口打开子窗口
const childWindow = window.open('/child-page.html');

// 跨窗口调用链
parentLogic() → childWindow.executeLogic() → parentCallback()
```

#### 2. **Web Worker调用**
```javascript
// 主线程 → Web Worker → 主线程
const worker = new Worker('worker.js');
worker.postMessage({ traceContext, data });
```

#### 3. **Service Worker调用**
```javascript
// 页面 → Service Worker → 网络请求
navigator.serviceWorker.controller.postMessage({
    type: 'FETCH_WITH_TRACE',
    traceContext,
    url: '/api/data'
});
```

#### 4. **跨域调用**
```javascript
// 主域名 → 子域名/第三方域名
// 需要处理CORS和安全策略
```

#### 5. **混合调用场景**
```javascript
// 复杂场景：页面 → iframe → Web Worker → Service Worker → API
```

## 📋 测试场景优先级

### 🔥 高优先级（必须覆盖）
1. ✅ **基础调用链** - 已覆盖
2. ✅ **并发调用** - 已覆盖  
3. ✅ **跨iframe调用** - 已覆盖
4. ❌ **跨窗口调用** - 待实现
5. ❌ **Web Worker调用** - 待实现

### ⚡ 中优先级（重要场景）
1. ❌ **Service Worker调用** - 待实现
2. ❌ **跨域调用** - 待实现
3. ❌ **错误传播测试** - 待实现
4. ❌ **超时处理测试** - 待实现

### 💡 低优先级（边缘场景）
1. ❌ **混合调用场景** - 待实现
2. ❌ **极端并发测试** - 待实现
3. ❌ **内存泄漏测试** - 待实现

## 🎯 跨iframe测试的预期效果

### 控制台输出示例
```
=== 开始跨iframe调用链测试 ===
步骤1: 父页面执行事件逻辑A
[父页面] 事件逻辑A开始执行
[追踪] 开始执行: eventLogicA_parent
步骤2: 调用iframe执行事件逻辑B
[父页面] 发送消息到iframe: EXECUTE_EVENT_B
[iframe] 收到父页面消息: EXECUTE_EVENT_B
[iframe] 尝试恢复追踪上下文: traceId=abc123
[追踪] 开始执行: eventLogicB_iframe
[追踪] 开始执行: serviceLogicC_iframe
步骤3: 父页面执行服务逻辑D
[追踪] 开始执行: serviceLogicD_parent
=== 跨iframe调用链测试完成 ===
```

### 追踪面板效果
```
📊 Trace ID: abc123
├── 🎯 cross_iframe_chain (level-0, 父页面根span)
│   ├── 📊 eventLogicA_parent (level-1, 父页面)
│   ├── 🖼️ eventLogicB_iframe (level-1, iframe)
│   │   └── 🚀 serviceLogicC_iframe (level-2, iframe)
│   └── 📡 serviceLogicD_parent (level-1, 父页面)
```

## 🚀 测试建议

### 1. **运行测试顺序**
1. 先运行基础场景，确保基础功能正常
2. 再运行跨iframe场景，验证上下文传播
3. 最后运行性能测试，验证系统稳定性

### 2. **调试技巧**
- 打开浏览器开发者工具的Console
- 同时打开调试面板 `debug-panel/index.html`
- 观察两个页面的日志输出对比

### 3. **常见问题排查**
- 如果iframe不显示：检查路径是否正确
- 如果上下文丢失：检查postMessage的origin设置
- 如果追踪断链：检查traceId和spanId的传递

这个测试覆盖已经非常全面，涵盖了大部分真实业务场景！
