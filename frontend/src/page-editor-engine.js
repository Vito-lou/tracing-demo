import axios from 'axios';

/**
 * 模拟页面编辑器的执行引擎
 * 还原真实的调用逻辑和动作执行
 */

// 模拟变量上下文
class MockRuntimeStore {
    constructor() {
        this.$variables = {
            model: {},
            page: {},
            eventParams: {}
        };
    }

    setVariables(key, value) {
        this.$variables[key] = value;
    }

    getVariables(key) {
        return this.$variables[key];
    }
}

// 模拟动作执行上下文
class ActionRunContext {
    constructor(actionFuncName, config, context) {
        this.actionFuncName = actionFuncName;
        this.config = config;
        this.context = context;
        this.strategy = null;
    }

    setStrategy(strategy) {
        this.strategy = strategy;
    }

    async execute() {
        if (this.strategy) {
            return await this.strategy.run();
        }
        
        // 默认执行逻辑
        return await this.executeAction();
    }

    async executeAction() {
        const { actionFuncName, config } = this;
        
        console.log(`[ActionRunContext] 执行动作: ${actionFuncName}`);
        
        // 模拟不同类型的动作执行
        switch (actionFuncName) {
            case 'httpRequest':
                return await this.executeHttpRequest();
            case 'useServiceLogic':
                return await this.executeServiceLogic();
            case 'queryRecord':
                return await this.executeQueryRecord();
            case 'updateRecord':
                return await this.executeUpdateRecord();
            default:
                console.log(`[ActionRunContext] 未知动作类型: ${actionFuncName}`);
                return null;
        }
    }

    async executeHttpRequest() {
        const { url, method = 'GET', data } = this.config;
        console.log(`[HTTP请求] ${method} ${url}`);
        
        // 模拟HTTP请求
        await new Promise(resolve => setTimeout(resolve, 100));
        return { success: true, data: 'http response data' };
    }

    async executeServiceLogic() {
        const { serviceId, params } = this.config;
        console.log(`[服务逻辑] 执行服务: ${serviceId}`);
        
        // 调用后端服务逻辑
        const response = await axios.post('http://localhost:3000/api/service-a', {
            serviceId,
            params,
            source: '页面编辑器'
        });
        
        return response.data;
    }

    async executeQueryRecord() {
        const { objectId, filter } = this.config;
        console.log(`[查询记录] 对象: ${objectId}, 筛选: ${filter}`);
        
        // 模拟数据查询
        await new Promise(resolve => setTimeout(resolve, 80));
        return {
            records: [
                { id: 1, name: '记录1' },
                { id: 2, name: '记录2' }
            ]
        };
    }

    async executeUpdateRecord() {
        const { objectId, recordId, values } = this.config;
        console.log(`[更新记录] 对象: ${objectId}, 记录ID: ${recordId}`);
        
        // 模拟数据更新
        await new Promise(resolve => setTimeout(resolve, 60));
        return { success: true, updatedId: recordId };
    }
}

// 模拟事件逻辑策略
class EventLogicStrategy {
    constructor(eventConfig, context) {
        this.eventConfig = eventConfig;
        this.context = context;
    }

    async run() {
        const { logicId, logicType } = this.eventConfig.config;
        console.log(`[事件逻辑] 执行逻辑: ${logicId}, 类型: ${logicType}`);
        
        // 模拟事件逻辑执行
        return await this.executeEventLogic();
    }

    async executeEventLogic() {
        const { logicId } = this.eventConfig.config;
        
        // 根据逻辑ID执行不同的逻辑
        if (logicId.startsWith('eventLogic_')) {
            return await this.executeEventA();
        } else if (logicId.startsWith('serviceCall_')) {
            return await this.executeServiceCall();
        }
        
        return null;
    }

    async executeEventA() {
        console.log('[事件逻辑A] 开始执行');
        
        // 模拟业务处理
        await new Promise(resolve => setTimeout(resolve, 50));
        
        // 调用事件逻辑B
        const resultB = await this.executeEventB();
        
        console.log('[事件逻辑A] 执行完成');
        return { eventA: 'completed', resultB };
    }

    async executeEventB() {
        console.log('[事件逻辑B] 开始执行');
        
        // 模拟业务处理
        await new Promise(resolve => setTimeout(resolve, 30));
        
        // 调用后端服务
        const response = await axios.post('http://localhost:3000/api/service-a', {
            source: '事件逻辑B',
            data: '来自页面编辑器的事件逻辑B'
        });
        
        console.log('[事件逻辑B] 执行完成');
        return response.data;
    }
}

// 事件解析器 - 模拟真实的 eventListParser
export const eventListParser = (eventLists, context) => {
    return eventLists.map((eventConfig) => {
        return async function actionFn(paramArgs) {
            console.log(`[事件解析器] 解析事件: ${eventConfig.type}`);
            
            const { type, config } = eventConfig;
            
            // 注入事件参数
            if (paramArgs.params) {
                context.setVariables('eventParams', paramArgs.params);
            }

            // 执行策略匹配
            const strategies = [
                {
                    condition: () => type === 'EventLogic',
                    strategy: new EventLogicStrategy(eventConfig, context)
                },
                {
                    condition: () => ['queryRecord', 'updateRecord', 'httpRequest', 'useServiceLogic'].includes(config.actionType),
                    strategy: {
                        run: async () => {
                            const actionRunContext = new ActionRunContext(config.actionType, config, context);
                            return await actionRunContext.execute();
                        }
                    }
                }
            ];

            const matchStrategy = strategies.find(s => s.condition());
            
            if (matchStrategy) {
                return await matchStrategy.strategy.run();
            }
            
            console.log(`[事件解析器] 未匹配到策略: ${type}`);
            return null;
        };
    });
};

// 事件执行函数 - 模拟真实的 eventExecFunc
export const eventExecFunc = (events, extraParams) => {
    return async function mergePromise(...args) {
        console.log('[事件执行器] 开始执行事件链');
        
        const results = [];
        
        for (const eventFn of events) {
            try {
                const result = await eventFn({
                    params: args,
                    ...extraParams
                });
                
                if (result === 'stop') {
                    console.log('[事件执行器] 遇到停止信号，终止执行');
                    break;
                }
                
                results.push(result);
            } catch (error) {
                console.error('[事件执行器] 事件执行失败:', error);
                throw error;
            }
        }
        
        console.log('[事件执行器] 事件链执行完成');
        return results;
    };
};

// 模拟页面编辑器的配置转换
export const transformSchema = function(properties = {}) {
    const context = this; // MockRuntimeStore 实例
    
    const result = {};
    
    Object.keys(properties).forEach((key) => {
        const item = properties[key];
        if (!item) return;
        
        const props = item['x-component-props'] || {};
        const eventList = Object.keys(props).filter(prop => prop.startsWith('on'));
        
        if (eventList.length > 0) {
            result[key] = {
                ...Object.fromEntries(
                    eventList.map(eventName => [
                        eventName, 
                        eventListParser(props[eventName], context)
                    ])
                )
            };
        }
    });
    
    return result;
};

// 导出模拟的运行时存储
export { MockRuntimeStore };
