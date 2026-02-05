// 动态获取协议
window.protocol = window.location.protocol.replace(':', '');
// 动态获取主机地址
// window.host = window.location.host;

// 测试环境的host
window.host = "localhost:9999";

window.ocHost = "localhost:8000";

window.mediaHost = "localhost:8008";

window.asrHost = "localhost:10096/";

// 根据 protocol 动态判断 ws 协议
window.wsProtocol = window.protocol === 'https' ? 'wss' : 'ws';

console.log('协议:', window.protocol);
console.log('主机地址:', window.host);
console.log('WebSocket 协议:', window.wsProtocol);

export const STORAGE_NAMESPACE = {
    FACE_CONFIG: 'digitalHuman:face:config',
    FACE_PROFILES: 'digitalHuman:face:profiles'
};