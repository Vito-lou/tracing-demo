import { AsyncLocalStorage } from './async-context';
import axios from 'axios';

const asyncLocalStorage = new AsyncLocalStorage();

class FrontendTracer {
    constructor() {
        this.spans = [];
        this.originalAxios = axios;
        this.asyncLocalStorage = asyncLocalStorage;
    }

    startSpan(name, attributes = {}) {
        const parentContext = asyncLocalStorage.getStore();
        let span;

        if (parentContext) {
            // 有父上下文，创建子Span
            span = {
                spanId: Math.random().toString(36).substr(2, 9),
                traceId: parentContext.traceId,
                parentSpanId: parentContext.spanId,
                name,
                startTime: Date.now(),
                attributes: { ...attributes }
            };
        } else {
            // 创建新的Trace
            span = {
                spanId: Math.random().toString(36).substr(2, 9),
                traceId: Math.random().toString(36).substr(2, 9),
                parentSpanId: null,
                name,
                startTime: Date.now(),
                attributes: { ...attributes }
            };
        }

        this.spans.push(span);
        return span;
    }

    endSpan(span) {
        span.endTime = Date.now();
        span.duration = span.endTime - span.startTime;

        // 上报到收集器
        console.log('[Frontend Span Reported]', JSON.stringify(span, null, 2));
        this.originalAxios.post('http://localhost:3001/collect', span)
            .catch(error => console.error('上报失败:', error));
    }

    withSpan(span, callback) {
        const context = {
            traceId: span.traceId,
            spanId: span.spanId
        };
        console.log('[withSpan] 设置上下文:', context);
        return asyncLocalStorage.run(context, callback);
    }

    // 包装axios以自动注入trace上下文
    instrumentAxios() {
        // 请求拦截器
        this.originalAxios.interceptors.request.use((config) => {
            const currentContext = asyncLocalStorage.getStore();

            console.log('[Axios拦截器] 当前上下文:', currentContext);
            console.log('[Axios拦截器] 请求URL:', config.url);

            if (currentContext) {
                config.headers = config.headers || {};
                config.headers['traceparent'] = `00-${currentContext.traceId}-${currentContext.spanId}-01`;
                console.log('[Axios拦截器] 设置traceparent:', config.headers['traceparent']);
            } else {
                console.log('[Axios拦截器] 警告：没有找到当前上下文！');
            }

            return config;
        });

        // 响应拦截器
        this.originalAxios.interceptors.response.use(
            (response) => response,
            (error) => {
                console.error('API请求错误:', error);
                return Promise.reject(error);
            }
        );
    }
}

export const tracer = new FrontendTracer();