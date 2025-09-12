# HTTP拦截器完善实现

## 1. 修正后的XMLHttpRequest拦截器

```javascript
class XMLHttpRequestInterceptor {
  constructor(serviceConfig) {
    this.serviceConfig = serviceConfig;
    this.originalXHR = window.XMLHttpRequest;
    this.setupInterceptors();
  }

  setupInterceptors() {
    const self = this;
    
    // 劫持XMLHttpRequest构造函数
    window.XMLHttpRequest = function() {
      const xhr = new self.originalXHR();
      const originalOpen = xhr.open;
      const originalSend = xhr.send;
      const originalSetRequestHeader = xhr.setRequestHeader;
      
      let method, url, headers = {};
      
      // 劫持open方法
      xhr.open = function(m, u, async, user, password) {
        method = m;
        url = u;
        return originalOpen.call(this, m, u, async, user, password);
      };
      
      // 劫持setRequestHeader方法
      xhr.setRequestHeader = function(name, value) {
        headers[name] = value;
        return originalSetRequestHeader.call(this, name, value);
      };
      
      // 劫持send方法
      xhr.send = function(data) {
        // 跳过追踪数据上报请求
        if (self.isTracingRequest(url)) {
          return originalSend.call(this, data);
        }
        
        // 检查是否需要追踪此服务
        if (self.shouldTraceService(url)) {
          const context = TraceContext.getCurrentContext();
          if (context) {
            // 注入追踪头
            const traceparent = `00-${context.traceId}-${context.spanId}-01`;
            this.setRequestHeader('traceparent', traceparent);
            this.setRequestHeader('x-resource-id', context.resourceId);
            
            // 如果有自定义字段，也一并注入
            if (context.attributes) {
              const customFields = Object.entries(context.attributes)
                .map(([k, v]) => `${k}=${v}`)
                .join(',');
              if (customFields) {
                this.setRequestHeader('x-custom-fields', customFields);
              }
            }
          }
        }
        
        return originalSend.call(this, data);
      };
      
      return xhr;
    };
    
    // 保持原型链
    window.XMLHttpRequest.prototype = this.originalXHR.prototype;
  }
  
  shouldTraceService(url) {
    if (!url) return false;
    
    // 转换为绝对URL进行匹配
    try {
      const absoluteUrl = new URL(url, window.location.origin).href;
      
      return this.serviceConfig.tracedServices.some(pattern => {
        const regex = new RegExp(pattern.replace(/\*/g, '.*'));
        return regex.test(absoluteUrl);
      });
    } catch (error) {
      // URL解析失败，保守处理，不追踪
      return false;
    }
  }
  
  isTracingRequest(url) {
    if (!url) return false;

    // 只跳过配置的追踪数据上报请求
    if (!this.serviceConfig.collectorEndpoint) return false;
    
    try {
      const requestUrl = new URL(url, window.location.origin);
      const collectorUrl = new URL(this.serviceConfig.collectorEndpoint);
      
      // 比较协议、主机、端口和路径
      return requestUrl.protocol === collectorUrl.protocol &&
             requestUrl.host === collectorUrl.host &&
             requestUrl.pathname.startsWith(collectorUrl.pathname);
    } catch (error) {
      // URL解析失败，保守处理，不跳过
      return false;
    }
  }
  
  // 恢复原始XMLHttpRequest（用于SDK卸载）
  restore() {
    window.XMLHttpRequest = this.originalXHR;
  }
}
```

## 2. 修正后的Fetch API拦截器

```javascript
class FetchInterceptor {
  constructor(serviceConfig) {
    this.serviceConfig = serviceConfig;
    this.originalFetch = window.fetch;
    this.setupInterceptors();
  }
  
  setupInterceptors() {
    const self = this;
    
    // 劫持fetch函数
    window.fetch = function(input, init = {}) {
      const url = typeof input === 'string' ? input : input.url;
      
      // 跳过追踪数据上报请求
      if (self.isTracingRequest(url)) {
        return self.originalFetch.call(this, input, init);
      }
      
      // 检查是否需要追踪此服务
      if (self.shouldTraceService(url)) {
        const context = TraceContext.getCurrentContext();
        if (context) {
          // 确保headers对象存在
          if (!init.headers) {
            init.headers = {};
          }
          
          // 处理Headers对象
          if (init.headers instanceof Headers) {
            init.headers.set('traceparent', `00-${context.traceId}-${context.spanId}-01`);
            init.headers.set('x-resource-id', context.resourceId);
            
            if (context.attributes) {
              const customFields = Object.entries(context.attributes)
                .map(([k, v]) => `${k}=${v}`)
                .join(',');
              if (customFields) {
                init.headers.set('x-custom-fields', customFields);
              }
            }
          } else {
            // 处理普通对象
            init.headers['traceparent'] = `00-${context.traceId}-${context.spanId}-01`;
            init.headers['x-resource-id'] = context.resourceId;
            
            if (context.attributes) {
              const customFields = Object.entries(context.attributes)
                .map(([k, v]) => `${k}=${v}`)
                .join(',');
              if (customFields) {
                init.headers['x-custom-fields'] = customFields;
              }
            }
          }
        }
      }
      
      return self.originalFetch.call(this, input, init);
    };
  }
  
  shouldTraceService(url) {
    if (!url) return false;
    
    try {
      const absoluteUrl = new URL(url, window.location.origin).href;
      
      return this.serviceConfig.tracedServices.some(pattern => {
        const regex = new RegExp(pattern.replace(/\*/g, '.*'));
        return regex.test(absoluteUrl);
      });
    } catch (error) {
      // URL解析失败，保守处理，不追踪
      return false;
    }
  }
  
  isTracingRequest(url) {
    if (!url) return false;

    // 只跳过配置的追踪数据上报请求
    if (!this.serviceConfig.collectorEndpoint) return false;
    
    try {
      const requestUrl = new URL(url, window.location.origin);
      const collectorUrl = new URL(this.serviceConfig.collectorEndpoint);
      
      // 比较协议、主机、端口和路径
      return requestUrl.protocol === collectorUrl.protocol &&
             requestUrl.host === collectorUrl.host &&
             requestUrl.pathname.startsWith(collectorUrl.pathname);
    } catch (error) {
      // URL解析失败，保守处理，不跳过
      return false;
    }
  }
  
  // 恢复原始fetch
  restore() {
    window.fetch = this.originalFetch;
  }
}
```

## 3. 统一的HTTP拦截器管理

```javascript
class HTTPInterceptorManager {
  constructor(serviceConfig) {
    this.serviceConfig = serviceConfig;
    this.xhrInterceptor = null;
    this.fetchInterceptor = null;
    this.isActive = false;
  }
  
  // 启动拦截器
  start() {
    if (this.isActive) {
      console.warn('HTTP拦截器已经启动');
      return;
    }
    
    try {
      // 启动XMLHttpRequest拦截器
      this.xhrInterceptor = new XMLHttpRequestInterceptor(this.serviceConfig);
      
      // 启动Fetch拦截器
      this.fetchInterceptor = new FetchInterceptor(this.serviceConfig);
      
      this.isActive = true;
      console.log('HTTP拦截器启动成功');
    } catch (error) {
      console.error('HTTP拦截器启动失败:', error);
      this.stop(); // 清理已启动的拦截器
    }
  }
  
  // 停止拦截器
  stop() {
    try {
      if (this.xhrInterceptor) {
        this.xhrInterceptor.restore();
        this.xhrInterceptor = null;
      }
      
      if (this.fetchInterceptor) {
        this.fetchInterceptor.restore();
        this.fetchInterceptor = null;
      }
      
      this.isActive = false;
      console.log('HTTP拦截器已停止');
    } catch (error) {
      console.error('HTTP拦截器停止失败:', error);
    }
  }
  
  // 更新配置
  updateConfig(newConfig) {
    this.serviceConfig = { ...this.serviceConfig, ...newConfig };
    
    // 如果拦截器正在运行，重启以应用新配置
    if (this.isActive) {
      this.stop();
      this.start();
    }
  }
  
  // 检查拦截器状态
  getStatus() {
    return {
      isActive: this.isActive,
      hasXHRInterceptor: !!this.xhrInterceptor,
      hasFetchInterceptor: !!this.fetchInterceptor,
      tracedServices: this.serviceConfig.tracedServices,
      collectorEndpoint: this.serviceConfig.collectorEndpoint
    };
  }
}
```

## 4. 使用示例

```javascript
// 初始化配置
const serviceConfig = {
  collectorEndpoint: 'http://trace-collector:3001/collect',
  tracedServices: [
    'http://localhost:3000/api/*',
    'http://service-a.company.com/api/*',
    'http://service-b.company.com/api/*'
  ]
};

// 创建并启动拦截器
const interceptorManager = new HTTPInterceptorManager(serviceConfig);
interceptorManager.start();

// 业务代码 - 这些请求都会被自动拦截
const response1 = await axios.post('http://localhost:3000/api/users', userData);
const response2 = await fetch('http://service-a.company.com/api/orders', {
  method: 'POST',
  body: JSON.stringify(orderData)
});

// 这个请求不会被拦截（不在tracedServices中）
const response3 = await fetch('http://external-api.com/data');

// 这个请求也不会被拦截（是追踪数据上报请求）
const response4 = await fetch('http://trace-collector:3001/collect', {
  method: 'POST',
  body: JSON.stringify(spanData)
});

// 动态更新配置
interceptorManager.updateConfig({
  tracedServices: [
    ...serviceConfig.tracedServices,
    'http://new-service.company.com/api/*'
  ]
});

// 停止拦截器（SDK卸载时）
interceptorManager.stop();
```

## 5. 关键改进点

### 5.1 完全基于配置的判断
- 移除硬编码的 `/collect`、`/trace` 路径
- 完全基于 `collectorEndpoint` 配置进行判断
- 使用 URL 对象进行精确的协议、主机、端口、路径比较

### 5.2 更健壮的URL处理
- 使用 `new URL()` 进行标准化URL处理
- 支持相对URL和绝对URL
- 异常处理，避免URL解析失败影响业务

### 5.3 支持Headers对象
- Fetch API的headers可能是Headers对象或普通对象
- 分别处理两种情况，确保兼容性

### 5.4 统一管理
- 提供统一的拦截器管理器
- 支持动态配置更新
- 支持状态查询和优雅停止

这样的实现确保了拦截器的灵活性和可靠性，避免了硬编码带来的问题。
