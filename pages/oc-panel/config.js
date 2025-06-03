// 动态获取协议
window.protocol = window.location.protocol.replace(':', '');
// 动态获取主机地址
// window.host = window.location.host;

// 测试环境的host
window.host = "110.42.226.136:8000";

window.ochost = "110.42.226.136:8000";
// 根据当前页面的协议动态判断 ws 协议
window.wsProtocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
// WebSocket地址