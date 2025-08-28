import { createApp } from 'vue'
import App from './App.vue'
import { tracer } from './sdk/index'
import 'zone.js'; // 确保导入zone.js

// 初始化SDK
tracer.instrumentAxios();

const app = createApp(App);
// 将tracer添加到全局属性，以便组件使用
app.config.globalProperties.$tracer = tracer;

app.mount('#app');