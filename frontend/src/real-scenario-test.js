import axios from 'axios';
import {
    eventListParser,
    eventExecFunc,
    transformSchema,
    MockRuntimeStore
} from './page-editor-engine.js';
import {
    wrapWithTracing,
    wrapEventFunctions,
    smartWrap
} from './tracing-wrapper.js';

/**
 * 真实场景测试 - 模拟页面编辑器的完整执行流程
 */

// 创建模拟的运行时上下文
const mockContext = new MockRuntimeStore();

// 模拟页面编辑器生成的动态函数
function eventLogic_234234(params) {
    console.log('[动态函数] eventLogic_234234 执行', params);
    return serviceCall_456789(params);
}

async function serviceCall_456789(params) {
    console.log('[动态函数] serviceCall_456789 执行', params);

    // 模拟一些同步处理
    await new Promise(resolve => setTimeout(resolve, 50));

    // 模拟调用后端服务 - 这里会触发axios拦截器
    try {
        const response = await axios.post('http://localhost:3000/api/service-a', {
            source: 'serviceCall_456789',
            data: 'from dynamic service call',
            params: params
        });

        console.log('[动态函数] serviceCall_456789 后端调用成功');
        return response.data;
    } catch (error) {
        console.error('[动态函数] serviceCall_456789 后端调用失败:', error);
        // 如果后端调用失败，返回模拟数据
        return { success: true, data: 'serviceCall fallback result', params };
    }
}

function handleDealA(orderData) {
    console.log('[业务函数] handleDealA 处理订单', orderData);
    return handleDealB(orderData);
}

function handleDealB(orderData) {
    console.log('[业务函数] handleDealB 处理订单详情', orderData);
    return {
        orderId: orderData.id,
        status: 'processed',
        timestamp: new Date().toISOString()
    };
}

// 模拟页面编辑器的配置数据
const mockPageSchema = {
    // 按钮组件配置
    submitButton: {
        'x-component': 'Button',
        'x-component-props': {
            // 点击事件配置
            onClick: [
                {
                    type: 'EventLogic',
                    config: {
                        logicId: 'eventLogic_234234',
                        logicType: 'business'
                    }
                },
                {
                    type: 'Action',
                    config: {
                        actionType: 'useServiceLogic',
                        serviceId: 'orderService',
                        params: { action: 'process' }
                    }
                }
            ],
            // 双击事件配置
            onDoubleClick: [
                {
                    type: 'Action',
                    config: {
                        actionType: 'queryRecord',
                        objectId: 'Order',
                        filter: 'status=pending'
                    }
                }
            ]
        }
    },

    // 表单组件配置
    orderForm: {
        'x-component': 'Form',
        'x-component-props': {
            onSubmit: [
                {
                    type: 'EventLogic',
                    config: {
                        logicId: 'handleDealA',
                        logicType: 'form'
                    }
                },
                {
                    type: 'Action',
                    config: {
                        actionType: 'updateRecord',
                        objectId: 'Order',
                        recordId: '12345',
                        values: { status: 'submitted' }
                    }
                }
            ]
        }
    }
};

/**
 * 真实场景测试函数
 */
export async function testRealScenario() {
    console.log('=== 开始真实场景测试 ===');

    try {
        // 1. 模拟页面编辑器解析配置
        console.log('\n1. 解析页面配置...');
        const parsedSchema = transformSchema.call(mockContext, mockPageSchema);
        console.log('parserd schema', parsedSchema)
        // 2. 获取按钮点击事件处理函数
        console.log('\n2. 获取事件处理函数...');
        const buttonClickHandlers = parsedSchema.submitButton?.onClick || [];
        const formSubmitHandlers = parsedSchema.orderForm?.onSubmit || [];

        // 3. 使用 wrapWithTracing 包装动态生成的函数
        console.log('\n3. 包装动态生成的函数...');
        const tracedEventLogic = smartWrap(eventLogic_234234, 'eventLogic_234234');
        const tracedServiceCall = smartWrap(serviceCall_456789, 'serviceCall_456789');
        const tracedHandleDealA = smartWrap(handleDealA, 'handleDealA');
        const tracedHandleDealB = smartWrap(handleDealB, 'handleDealB');

        // 4. 包装事件处理函数
        console.log('\n4. 包装事件处理函数...');
        const tracedButtonHandlers = wrapEventFunctions(buttonClickHandlers, 'button_click');
        const tracedFormHandlers = wrapEventFunctions(formSubmitHandlers, 'form_submit');

        // 5. 创建事件执行器
        console.log('\n5. 创建事件执行器...');
        const buttonClickExecutor = eventExecFunc(tracedButtonHandlers);
        const formSubmitExecutor = eventExecFunc(tracedFormHandlers);

        // 6. 模拟用户点击按钮
        console.log('\n6. 模拟用户点击按钮...');
        const buttonClickResult = await buttonClickExecutor('button_click_params', { userId: 123 });
        console.log('按钮点击结果:', buttonClickResult);

        // 7. 模拟表单提交
        console.log('\n7. 模拟表单提交...');
        const formData = { id: 'order_001', amount: 100, items: ['item1', 'item2'] };
        const formSubmitResult = await formSubmitExecutor(formData);
        console.log('表单提交结果:', formSubmitResult);

        // 8. 测试动态函数调用
        console.log('\n8. 测试动态函数调用...');
        const dynamicResult1 = await tracedEventLogic({ test: 'dynamic_call_1' });
        console.log('动态函数调用结果1:', dynamicResult1);

        const dynamicResult2 = await tracedServiceCall({ test: 'dynamic_call_2' });
        console.log('动态函数调用结果2:', dynamicResult2);

        // 9. 测试业务函数调用
        console.log('\n9. 测试业务函数调用...');
        const businessResult = await tracedHandleDealA({ id: 'order_002', status: 'pending' });
        console.log('业务函数调用结果:', businessResult);

        console.log('\n=== 真实场景测试完成 ===');

        return {
            success: true,
            results: {
                buttonClick: buttonClickResult,
                formSubmit: formSubmitResult,
                dynamicCall1: dynamicResult1,
                dynamicCall2: dynamicResult2,
                businessCall: businessResult
            }
        };

    } catch (error) {
        console.error('真实场景测试失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * 复杂场景测试 - 嵌套调用链
 */
export async function testComplexScenario() {
    console.log('=== 开始复杂场景测试 ===');

    // 模拟复杂的嵌套调用
    const complexEventConfig = [
        {
            type: 'EventLogic',
            config: {
                logicId: 'eventLogic_complex_001',
                logicType: 'complex',
                steps: [
                    { action: 'validate', target: 'form' },
                    { action: 'process', target: 'business' },
                    { action: 'notify', target: 'user' }
                ]
            }
        }
    ];

    try {
        // 解析复杂事件
        const complexHandlers = eventListParser(complexEventConfig, mockContext);

        // 包装处理函数
        const tracedComplexHandlers = wrapEventFunctions(complexHandlers, 'complex_event');

        // 创建执行器
        const complexExecutor = eventExecFunc(tracedComplexHandlers);

        // 执行复杂场景
        const complexResult = await complexExecutor({
            formData: { name: 'test', email: 'test@example.com' },
            businessRules: ['rule1', 'rule2'],
            notificationSettings: { email: true, sms: false }
        });

        console.log('复杂场景执行结果:', complexResult);
        console.log('=== 复杂场景测试完成 ===');

        return {
            success: true,
            result: complexResult
        };

    } catch (error) {
        console.error('复杂场景测试失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * 性能测试 - 大量并发调用
 */
export async function testPerformanceScenario() {
    console.log('=== 开始性能测试 ===');

    const startTime = Date.now();

    try {
        // 创建大量并发调用
        const promises = [];

        for (let i = 0; i < 10; i++) {
            const dynamicFunctionName = `eventLogic_perf_${i}`;

            // 动态创建函数
            const dynamicFunction = async (params) => {
                console.log(`[性能测试] ${dynamicFunctionName} 执行`, params);
                await new Promise(resolve => setTimeout(resolve, Math.random() * 100));
                return { functionName: dynamicFunctionName, result: `result_${i}` };
            };

            // 包装函数
            const tracedFunction = smartWrap(dynamicFunction, dynamicFunctionName);

            // 添加到并发执行列表
            promises.push(tracedFunction({ testId: i, timestamp: Date.now() }));
        }

        // 等待所有并发调用完成
        const results = await Promise.all(promises);

        const endTime = Date.now();
        const duration = endTime - startTime;

        console.log(`性能测试完成，耗时: ${duration}ms`);
        console.log('并发调用结果:', results);

        return {
            success: true,
            duration,
            results,
            concurrency: promises.length
        };

    } catch (error) {
        console.error('性能测试失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}
