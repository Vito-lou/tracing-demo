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