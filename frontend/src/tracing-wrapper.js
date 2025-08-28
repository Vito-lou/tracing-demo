import { tracer } from './sdk/index.js';

/**
 * 追踪包装器 - 零侵入的追踪方案
 * 通过包装函数的方式，在不修改业务代码的情况下添加追踪功能
 */

/**
 * 配置化的追踪策略
 */
const tracingConfig = {
    // 需要追踪的函数名模式
    patterns: [
        /^eventLogic_/,          // 事件逻辑函数
        /^serviceCall_/,         // 服务调用函数
        /^handleDeal/,           // 处理函数
        /ActionRunContext/,      // 动作执行上下文
        /EventLogicStrategy/,    // 事件逻辑策略
    ],
    
    // 需要追踪的动作类型
    actionTypes: [
        'EventLogic',
        'httpRequest',
        'useServiceLogic',
        'queryRecord',
        'updateRecord',
        'insertRecord',
        'deleteRecord'
    ],
    
    // 排除的函数（不需要追踪）
    excludes: [
        'constructor',
        'toString',
        'valueOf',
        'setVariables',
        'getVariables'
    ]
};

/**
 * 判断是否需要追踪
 */
function shouldTrace(functionName, options = {}) {
    // 强制追踪
    if (options.forceTrace) return true;
    
    // 强制跳过
    if (options.skipTrace) return false;
    
    // 检查排除列表
    if (tracingConfig.excludes.includes(functionName)) return false;
    
    // 检查动作类型
    if (options.actionType && tracingConfig.actionTypes.includes(options.actionType)) {
        return true;
    }
    
    // 检查函数名模式
    return tracingConfig.patterns.some(pattern => pattern.test(functionName));
}

/**
 * 核心包装函数 - wrapWithTracing
 * @param {Function} originalFunction - 原始函数
 * @param {string} spanName - Span名称
 * @param {Object} options - 追踪选项
 * @returns {Function} 包装后的函数
 */
export function wrapWithTracing(originalFunction, spanName, options = {}) {
    // 如果不需要追踪，直接返回原函数
    if (!shouldTrace(spanName, options)) {
        return originalFunction;
    }
    
    // 返回包装后的函数
    return async function tracedFunction(...args) {
        // 创建Span
        const span = tracer.startSpan(spanName, {
            functionName: spanName,
            ...options.attributes
        });
        
        console.log(`[追踪] 开始执行: ${spanName}`);
        
        // 在Span上下文中执行原函数
        return tracer.withSpan(span, async () => {
            try {
                const result = await originalFunction.apply(this, args);
                
                // 记录成功信息
                span.attributes.success = true;
                if (result && typeof result === 'object') {
                    span.attributes.resultType = Array.isArray(result) ? 'array' : 'object';
                }
                
                tracer.endSpan(span);
                console.log(`[追踪] 执行成功: ${spanName}`);
                
                return result;
            } catch (error) {
                // 记录错误信息
                span.attributes.error = error.message;
                span.attributes.success = false;
                
                tracer.endSpan(span);
                console.error(`[追踪] 执行失败: ${spanName}`, error);
                
                throw error;
            }
        });
    };
}

/**
 * 批量包装对象的方法
 * @param {Object} obj - 要包装的对象
 * @param {string} className - 类名
 * @param {Object} options - 包装选项
 * @returns {Object} 包装后的对象
 */
export function wrapObjectMethods(obj, className, options = {}) {
    const wrappedObj = { ...obj };
    
    // 获取对象的所有方法
    const methodNames = Object.getOwnPropertyNames(Object.getPrototypeOf(obj))
        .concat(Object.getOwnPropertyNames(obj))
        .filter(name => typeof obj[name] === 'function');
    
    methodNames.forEach(methodName => {
        if (methodName === 'constructor') return;
        
        const spanName = `${className}.${methodName}`;
        const originalMethod = obj[methodName];
        
        if (shouldTrace(spanName, options)) {
            wrappedObj[methodName] = wrapWithTracing(
                originalMethod.bind(obj), 
                spanName, 
                {
                    ...options,
                    attributes: {
                        className,
                        methodName,
                        ...options.attributes
                    }
                }
            );
        }
    });
    
    return wrappedObj;
}

/**
 * 包装事件解析器返回的函数数组
 * @param {Array} eventFunctions - 事件函数数组
 * @param {string} eventType - 事件类型
 * @returns {Array} 包装后的函数数组
 */
export function wrapEventFunctions(eventFunctions, eventType = 'unknown') {
    return eventFunctions.map((eventFn, index) => {
        const spanName = `${eventType}_event_${index}`;
        
        return wrapWithTracing(eventFn, spanName, {
            forceTrace: true, // 事件函数强制追踪
            attributes: {
                eventType,
                eventIndex: index
            }
        });
    });
}

/**
 * 包装动作执行上下文
 * @param {Object} ActionRunContextClass - 动作执行上下文类
 * @returns {Object} 包装后的类
 */
export function wrapActionRunContext(ActionRunContextClass) {
    return class TracedActionRunContext extends ActionRunContextClass {
        constructor(actionFuncName, config, context) {
            super(actionFuncName, config, context);
            this.actionFuncName = actionFuncName;
        }
        
        async execute() {
            const spanName = `ActionRunContext.${this.actionFuncName}`;
            
            const wrappedExecute = wrapWithTracing(
                super.execute.bind(this), 
                spanName, 
                {
                    forceTrace: true,
                    actionType: this.actionFuncName,
                    attributes: {
                        actionType: this.actionFuncName,
                        configKeys: Object.keys(this.config || {})
                    }
                }
            );
            
            return await wrappedExecute();
        }
    };
}

/**
 * 包装策略类
 * @param {Object} StrategyClass - 策略类
 * @param {string} strategyName - 策略名称
 * @returns {Object} 包装后的策略类
 */
export function wrapStrategy(StrategyClass, strategyName) {
    return class TracedStrategy extends StrategyClass {
        constructor(...args) {
            super(...args);
        }
        
        async run() {
            const spanName = `${strategyName}.run`;
            
            const wrappedRun = wrapWithTracing(
                super.run.bind(this), 
                spanName, 
                {
                    forceTrace: true,
                    attributes: {
                        strategyName
                    }
                }
            );
            
            return await wrappedRun();
        }
    };
}

/**
 * 智能包装函数 - 根据函数名自动判断是否需要包装
 * @param {Function} fn - 原函数
 * @param {string} name - 函数名（可选，会尝试从函数中提取）
 * @param {Object} options - 选项
 * @returns {Function} 可能被包装的函数
 */
export function smartWrap(fn, name, options = {}) {
    const functionName = name || fn.name || 'anonymous';
    
    // 动态生成的函数名检测
    if (functionName.match(/^(eventLogic_|serviceCall_|handleDeal)/)) {
        return wrapWithTracing(fn, functionName, {
            forceTrace: true,
            attributes: {
                dynamicGenerated: true,
                ...options.attributes
            }
        });
    }
    
    return wrapWithTracing(fn, functionName, options);
}

/**
 * 配置管理器
 */
export const tracingConfigManager = {
    addPattern(pattern) {
        tracingConfig.patterns.push(pattern);
    },
    
    addActionType(actionType) {
        tracingConfig.actionTypes.push(actionType);
    },
    
    addExclude(functionName) {
        tracingConfig.excludes.push(functionName);
    },
    
    removePattern(pattern) {
        const index = tracingConfig.patterns.findIndex(p => p.toString() === pattern.toString());
        if (index > -1) {
            tracingConfig.patterns.splice(index, 1);
        }
    },
    
    getConfig() {
        return { ...tracingConfig };
    },
    
    setConfig(newConfig) {
        Object.assign(tracingConfig, newConfig);
    }
};
