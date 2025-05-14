# WebSocket Pool 模块使用文档

## 1. 导入模块

```javascript
import {
    init,
    connectDHServer,
    connectOCServer,
    disconnectDHServer,
    disconnectOCServer,
    sendData,
    isConnected,
    getConnection,
    WS_CONNECTION_TYPES
} from './websocket-pool.js';
```

## 2. 初始化模块（可选）

如果需要自定义配置，可以调用 `init()` 方法：

```javascript
init({
    configs: {
        dh: {
            heartbeatInterval: 30000, // 自定义心跳间隔
            maxReconnectAttempts: 10  // 自定义重连次数
        },
        oc: {
            reconnectDelay: 2000 // 自定义重连延迟
        }
    }
});
```

## 3. 建立连接

### 连接数字人服务器：

```javascript
const sessionid = 'your-session-id';
connectDHServer(sessionid)
    .then(ws => {
        console.log('数字人服务器连接成功');
    })
    .catch(error => {
        console.error('连接失败:', error);
    });
```

### 连接远程控制服务器：

```javascript
connectOCServer()
    .then(ws => {
        console.log('远程控制服务器连接成功');
    })
    .catch(error => {
        console.error('连接失败:', error);
    });
```

## 4. 发送消息

### 向数字人服务器发送数据：

```javascript
sendData(WS_CONNECTION_TYPES.DH, {
    type: 'message',
    content: 'Hello Digital Human'
});
```

### 向远程控制服务器发送数据：

```javascript
sendData(WS_CONNECTION_TYPES.OC, {
    type: 'command',
    action: 'start'
});
```

## 5. 检查连接状态

```javascript
if (isConnected(WS_CONNECTION_TYPES.DH)) {
    console.log('数字人服务器已连接');
}

if (isConnected(WS_CONNECTION_TYPES.OC)) {
    console.log('远程控制服务器已连接');
}
```

## 6. 添加消息监听器

### 获取连接实例：

```javascript
const dhConnection = getConnection(WS_CONNECTION_TYPES.DH);
```

### 添加特定类型消息处理器：

```javascript
dhConnection.addMessageHandler('response', (data) => {
    console.log('收到响应:', data);
});
```

### 添加事件监听器：

```javascript
dhConnection.addEventListener('onMessage', (data) => {
    console.log('收到消息:', data);
});

dhConnection.addEventListener('onClose', (event) => {
    console.log('连接关闭:', event);
});
```

## 7. 断开连接

```javascript
// 断开数字人连接
disconnectDHServer();

// 断开远程控制连接
disconnectOCServer();

// 断开所有连接
disconnectAll();
```

## 8. 兼容旧版接口

### 自动选择可用连接发送数据：

```javascript
sendWebSocketData({
    type: 'message',
    content: 'Hello'
});
```

### 断开所有连接：

```javascript
disconnectFromServer();
```

## 9. UI 集成

模块内置 UI 管理器，可自动更新界面状态。

### 自动更新 UI 状态：

```javascript
connectDHServer(sessionid, {
    updateInfoDiv: true  // 自动更新 id="info_div" 的元素
});
```

## 注意事项

- 模块使用单例模式，同一类型连接只存在一个实例。
- 支持自动重连，参数可配置。
- 内置心跳检测，保持连接活跃。
- 所有连接操作都是异步 Promise。
- 可自动更新 UI 状态（需配置 `updateInfoDiv`）。

## 10. 高级功能

### 自定义连接配置：

```javascript
const connection = getConnection(WS_CONNECTION_TYPES.DH, {
    heartbeatInterval: 20000,
    maxReconnectAttempts: 3,
    autoReconnect: false
});
```

### 批量 UI 更新

```javascript
import { updateInfoDiv, cancelPendingUIUpdates } from './websocket-pool.js';

// 更新 UI
updateInfoDiv('<span>状态更新</span>');

// 取消待处理的 UI 更新
cancelPendingUIUpdates();
```