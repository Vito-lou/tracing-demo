<template>
  <div>
    <h1>Tracing Demo</h1>
    <button @click="handleSimpleClick">简单点击（纯前端）</button>
    <button @click="handleApiCall">调用API（前后端链路）</button>
    <button @click="showTrace">查看Trace数据</button>
    <button @click="handleConcurrentCalls">模拟多组件并发运行同一逻辑</button>
    <button @click="handleConcurrentApiCalls">模拟多组件并发运行API调用</button>
    <button @click="testComplexScenario">测试完整调用链（事件A→事件B→服务A→服务B）</button>
    <button @click="testConcurrentComponents">模拟多组件并发运行同一逻辑链</button>
    <button @click="testAsyncContext">测试异步上下文</button>
    <button @click="testRealScenario" style="background: #28a745; margin-top: 20px;">🎯 测试真实场景（页面编辑器）</button>
    <button @click="testComplexScenarioReal" style="background: #17a2b8;">🔄 测试复杂嵌套调用</button>
    <button @click="testPerformanceScenario" style="background: #ffc107; color: #000;">⚡ 性能测试（并发调用）</button>
    <button @click="testCrossIframeChain" style="background: #6f42c1; margin-top: 20px;">🖼️ 测试跨iframe调用链</button>
    <button @click="testSimpleCrossIframe" style="background: #e83e8c;">📡 测试简单跨iframe通信</button>
    <button @click="cleanupIframe" style="background: #6c757d;">🗑️ 清理测试iframe</button>
    <div v-if="results">
      <h3>执行结果：</h3>
      <div v-for="(result, index) in results" :key="index" class="result-item">
        <strong>{{ result.component }}:</strong>
        <span :class="{ success: result.success, error: !result.success }">
          {{ result.success ? '成功' : '失败' }}
        </span>
        <span v-if="result.result">- {{ result.result.status }}</span>
        <span v-if="result.error">- {{ result.error }}</span>
      </div>
    </div>
    <div v-if="traceData">
      <h3>Trace数据：</h3>
      <pre>{{ traceData }}</pre>
    </div>
  </div>
</template>

<script>
// 在App.vue的script部分顶部添加import
import axios from 'axios';
import { runLogic, simulateConcurrentComponents, eventLogicA } from './utils';
import { testRealScenario, testComplexScenario as testComplexScenarioReal, testPerformanceScenario } from './real-scenario-test.js';
import { testCrossIframeChain, testSimpleCrossIframe, cleanupTestIframe } from './cross-iframe-test.js';
export default {
  data() {
    return {
      traceData: null,
      results: []
    };
  },
  methods: {
    // 测试完整调用链
    async testComplexScenario() {
      this.results = null;
      try {
        console.log('--- 开始测试完整调用链 ---');
        const result = await eventLogicA(this.$tracer, '测试组件');
        this.results = [{
          component: '测试组件',
          success: true,
          result: result
        }];
        console.log('完整调用链测试完成:', result);
      } catch (error) {
        this.results = [{
          component: '测试组件',
          success: false,
          error: error.message
        }];
        console.error('调用链测试失败:', error);
      }
    },
    // 模拟多组件并发
    async testConcurrentComponents() {
      this.results = null;
      console.log('--- 开始模拟多组件并发 ---');
      try {
        const results = await simulateConcurrentComponents(this.$tracer);
        this.results = results;
        console.log('所有组件执行完成:', results);

        // 分析结果：检查是否有重复的traceId（不应该有）
        const traceIds = new Set();
        let hasDuplicates = false;

        results.forEach(result => {
          if (result.success && result.result) {
            if (traceIds.has(result.result.traceId)) {
              hasDuplicates = true;
            }
            traceIds.add(result.result.traceId);
          }
        });

        console.log(`共 ${traceIds.size} 个独立Trace, 重复: ${hasDuplicates ? '是' : '否'}`);
      } catch (error) {
        console.error('并发测试失败:', error);
      }
    },
    testAsyncContext() {
      console.log('测试异步上下文...');

      const span = this.$tracer.startSpan('test_trace', { test: 'value' });

      this.$tracer.withSpan(span, () => {
        const store = this.$tracer.asyncLocalStorage.getStore();
        console.log('同步上下文:', store);

        setTimeout(() => {
          const asyncStore = this.$tracer.asyncLocalStorage.getStore();
          console.log('异步上下文:', asyncStore);
          console.log('TraceID应该相同:', store?.traceId === asyncStore?.traceId);
        }, 100);
      });
    },
    handleSimpleClick() {
      const span = this.$tracer.startSpan('button_click', {
        buttonId: 'test-btn-1'
      });

      this.$tracer.withSpan(span, () => {
        setTimeout(() => {
          console.log('前端工作完成');
          this.$tracer.endSpan(span);
        }, 50);
      });
    },

    async handleApiCall() {
      const span = this.$tracer.startSpan('api_call_flow', {
        component: 'App',
        action: 'call_backend'
      });

      this.$tracer.withSpan(span, async () => {
        try {
          const response = await axios.get('http://localhost:3000/api/data');
          console.log('API响应:', response.data);
        } catch (error) {
          console.error('API调用失败:', error);
        } finally {
          this.$tracer.endSpan(span);
        }
      });
    },

    async handleConcurrentCalls() {
      const promises = [];

      for (let i = 1; i <= 5; i++) {
        // 多个并发调用，传入逻辑id i
        promises.push(runLogic(i, this.$tracer));
      }

      const results = await Promise.all(promises);
      console.log('所有逻辑完成:', results);
    },

    async handleConcurrentApiCalls() {
      const paramsList = [1, 2];
      const promises = paramsList.map(param => {
        const span = this.$tracer.startSpan('api_call', { param });
        return this.$tracer.withSpan(span, async () => {
          const res = await axios.get(`http://localhost:3000/api/data?param=${param}`);
          this.$tracer.endSpan(span);
          return res.data;
        });
      });

      const results = await Promise.all(promises);
      console.log(results);
    }
    ,
    async showTrace() {
      try {
        const response = await axios.get('http://localhost:3001/traces');
        this.traceData = JSON.stringify(response.data, null, 2);
      } catch (error) {
        console.error('获取Trace数据失败:', error);
      }
    },

    // 真实场景测试方法
    async testRealScenario() {
      this.results = null;
      try {
        console.log('--- 开始真实场景测试（页面编辑器模拟） ---');
        const result = await testRealScenario();

        this.results = [{
          component: '页面编辑器真实场景',
          success: result.success,
          result: result.success ? result.results : null,
          error: result.success ? null : result.error
        }];

        console.log('真实场景测试完成:', result);
      } catch (error) {
        this.results = [{
          component: '页面编辑器真实场景',
          success: false,
          error: error.message
        }];
        console.error('真实场景测试失败:', error);
      }
    },

    // 复杂嵌套调用测试
    async testComplexScenarioReal() {
      this.results = null;
      try {
        console.log('--- 开始复杂嵌套调用测试 ---');
        const result = await testComplexScenarioReal();

        this.results = [{
          component: '复杂嵌套调用',
          success: result.success,
          result: result.success ? result.result : null,
          error: result.success ? null : result.error
        }];

        console.log('复杂嵌套调用测试完成:', result);
      } catch (error) {
        this.results = [{
          component: '复杂嵌套调用',
          success: false,
          error: error.message
        }];
        console.error('复杂嵌套调用测试失败:', error);
      }
    },

    // 性能测试
    async testPerformanceScenario() {
      this.results = null;
      try {
        console.log('--- 开始性能测试（并发调用） ---');
        const result = await testPerformanceScenario();

        this.results = [{
          component: '性能测试',
          success: result.success,
          result: result.success ? {
            duration: `${result.duration}ms`,
            concurrency: result.concurrency,
            avgTime: `${(result.duration / result.concurrency).toFixed(2)}ms/call`
          } : null,
          error: result.success ? null : result.error
        }];

        console.log('性能测试完成:', result);
      } catch (error) {
        this.results = [{
          component: '性能测试',
          success: false,
          error: error.message
        }];
        console.error('性能测试失败:', error);
      }
    },

    // 跨iframe调用链测试
    async testCrossIframeChain() {
      this.results = null;
      try {
        console.log('--- 开始跨iframe调用链测试 ---');
        const result = await testCrossIframeChain();

        this.results = [{
          component: '跨iframe调用链',
          success: result.success,
          result: result.success ? {
            traceId: result.result?.traceId?.substr(0, 8) + '...',
            totalSteps: result.result?.totalSteps,
            message: result.message
          } : null,
          error: result.success ? null : result.error
        }];

        console.log('跨iframe调用链测试完成:', result);
      } catch (error) {
        this.results = [{
          component: '跨iframe调用链',
          success: false,
          error: error.message
        }];
        console.error('跨iframe调用链测试失败:', error);
      }
    },

    // 简单跨iframe通信测试
    async testSimpleCrossIframe() {
      this.results = null;
      try {
        console.log('--- 开始简单跨iframe通信测试 ---');
        const result = await testSimpleCrossIframe();

        this.results = [{
          component: '简单跨iframe通信',
          success: result.success,
          result: result.success ? { message: result.message } : null,
          error: result.success ? null : result.error
        }];

        console.log('简单跨iframe通信测试完成:', result);
      } catch (error) {
        this.results = [{
          component: '简单跨iframe通信',
          success: false,
          error: error.message
        }];
        console.error('简单跨iframe通信测试失败:', error);
      }
    },

    // 清理测试iframe
    cleanupIframe() {
      try {
        cleanupTestIframe();
        this.results = [{
          component: '清理iframe',
          success: true,
          result: { message: 'iframe已清理' }
        }];
      } catch (error) {
        this.results = [{
          component: '清理iframe',
          success: false,
          error: error.message
        }];
      }
    }
  }
};
</script>

<style>
.button-group {
  margin-bottom: 20px;
}

.button-group button {
  margin: 5px;
  padding: 10px 15px;
}

.result-item {
  margin: 5px 0;
  padding: 5px;
  border: 1px solid #ddd;
}

.success {
  color: green;
  font-weight: bold;
}

.error {
  color: red;
  font-weight: bold;
}
</style>