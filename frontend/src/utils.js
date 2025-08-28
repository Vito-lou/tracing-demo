import axios from 'axios';
import { tracer } from './sdk/index';

// 公共逻辑函数
export function runLogic(logicId, tracer) {
    const span = tracer.startSpan('runLogic', { logicId });

    return tracer.withSpan(span, () => {
        return new Promise((resolve) => {
            setTimeout(() => {
                console.log(`逻辑${logicId}执行完成`);
                tracer.endSpan(span);
                resolve(`完成逻辑${logicId}`);
            }, Math.random() * 200 + 100); // 模拟异步耗时
        });
    });
}




// 模拟事件逻辑A
export async function eventLogicA(tracer, componentName) {
    const span = tracer.startSpan('event_logic_a', {
        logicId: 'EL-A',
        component: componentName
    });

    return tracer.withSpan(span, async () => {
        try {
            console.log(`[${componentName}] 事件逻辑A开始执行`);
            console.log(`[${componentName}] 当前span: traceId=${span.traceId}, spanId=${span.spanId}`);

            // 1. 调用事件逻辑B，事件B内部会调用服务A
            const result = await eventLogicB(tracer, componentName);

            console.log(`[${componentName}] 事件逻辑A完成，结果:`, result);

            tracer.endSpan(span);
            return result;
        } catch (error) {
            span.attributes.error = error.message;
            tracer.endSpan(span);
            throw error;
        }
    });
}

// 模拟事件逻辑B
export async function eventLogicB(tracer, componentName) {
    const span = tracer.startSpan('event_logic_b', {
        logicId: 'EL-B',
        component: componentName,
        calledBy: 'EL-A'
    });

    return tracer.withSpan(span, async () => {
        try {
            console.log(`[${componentName}] 事件逻辑B开始执行`);
            console.log(`[${componentName}] 事件B span: traceId=${span.traceId}, spanId=${span.spanId}`);

            // 模拟一些业务处理
            await new Promise(resolve => setTimeout(resolve, 50));

            // 事件B调用服务A
            console.log(`[${componentName}] 事件B准备调用服务端API...`);

            const response = await axios.post('http://localhost:3000/api/service-a', {
                source: componentName,
                data: '来自事件逻辑B'
            }, {
                headers: {
                    'traceparent': `00-${span.traceId}-${span.spanId}-01`
                }
            });

            console.log(`[${componentName}] 事件B发送traceparent: 00-${span.traceId}-${span.spanId}-01`);
            console.log(`[${componentName}] 服务端逻辑A返回:`, response.data);

            tracer.endSpan(span);
            return response.data;
        } catch (error) {
            span.attributes.error = error.message;
            tracer.endSpan(span);
            throw error;
        }
    });
}

// 模拟多个组件并发调用
export async function simulateConcurrentComponents(tracer) {
    const components = ['Header组件', 'Sidebar组件', 'MainContent组件', 'Footer组件', 'Modal组件'];

    const promises = components.map((componentName, index) => {
        return new Promise((resolve) => {
            // 稍微错开一点时间，模拟真实并发
            setTimeout(async () => {
                try {
                    console.log(`--- ${componentName} 开始执行 ---`);
                    const result = await eventLogicA(tracer, componentName);
                    resolve({ component: componentName, success: true, result });
                } catch (error) {
                    resolve({ component: componentName, success: false, error: error.message });
                }
            }, index * 10); // 10ms间隔启动
        });
    });

    return Promise.all(promises);
}