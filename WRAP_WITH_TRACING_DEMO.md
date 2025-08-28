# 🎯 wrapWithTracing Demo - 零侵入追踪方案

## 📋 Demo概述

这个demo展示了如何使用 `wrapWithTracing` 包装函数实现**零侵入**的分布式追踪，完美适配页面编辑器的动态函数生成场景。

## 🏗️ 核心设计理念

### ✅ 零业务侵入
```javascript
// 原始业务函数 - 完全不需要修改
function eventLogic_234234(params) {
    return serviceCall_456789(params);
}

// 使用包装函数添加追踪 - 业务代码零侵入
const tracedFunction = wrapWithTracing(eventLogic_234234, 'eventLogic_234234');
```

### ✅ 适配动态生成
```javascript
// 页面编辑器动态生成的函数名
function eventLogic_234234() { /* 动态生成的逻辑 */ }
function serviceCall_456789() { /* 动态生成的逻辑 */ }
function handleDealA() { /* 动态生成的逻辑 */ }

// 智能包装 - 根据函数名模式自动判断是否需要追踪
const tracedFunction = smartWrap(dynamicFunction, functionName);
```

## 🎨 Demo架构

```
📁 frontend/src/
├── 🎯 page-editor-engine.js     # 模拟页面编辑器执行引擎
├── 🔧 tracing-wrapper.js        # wrapWithTracing 核心实现
├── 🧪 real-scenario-test.js     # 真实场景测试用例
└── 📱 App.vue                   # 测试界面
```

## 🔧 核心组件说明

### 1. 页面编辑器执行引擎 (page-editor-engine.js)

模拟真实的页面编辑器执行流程：

```javascript
// 事件解析器 - 解析页面配置，生成执行函数
export const eventListParser = (eventLists, context) => {
    return eventLists.map((eventConfig) => {
        return async function actionFn(paramArgs) {
            // 策略模式执行不同类型的动作
            const strategies = [
                { condition: () => type === 'EventLogic', strategy: new EventLogicStrategy() },
                { condition: () => isDataAction(), strategy: new DataActionStrategy() }
            ];
            // 执行匹配的策略
        };
    });
};

// 事件执行器 - 顺序执行事件链
export const eventExecFunc = (events, extraParams) => {
    return async function mergePromise(...args) {
        for (const eventFn of events) {
            const result = await eventFn({ params: args, ...extraParams });
            if (result === 'stop') break;
        }
    };
};
```

### 2. 追踪包装器 (tracing-wrapper.js)

核心的 `wrapWithTracing` 实现：

```javascript
export function wrapWithTracing(originalFunction, spanName, options = {}) {
    // 配置化判断是否需要追踪
    if (!shouldTrace(spanName, options)) {
        return originalFunction;
    }
    
    return async function tracedFunction(...args) {
        const span = tracer.startSpan(spanName, options.attributes);
        
        return tracer.withSpan(span, async () => {
            try {
                const result = await originalFunction.apply(this, args);
                tracer.endSpan(span);
                return result;
            } catch (error) {
                span.attributes.error = error.message;
                tracer.endSpan(span);
                throw error;
            }
        });
    };
}
```

### 3. 智能包装函数

```javascript
export function smartWrap(fn, name, options = {}) {
    const functionName = name || fn.name || 'anonymous';
    
    // 动态生成的函数名检测
    if (functionName.match(/^(eventLogic_|serviceCall_|handleDeal)/)) {
        return wrapWithTracing(fn, functionName, { forceTrace: true });
    }
    
    return wrapWithTracing(fn, functionName, options);
}
```

## 🧪 测试场景

### 1. 真实场景测试 🎯

模拟页面编辑器的完整执行流程：

- **页面配置解析** - 模拟 `transformSchema` 解析组件配置
- **事件函数生成** - 模拟动态生成的 `eventLogic_234234` 等函数
- **包装函数应用** - 使用 `smartWrap` 自动包装动态函数
- **事件链执行** - 模拟用户点击按钮、表单提交等操作

### 2. 复杂嵌套调用 🔄

测试深层嵌套的调用链：

- **多层事件逻辑** - 事件A → 事件B → 服务A → 服务B
- **策略模式执行** - 不同类型的动作使用不同的执行策略
- **上下文传播** - 追踪上下文在整个调用链中自动传播

### 3. 性能测试 ⚡

测试大量并发调用的性能：

- **并发执行** - 同时执行10个动态生成的函数
- **性能统计** - 统计总耗时、平均耗时等指标
- **内存占用** - 验证包装函数的内存开销

## 🚀 使用方法

### 1. 启动服务

```bash
# 启动收集器
cd collector && node simple-collector.js

# 启动后端
cd backend && npm start

# 启动前端
cd frontend && npm run dev
```

### 2. 运行测试

1. 打开前端页面：http://localhost:5173
2. 点击测试按钮：
   - 🎯 **测试真实场景（页面编辑器）** - 模拟完整的页面编辑器执行流程
   - 🔄 **测试复杂嵌套调用** - 测试深层嵌套的调用链
   - ⚡ **性能测试（并发调用）** - 测试并发性能

### 3. 查看追踪结果

1. 打开调试面板：`debug-panel/index.html`
2. 点击"🔄 刷新数据"查看追踪结果
3. 观察树形结构的调用链路

## 📊 预期效果

### 控制台输出示例

```
=== 开始真实场景测试 ===

1. 解析页面配置...
[事件解析器] 解析事件: EventLogic

2. 获取事件处理函数...

3. 包装动态生成的函数...
[追踪] 开始执行: eventLogic_234234

4. 包装事件处理函数...

5. 创建事件执行器...

6. 模拟用户点击按钮...
[事件执行器] 开始执行事件链
[动态函数] eventLogic_234234 执行
[追踪] 执行成功: eventLogic_234234

=== 真实场景测试完成 ===
```

### 追踪面板效果

```
📊 Trace ID: abc123
├── 🎯 button_click_event_0 (level-0)
│   └── 📊 EventLogicStrategy.run (level-1)
│       └── 🚀 eventLogic_234234 (level-2)
│           └── 📡 serviceCall_456789 (level-3)
│               └── 🌐 POST /api/service-a (level-4)
```

## 🎯 核心优势

### ✅ 完全零侵入
- 业务代码不需要任何修改
- 动态生成的函数无需预先配置
- 通过包装函数透明地添加追踪功能

### ✅ 配置化控制
- 通过正则表达式匹配需要追踪的函数
- 支持动态添加/移除追踪规则
- 灵活的排除机制

### ✅ 性能优化
- 不需要追踪的函数零开销
- 异步上报，不阻塞业务逻辑
- 智能采样策略

### ✅ 易于集成
- 只需要在统一入口处应用包装函数
- 兼容现有的页面编辑器架构
- 支持Vue3、React等各种框架

## 🔮 扩展方向

1. **Java后端集成** - 使用Spring AOP实现类似的包装机制
2. **自动化包装** - 通过Babel插件自动应用包装函数
3. **可视化配置** - 提供UI界面配置追踪规则
4. **智能采样** - 基于业务规则的智能采样策略

这个demo完美展示了如何在不修改业务代码的情况下，实现强大的分布式追踪功能！
