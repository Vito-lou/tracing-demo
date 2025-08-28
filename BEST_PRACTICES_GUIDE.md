# 🎯 分布式追踪最佳实践指南

## 🔧 问题1：如何实现真正的零侵入调用

### ❌ 错误做法：调用点需要修改
```javascript
// 业务代码
function eventLogicA(businessData) {
    return processBusinessLogic(businessData);
}

// 包装后的函数
const tracedEventLogicA = wrapWithTracing(eventLogicA, "eventLogicA");

// 调用点需要修改 - 这还是有侵入性！
button.onClick = () => tracedEventLogicA(data);  // ❌ 需要修改调用点
```

### ✅ 正确做法：在统一入口处自动包装

#### 方案1：页面编辑器统一入口包装
```javascript
// 页面编辑器的事件解析器 - 统一入口
export const eventListParser = (eventLists, context) => {
    return eventLists.map((eventConfig) => {
        return async function actionFn(paramArgs) {
            // 在这里自动包装业务函数，而不是在调用点
            const { logicId, logicType } = eventConfig.config;
            
            // 动态获取业务函数
            const businessFunction = getBusinessFunction(logicId);  // eventLogicA
            
            // 自动包装 - 业务代码和调用点都不需要修改
            const tracedFunction = smartWrap(businessFunction, logicId);
            
            // 执行包装后的函数
            return await tracedFunction(paramArgs);
        };
    });
};

// 业务代码保持完全不变
function eventLogicA(businessData) {
    return processBusinessLogic(businessData);
}

// 调用点也保持完全不变
button.onClick = eventHandlers.onClick[0];  // ✅ 无需修改
```

#### 方案2：全局函数注册表 + 自动包装
```javascript
// 全局函数注册表
class FunctionRegistry {
    constructor() {
        this.functions = new Map();
        this.tracingEnabled = false;
    }
    
    // 注册业务函数
    register(name, fn) {
        this.functions.set(name, fn);
    }
    
    // 获取函数时自动包装
    get(name) {
        const originalFn = this.functions.get(name);
        if (!originalFn) return null;
        
        // 如果启用追踪，自动包装；否则返回原函数
        return this.tracingEnabled 
            ? smartWrap(originalFn, name)
            : originalFn;
    }
    
    // 全局开关
    enableTracing() {
        this.tracingEnabled = true;
    }
    
    disableTracing() {
        this.tracingEnabled = false;
    }
}

// 全局注册表实例
const functionRegistry = new FunctionRegistry();

// 业务函数注册（可以通过构建工具自动生成）
functionRegistry.register('eventLogicA', function eventLogicA(businessData) {
    return processBusinessLogic(businessData);
});

// 页面编辑器使用注册表
export const eventListParser = (eventLists, context) => {
    return eventLists.map((eventConfig) => {
        return async function actionFn(paramArgs) {
            const { logicId } = eventConfig.config;
            
            // 从注册表获取函数（自动包装）
            const businessFunction = functionRegistry.get(logicId);
            
            return await businessFunction(paramArgs);
        };
    });
};

// 调用点完全不变
button.onClick = eventHandlers.onClick[0];  // ✅ 无需修改
```

#### 方案3：Proxy代理自动包装
```javascript
// 创建自动包装的代理对象
function createTracingProxy(businessModule) {
    return new Proxy(businessModule, {
        get(target, prop) {
            const originalValue = target[prop];
            
            // 如果是函数且需要追踪
            if (typeof originalValue === 'function' && shouldTrace(prop)) {
                return smartWrap(originalValue, prop);
            }
            
            return originalValue;
        }
    });
}

// 业务模块
const businessLogic = {
    eventLogicA(businessData) {
        return this.processBusinessLogic(businessData);
    },
    
    eventLogicB(businessData) {
        return this.callService(businessData);
    },
    
    processBusinessLogic(data) {
        // 业务逻辑
        return { processed: true, data };
    }
};

// 创建代理（在应用启动时）
const tracedBusinessLogic = createTracingProxy(businessLogic);

// 页面编辑器使用代理对象
export const eventListParser = (eventLists, context) => {
    return eventLists.map((eventConfig) => {
        return async function actionFn(paramArgs) {
            const { logicId } = eventConfig.config;
            
            // 直接调用，代理会自动包装
            return await tracedBusinessLogic[logicId](paramArgs);
        };
    });
};
```

## 📊 问题2：调试面板如何自动获取数据？

### 🎯 最佳实践：实时数据推送 + 智能刷新

#### 方案1：WebSocket实时推送
```javascript
// 收集器服务增加WebSocket支持
class TraceCollector {
    constructor() {
        this.wsServer = new WebSocketServer({ port: 3002 });
        this.clients = new Set();
        
        this.wsServer.on('connection', (ws) => {
            this.clients.add(ws);
            
            ws.on('close', () => {
                this.clients.delete(ws);
            });
        });
    }
    
    async collect(span) {
        // 存储数据
        await this.store(span);
        
        // 实时推送给调试面板
        this.broadcast({
            type: 'span_collected',
            data: span
        });
    }
    
    broadcast(message) {
        this.clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify(message));
            }
        });
    }
}

// 调试面板自动接收数据
class DebugPanel {
    constructor() {
        this.traces = new Map();
        this.connectWebSocket();
    }
    
    connectWebSocket() {
        this.ws = new WebSocket('ws://localhost:3002');
        
        this.ws.onmessage = (event) => {
            const message = JSON.parse(event.data);
            
            if (message.type === 'span_collected') {
                this.handleNewSpan(message.data);
            }
        };
    }
    
    handleNewSpan(span) {
        // 更新trace数据
        if (!this.traces.has(span.traceId)) {
            this.traces.set(span.traceId, []);
        }
        this.traces.get(span.traceId).push(span);
        
        // 自动刷新UI
        this.refreshUI();
    }
    
    refreshUI() {
        // 重新渲染调用链路图
        this.renderTraces(Array.from(this.traces.entries()));
    }
}
```

#### 方案2：智能轮询 + 增量更新
```javascript
// 调试面板智能刷新
class SmartDebugPanel {
    constructor() {
        this.lastUpdateTime = 0;
        this.traces = new Map();
        this.isActive = false;
        
        this.setupIntelligentPolling();
        this.setupVisibilityDetection();
    }
    
    setupIntelligentPolling() {
        // 基础轮询间隔
        let baseInterval = 2000;
        
        const poll = async () => {
            if (!this.isActive) {
                // 页面不可见时降低频率
                setTimeout(poll, baseInterval * 3);
                return;
            }
            
            try {
                // 增量获取数据
                const newData = await this.fetchIncrementalData();
                
                if (newData.length > 0) {
                    this.updateTraces(newData);
                    // 有新数据时提高频率
                    baseInterval = Math.max(1000, baseInterval * 0.8);
                } else {
                    // 无新数据时降低频率
                    baseInterval = Math.min(10000, baseInterval * 1.2);
                }
                
                setTimeout(poll, baseInterval);
            } catch (error) {
                console.error('轮询失败:', error);
                setTimeout(poll, baseInterval * 2);
            }
        };
        
        poll();
    }
    
    setupVisibilityDetection() {
        // 页面可见性检测
        document.addEventListener('visibilitychange', () => {
            this.isActive = !document.hidden;
            
            if (this.isActive) {
                // 页面变为可见时立即刷新
                this.fetchIncrementalData().then(data => {
                    if (data.length > 0) {
                        this.updateTraces(data);
                    }
                });
            }
        });
        
        this.isActive = !document.hidden;
    }
    
    async fetchIncrementalData() {
        // 只获取上次更新后的新数据
        const response = await fetch(
            `http://localhost:3001/traces?since=${this.lastUpdateTime}`
        );
        const data = await response.json();
        
        if (data.length > 0) {
            this.lastUpdateTime = Date.now();
        }
        
        return data;
    }
}
```

#### 方案3：调试模式自动激活
```javascript
// 调试模式管理器
class DebugModeManager {
    constructor() {
        this.isDebugMode = false;
        this.debugPanel = null;
        
        this.setupDebugModeDetection();
    }
    
    setupDebugModeDetection() {
        // 方式1：URL参数检测
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('debug') === 'true') {
            this.enableDebugMode();
        }
        
        // 方式2：localStorage检测
        if (localStorage.getItem('tracing_debug') === 'true') {
            this.enableDebugMode();
        }
        
        // 方式3：快捷键激活
        document.addEventListener('keydown', (e) => {
            // Ctrl+Shift+T 激活调试模式
            if (e.ctrlKey && e.shiftKey && e.key === 'T') {
                this.toggleDebugMode();
            }
        });
    }
    
    enableDebugMode() {
        if (this.isDebugMode) return;
        
        this.isDebugMode = true;
        
        // 启用追踪
        functionRegistry.enableTracing();
        
        // 创建调试面板
        this.debugPanel = new FloatingDebugPanel();
        
        // 显示调试信息
        console.log('🔍 调试模式已启用');
        this.showDebugNotification();
    }
    
    disableDebugMode() {
        if (!this.isDebugMode) return;
        
        this.isDebugMode = false;
        
        // 禁用追踪
        functionRegistry.disableTracing();
        
        // 销毁调试面板
        if (this.debugPanel) {
            this.debugPanel.destroy();
            this.debugPanel = null;
        }
        
        console.log('🔍 调试模式已禁用');
    }
    
    toggleDebugMode() {
        if (this.isDebugMode) {
            this.disableDebugMode();
        } else {
            this.enableDebugMode();
        }
    }
    
    showDebugNotification() {
        // 显示浮动通知
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #007bff;
            color: white;
            padding: 10px 20px;
            border-radius: 4px;
            z-index: 10000;
            font-family: monospace;
        `;
        notification.textContent = '🔍 调试模式已启用 - 按 Ctrl+Shift+T 关闭';
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 3000);
    }
}

// 浮动调试面板
class FloatingDebugPanel {
    constructor() {
        this.createPanel();
        this.setupRealTimeUpdates();
    }
    
    createPanel() {
        this.panel = document.createElement('div');
        this.panel.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            width: 400px;
            height: 300px;
            background: white;
            border: 1px solid #ccc;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            z-index: 9999;
            overflow: hidden;
            font-family: monospace;
            font-size: 12px;
        `;
        
        this.panel.innerHTML = `
            <div style="background: #f5f5f5; padding: 10px; border-bottom: 1px solid #ddd;">
                <strong>🔍 实时调用链路</strong>
                <button onclick="this.parentElement.parentElement.style.display='none'" 
                        style="float: right; border: none; background: none; cursor: pointer;">×</button>
            </div>
            <div id="trace-content" style="padding: 10px; height: 250px; overflow-y: auto;">
                等待调用链路数据...
            </div>
        `;
        
        document.body.appendChild(this.panel);
    }
    
    setupRealTimeUpdates() {
        // 连接WebSocket或设置轮询
        this.ws = new WebSocket('ws://localhost:3002');
        
        this.ws.onmessage = (event) => {
            const message = JSON.parse(event.data);
            if (message.type === 'span_collected') {
                this.updateTraceDisplay(message.data);
            }
        };
    }
    
    updateTraceDisplay(span) {
        const content = document.getElementById('trace-content');
        const traceItem = document.createElement('div');
        traceItem.style.cssText = 'margin: 5px 0; padding: 5px; background: #f9f9f9; border-radius: 3px;';
        traceItem.innerHTML = `
            <div><strong>${span.name}</strong></div>
            <div>TraceID: ${span.traceId.substr(0, 8)}...</div>
            <div>Duration: ${span.duration}ms</div>
        `;
        
        content.insertBefore(traceItem, content.firstChild);
        
        // 保持最多显示10条记录
        while (content.children.length > 10) {
            content.removeChild(content.lastChild);
        }
    }
    
    destroy() {
        if (this.ws) {
            this.ws.close();
        }
        if (this.panel) {
            document.body.removeChild(this.panel);
        }
    }
}

// 应用启动时初始化
const debugModeManager = new DebugModeManager();
```

## 🎯 完整的最佳实践流程

### 1. 应用启动时
```javascript
// 初始化追踪系统
const functionRegistry = new FunctionRegistry();
const debugModeManager = new DebugModeManager();

// 注册业务函数（可通过构建工具自动生成）
functionRegistry.register('eventLogicA', eventLogicA);
functionRegistry.register('eventLogicB', eventLogicB);
```

### 2. 用户操作时
```javascript
// 用户点击按钮 -> 页面编辑器执行 -> 自动包装 -> 追踪数据收集
button.onClick = eventHandlers.onClick[0];  // 完全无侵入
```

### 3. 调试时
```javascript
// 按 Ctrl+Shift+T 或 URL加 ?debug=true
// -> 自动启用追踪 -> 显示浮动调试面板 -> 实时显示调用链路
```

这样就实现了真正的零侵入追踪！
