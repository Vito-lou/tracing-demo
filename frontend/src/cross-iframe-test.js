import { tracer } from './sdk/index.js';
import { wrapWithTracing, smartWrap } from './tracing-wrapper.js';
import axios from 'axios';

/**
 * 跨iframe调用测试
 * 测试追踪上下文在不同iframe之间的传播
 */

// 父页面的业务逻辑
function eventLogicA_parent(data) {
    console.log('[父页面] 事件逻辑A开始执行', data);

    return new Promise(resolve => {
        setTimeout(() => {
            const result = {
                source: 'parent',
                processed: true,
                data: data,
                timestamp: new Date().toISOString()
            };

            console.log('[父页面] 事件逻辑A执行完成');
            resolve(result);
        }, 50);
    });
}

function serviceLogicD_parent(data) {
    console.log('[父页面] 服务逻辑D开始执行');

    return axios.post('http://localhost:3000/api/service-a', {
        source: 'parent',
        data: '来自父页面的服务调用',
        originalData: data
    }).then(response => {
        console.log('[父页面] 服务逻辑D调用后端成功');
        return response.data;
    }).catch(error => {
        console.error('[父页面] 服务逻辑D调用失败:', error);
        return { error: error.message, source: 'parent' };
    });
}

// 新增：可被iframe调用的父页面方法
function parentMethodE(data, traceContext) {
    console.log('🔄 [父页面] 方法E被iframe调用', data);
    console.log('🔗 [父页面] 接收到的追踪上下文:', traceContext);

    return new Promise(resolve => {
        setTimeout(() => {
            const result = {
                source: 'parent_method_e',
                processed: true,
                data: data,
                message: '父页面方法E处理完成',
                timestamp: new Date().toISOString(),
                calledBy: 'iframe'
            };

            console.log('✅ [父页面] 方法E执行完成');
            resolve(result);
        }, 80);
    });
}

// 包装业务函数
const tracedEventLogicA = smartWrap(eventLogicA_parent, 'eventLogicA_parent');
// tracedServiceLogicD 不再使用，改为手动创建span来确保上下文传递

/**
 * 跨iframe通信管理器
 */
class CrossIframeCommunicator {
    constructor() {
        this.iframe = null;
        this.messageHandlers = new Map();
        this.pendingRequests = new Map();
        this.requestId = 0;

        this.setupMessageListener();
    }

    setupMessageListener() {
        window.addEventListener('message', (event) => {
            if (event.origin !== window.location.origin) {
                return;
            }

            const { type, data, traceContext, requestId } = event.data;

            console.log(`[父页面] 收到iframe消息: ${type}`);

            // 处理不同类型的消息
            switch (type) {
                case 'IFRAME_LOADED':
                    console.log('[父页面] iframe已加载完成');
                    break;

                case 'CALL_EVENT_A':
                    this.handleCallEventA(data, traceContext);
                    break;

                case 'TEST_CROSS_IFRAME_CHAIN':
                    this.handleTestCrossIframeChain(data);
                    break;

                case 'CALL_PARENT_METHOD_E':
                    this.handleCallParentMethodE(data, traceContext, event.source, requestId);
                    break;

                case 'EVENT_B_RESULT':
                case 'EVENT_B_ERROR':
                case 'PARENT_METHOD_E_RESULT':
                case 'PARENT_METHOD_E_ERROR':
                    this.handleAsyncResponse(type, data, requestId);
                    break;
            }
        });
    }

    async handleCallEventA(data, traceContext) {
        console.log('[父页面] 处理iframe调用事件A请求');

        try {
            const result = await tracedEventLogicA(data);
            console.log('[父页面] 事件A执行完成，结果:', result);
        } catch (error) {
            console.error('[父页面] 事件A执行失败:', error);
        }
    }

    async handleTestCrossIframeChain(data) {
        console.log('[父页面] 处理跨iframe调用链测试');

        try {
            // 开始完整的跨iframe调用链测试
            await this.executeCrossIframeChain(data);
        } catch (error) {
            console.error('[父页面] 跨iframe调用链测试失败:', error);
        }
    }

    async handleCallParentMethodE(data, traceContext, source, requestId) {
        console.log('🔄 [父页面] 处理iframe调用父页面方法E请求');
        console.log('📨 [父页面] RequestID:', requestId);

        try {
            let result;

            if (traceContext) {
                console.log('🔗 [父页面] 在追踪上下文中执行方法E');
                console.log(`   TraceID: ${traceContext.traceId}`);
                console.log(`   ParentSpanID: ${traceContext.spanId}`);

                // 创建span来追踪父页面方法E的执行
                const methodESpan = tracer.startSpan('🔄 parent_methodE_called_by_iframe', {
                    parentTraceId: traceContext.traceId,
                    parentSpanId: traceContext.spanId,
                    calledBy: 'iframe'
                });

                result = await tracer.withSpan(methodESpan, async () => {
                    return await parentMethodE(data, traceContext);
                });

                tracer.endSpan(methodESpan);

                // 发送结果回iframe，包含追踪上下文
                source.postMessage({
                    type: 'PARENT_METHOD_E_RESULT',
                    data: result,
                    requestId: requestId,
                    traceContext: {
                        traceId: methodESpan.traceId,
                        spanId: methodESpan.spanId
                    }
                }, window.location.origin);

            } else {
                console.log('⚠️ [父页面] 没有追踪上下文，独立执行方法E');
                result = await parentMethodE(data, null);

                source.postMessage({
                    type: 'PARENT_METHOD_E_RESULT',
                    data: result,
                    requestId: requestId
                }, window.location.origin);
            }

            console.log('✅ [父页面] 方法E执行完成，已发送结果回iframe');

        } catch (error) {
            console.error('❌ [父页面] 方法E执行失败:', error);
            source.postMessage({
                type: 'PARENT_METHOD_E_ERROR',
                error: error.message,
                requestId: requestId
            }, window.location.origin);
        }
    }

    handleAsyncResponse(type, data, requestId) {
        const resolver = this.pendingRequests.get(requestId);
        if (resolver) {
            this.pendingRequests.delete(requestId);

            if (type === 'EVENT_B_ERROR') {
                resolver.reject(new Error(data));
            } else {
                resolver.resolve(data);
            }
        }
    }

    async sendMessageToIframe(type, data, traceContext = null) {
        if (!this.iframe) {
            throw new Error('iframe未初始化');
        }

        if (!this.iframe.contentWindow) {
            throw new Error('iframe contentWindow不可用');
        }

        const requestId = ++this.requestId;

        console.log(`[父页面] 发送消息到iframe: ${type}, requestId: ${requestId}`);
        console.log(`[父页面] 消息数据:`, { type, data, traceContext, requestId });

        // 发送消息到iframe
        this.iframe.contentWindow.postMessage({
            type,
            data,
            traceContext,
            requestId
        }, window.location.origin);

        // 如果需要等待响应
        if (type === 'EXECUTE_EVENT_B' || type === 'CALL_PARENT_METHOD_E') {
            return new Promise((resolve, reject) => {
                this.pendingRequests.set(requestId, { resolve, reject });

                console.log(`[父页面] 等待iframe响应, requestId: ${requestId}`);

                // 设置超时
                setTimeout(() => {
                    if (this.pendingRequests.has(requestId)) {
                        this.pendingRequests.delete(requestId);
                        console.error(`[父页面] iframe调用超时, requestId: ${requestId}`);
                        reject(new Error('iframe调用超时'));
                    }
                }, 15000); // 增加超时时间
            });
        }
    }

    setIframe(iframe) {
        this.iframe = iframe;
    }

    /**
     * 执行完整的跨iframe调用链
     * 父页面事件A → iframe事件B → iframe服务C → 父页面服务D
     */
    async executeCrossIframeChain(initialData) {
        console.log('🚀 === 开始跨iframe调用链测试 ===');
        console.log('📋 预期调用链: 父页面事件A → iframe事件B → iframe服务C → 父页面服务D');

        // 创建根span
        const rootSpan = tracer.startSpan('🌐 cross_iframe_chain_root', {
            testType: 'cross_iframe',
            initialData: JSON.stringify(initialData)
        });

        return tracer.withSpan(rootSpan, async () => {
            try {
                // 步骤1：父页面执行事件逻辑A
                console.log('📍 步骤1: 父页面执行事件逻辑A');
                console.log(`   TraceID: ${rootSpan.traceId}`);
                console.log(`   RootSpanID: ${rootSpan.spanId}`);

                const eventAResult = await tracedEventLogicA(initialData);
                console.log('✅ 步骤1完成 - 父页面事件A执行成功');

                // 步骤2：调用iframe执行事件逻辑B
                console.log('📍 步骤2: 调用iframe执行事件逻辑B');
                console.log('   发送追踪上下文到iframe...');

                const currentContext = {
                    traceId: rootSpan.traceId,
                    spanId: rootSpan.spanId
                };

                const eventBResult = await this.sendMessageToIframe(
                    'EXECUTE_EVENT_B',
                    eventAResult,
                    currentContext
                );
                console.log('✅ 步骤2完成 - iframe事件B执行成功');
                console.log('   iframe返回结果:', eventBResult);

                // 步骤3：父页面执行服务逻辑D
                console.log('📍 步骤3: 父页面执行服务逻辑D');
                console.log(`   当前rootSpan: ${rootSpan.traceId}/${rootSpan.spanId}`);

                // 创建一个明确的子span来确保上下文传递
                const serviceDSpan = tracer.startSpan('🚀 parent_serviceLogicD', {
                    parentTraceId: rootSpan.traceId,
                    parentSpanId: rootSpan.spanId
                });

                const serviceDResult = await tracer.withSpan(serviceDSpan, async () => {
                    return await serviceLogicD_parent(eventBResult);
                });

                tracer.endSpan(serviceDSpan);
                console.log('✅ 步骤3完成 - 父页面服务D执行成功');

                const finalResult = {
                    success: true,
                    steps: {
                        step1_parentEventA: eventAResult,
                        step2_iframeEventB: eventBResult,
                        step3_parentServiceD: serviceDResult
                    },
                    traceId: rootSpan.traceId,
                    totalSteps: 3,
                    callChain: '父页面事件A → iframe事件B → iframe服务C → 父页面服务D'
                };

                console.log('🎉 === 跨iframe调用链测试完成 ===');
                console.log('📊 最终结果:', finalResult);
                console.log('🔍 请在调试面板中查看完整的调用链路图');

                tracer.endSpan(rootSpan);
                return finalResult;

            } catch (error) {
                rootSpan.attributes.error = error.message;
                tracer.endSpan(rootSpan);

                console.error('❌ === 跨iframe调用链测试失败 ===');
                console.error('🐛 错误:', error);

                throw error;
            }
        });
    }
}

// 创建全局通信管理器
const crossIframeCommunicator = new CrossIframeCommunicator();

/**
 * 创建iframe并初始化
 */
export function createTestIframe() {
    return new Promise((resolve, reject) => {
        // 创建iframe元素
        const iframe = document.createElement('iframe');
        iframe.src = '/iframe-child.html';
        iframe.style.cssText = `
            width: 100%;
            height: 400px;
            border: 2px solid #007bff;
            border-radius: 8px;
            margin: 20px 0;
        `;

        // 监听iframe加载完成
        iframe.onload = () => {
            console.log('[父页面] iframe加载完成，URL:', iframe.src);
            crossIframeCommunicator.setIframe(iframe);

            // 等待iframe内部初始化完成
            setTimeout(() => {
                console.log('[父页面] iframe初始化等待完成');
                resolve(iframe);
            }, 2000); // 增加等待时间
        };

        iframe.onerror = (error) => {
            console.error('[父页面] iframe加载失败:', error);
            reject(error);
        };

        // 添加到页面
        document.body.appendChild(iframe);
    });
}

/**
 * 测试跨iframe调用链
 */
export async function testCrossIframeChain() {
    console.log('--- 开始跨iframe调用链测试 ---');

    try {
        // 确保iframe已创建
        if (!crossIframeCommunicator.iframe) {
            console.log('创建测试iframe...');
            await createTestIframe();
        }

        // 执行跨iframe调用链
        const result = await crossIframeCommunicator.executeCrossIframeChain({
            testId: 'cross_iframe_' + Date.now(),
            source: 'parent_page',
            timestamp: new Date().toISOString()
        });

        return {
            success: true,
            result: result,
            message: '跨iframe调用链测试成功'
        };

    } catch (error) {
        console.error('跨iframe调用链测试失败:', error);
        return {
            success: false,
            error: error.message,
            message: '跨iframe调用链测试失败'
        };
    }
}

/**
 * 测试简单的跨iframe通信
 */
export async function testSimpleCrossIframe() {
    console.log('--- 开始简单跨iframe通信测试 ---');

    try {
        if (!crossIframeCommunicator.iframe) {
            await createTestIframe();
        }

        // 发送简单消息到iframe
        await crossIframeCommunicator.sendMessageToIframe('EXECUTE_EVENT_B', {
            test: 'simple_cross_iframe',
            timestamp: Date.now()
        });

        return {
            success: true,
            message: '简单跨iframe通信测试成功'
        };

    } catch (error) {
        console.error('简单跨iframe通信测试失败:', error);
        return {
            success: false,
            error: error.message,
            message: '简单跨iframe通信测试失败'
        };
    }
}

/**
 * 清理测试iframe
 */
export function cleanupTestIframe() {
    const iframes = document.querySelectorAll('iframe');
    iframes.forEach(iframe => {
        if (iframe.src.includes('iframe-child.html')) {
            iframe.remove();
        }
    });

    crossIframeCommunicator.iframe = null;
    console.log('[父页面] 测试iframe已清理');
}
