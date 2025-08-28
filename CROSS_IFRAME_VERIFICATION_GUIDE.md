# 🔍 跨iframe调用链验证指南

## 🎯 如何证明跨iframe调用成功？

### 📋 完整的调用链应该是这样的：

```
🌐 cross_iframe_chain_root (父页面根span)
├── 👤 eventLogicA_parent (父页面事件A)
├── 🖼️ iframe_eventLogicB (iframe事件B) ← 关键：这个span的parent应该是根span
│   └── 🔧 iframe_serviceLogicC (iframe服务C) ← 关键：这个span的parent应该是iframe事件B
│       └── 🌐 POST /api/service-a (后端接口) ← 这里可能产生后端的service_logic_a → service_logic_b
└── 🚀 serviceLogicD_parent (父页面服务D)
```

## 🔍 验证步骤

### 1. **控制台日志验证**

运行测试后，你应该看到这样的日志序列：

```
🚀 === 开始跨iframe调用链测试 ===
📋 预期调用链: 父页面事件A → iframe事件B → iframe服务C → 父页面服务D

📍 步骤1: 父页面执行事件逻辑A
   TraceID: abc123xyz
   RootSpanID: span001
✅ 步骤1完成 - 父页面事件A执行成功

📍 步骤2: 调用iframe执行事件逻辑B
   发送追踪上下文到iframe...
[父页面] 发送消息到iframe: EXECUTE_EVENT_B, requestId: 1

🔔 [iframe] 收到父页面消息: EXECUTE_EVENT_B
📨 [iframe] RequestID: 1
🔗 [iframe] 成功恢复追踪上下文!
   TraceID: abc123xyz  ← 关键：应该和父页面的TraceID相同
   ParentSpanID: span001  ← 关键：应该是父页面的RootSpanID
✨ [iframe] 创建子Span: span002

🚀 [iframe] 开始调用服务逻辑C
   ServiceSpanID: span003
✅ [iframe] 服务逻辑C执行完成

✅ 步骤2完成 - iframe事件B执行成功

📍 步骤3: 父页面执行服务逻辑D
✅ 步骤3完成 - 父页面服务D执行成功

🎉 === 跨iframe调用链测试完成 ===
```

### 2. **调试面板验证**

打开 `debug-panel/index.html`，点击"🔄 刷新数据"，你应该看到：

#### ✅ 成功的跨iframe调用链：
```
📊 Trace ID: abc123xyz
├── 🌐 cross_iframe_chain_root (level-0)
│   ├── 👤 eventLogicA_parent (level-1)
│   ├── 🖼️ iframe_eventLogicB (level-1) ← 正确：parent是root
│   │   └── 🔧 iframe_serviceLogicC (level-2) ← 正确：parent是iframe_eventLogicB
│   └── 🚀 serviceLogicD_parent (level-1)
```

#### ❌ 如果看到这样就是失败的：
```
📊 Trace ID: abc123xyz (父页面的trace)
├── 🌐 cross_iframe_chain_root
└── 👤 eventLogicA_parent

📊 Trace ID: def456uvw (iframe独立的trace - 错误！)
├── 🖼️ iframe_eventLogicB ← 错误：应该在同一个trace中
└── 🔧 iframe_serviceLogicC
```

### 3. **关于你看到的 service_logic_a → service_logic_b**

这个调用链来自**后端**，不是跨iframe的调用：

```
iframe调用后端API: POST /api/service-a
    ↓
后端处理: server.js中的 /api/service-a 路由
    ↓
后端内部调用: serviceLogicA() → serviceLogicB()
```

这是**正常的**！说明iframe确实成功调用了后端服务。

## 🎯 成功标志

### ✅ 跨iframe调用成功的标志：

1. **相同的TraceID**：所有span都使用同一个traceId
2. **正确的父子关系**：
   - `iframe_eventLogicB` 的 parent 是 `cross_iframe_chain_root`
   - `iframe_serviceLogicC` 的 parent 是 `iframe_eventLogicB`
3. **iframe日志显示**：成功恢复追踪上下文
4. **消息传递成功**：父页面收到iframe的响应

### ❌ 失败的标志：

1. **不同的TraceID**：iframe创建了独立的trace
2. **错误的父子关系**：iframe的span没有正确的parent
3. **超时错误**：iframe没有响应父页面的消息
4. **上下文丢失**：iframe日志显示"没有追踪上下文"

## 🧪 测试建议

### 1. **先测试简单场景**
- 点击"📡 测试简单跨iframe通信"
- 确保基础通信正常

### 2. **再测试完整调用链**
- 点击"🖼️ 测试跨iframe调用链"
- 观察完整的调用流程

### 3. **查看调试面板**
- 打开 `debug-panel/index.html`
- 查看树形结构的调用链
- 验证所有span都在同一个trace中

## 🔧 常见问题排查

### 问题1：iframe调用超时
**原因**：iframe页面没有加载成功或JavaScript执行失败
**解决**：检查浏览器控制台是否有错误

### 问题2：看到多个不同的TraceID
**原因**：iframe没有正确恢复父页面的追踪上下文
**解决**：检查postMessage的数据传递是否正确

### 问题3：只看到后端的service_logic_a → service_logic_b
**原因**：这是正常的！这是后端内部的调用链
**说明**：iframe成功调用了后端，后端内部产生了自己的调用链

## 🎉 成功示例

如果一切正常，你应该在调试面板中看到类似这样的完整调用链：

```
📊 Trace ID: abc123xyz (总耗时: 500ms)
├── 🌐 cross_iframe_chain_root (0ms-500ms)
│   ├── 👤 eventLogicA_parent (0ms-50ms)
│   ├── 🖼️ iframe_eventLogicB (60ms-200ms)
│   │   ├── 🔧 iframe_serviceLogicC (70ms-180ms)
│   │   │   └── 🌐 POST /api/service-a (80ms-170ms)
│   │   │       ├── 🔧 service_logic_a (85ms-150ms)
│   │   │       └── 🔧 service_logic_b (155ms-165ms)
│   └── 🚀 serviceLogicD_parent (210ms-300ms)
```

这就证明了跨iframe调用链完全成功！🎉
