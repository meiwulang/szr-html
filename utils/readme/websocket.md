# WebSocket 工具使用手册

## 简介

这是一个基于原生WebSocket的封装工具，提供了更好的生命周期管理、自动重连、心跳检测等功能。主要用于管理与不同服务器的WebSocket连接。

## 基本用法

### 1. 导入必要的模块

```javascript
import WebSocketManager, { 
    createConnection,
    CONNECTION_STATES 
} from './utils/websocket.js';

// 定义连接类型常量
const CONNECTION_TYPES = {
    DIGITAL_HUMAN: 'dh',
    REMOTE_CONTROL: 'oc',
    SPEECH_RECOGNITION: 'asr'
};
```

### 2. 创建连接实例

```javascript
// 存储连接实例
let wsConnection = null;

// 创建新的连接
wsConnection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, {
    debug: true,  // 启用调试日志
    onConnecting: (data) => {
        console.log('连接中:', data);
    },
    onConnected: (data) => {
        console.log('连接成功:', data);
    },
    onDisconnected: (data) => {
        console.log('连接断开:', data);
    },
    onError: (error) => {
        console.error('连接错误:', error);
    },
    onMessage: (data) => {
        console.log('收到消息:', data);
    }
});

// 连接到服务器
await wsConnection.connect('ws://your-server-url');
```

### 3. 配置选项

WebSocket工具支持多种配置方式，可以在创建连接时传入配置，也可以通过全局默认配置。

#### 3.1 默认配置

```javascript
const defaultConfig = {
    heartbeatInterval: 25000,    // 心跳间隔(ms)
    maxReconnectAttempts: 5,     // 最大重连次数
    reconnectDelay: 1000,        // 重连延迟(ms)
    autoReconnect: true,         // 是否自动重连
    debug: false,                // 是否启用调试日志
    timeout: 10000               // 连接超时时间(ms)
};
```

#### 3.2 创建连接时配置

```javascript
// 方式1: 直接在createConnection时传入配置
const connection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, {
    debug: true,
    heartbeatInterval: 30000,
    maxReconnectAttempts: 3,
    // ... 其他配置
});

// 方式2: 预定义配置对象
const wsConfig = {
    debug: true,
    heartbeatInterval: 30000,
    onConnected: (data) => {
        console.log('连接成功:', data);
        updateStatus('连接成功');
    },
    onError: (error) => {
        console.error('连接错误:', error);
        handleError(error);
    }
};
const connection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, wsConfig);

// 方式3: 从环境变量或配置文件加载
const envConfig = {
    heartbeatInterval: process.env.WS_HEARTBEAT_INTERVAL || 25000,
    maxReconnectAttempts: process.env.WS_MAX_RECONNECT_ATTEMPTS || 5,
    debug: process.env.WS_DEBUG === 'true'
};
const connection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, envConfig);
```

#### 3.3 动态更新配置

```javascript
// 创建连接后更新配置
connection.updateConfig({
    heartbeatInterval: 60000,
    debug: true
});
```

#### 3.4 配置项说明

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| heartbeatInterval | number | 25000 | 心跳包发送间隔(毫秒) |
| maxReconnectAttempts | number | 5 | 最大重连尝试次数 |
| reconnectDelay | number | 1000 | 重连延迟时间(毫秒) |
| autoReconnect | boolean | true | 是否自动重连 |
| debug | boolean | false | 是否启用调试日志 |
| timeout | number | 10000 | 连接超时时间(毫秒) |

#### 3.5 回调函数配置

```javascript
const callbacks = {
    onConnecting: (data) => {
        // 连接中的回调
        // data: { url, connectionId, attempt, timestamp }
        updateStatus('正在连接...');
    },
    onConnected: (data) => {
        // 连接成功的回调
        // data: { connectionId, sessionId, url, timestamp, event }
        updateStatus('连接成功');
        startHeartbeat();
    },
    onDisconnected: (data) => {
        // 连接断开的回调
        // data: { connectionId, code, reason, wasClean, timestamp, event }
        updateStatus('连接断开');
        stopHeartbeat();
    },
    onError: (error) => {
        // 错误处理回调
        // error: { connectionId, error, timestamp, state, originalError }
        handleError(error);
        showErrorNotification(error.message);
    },
    onMessage: (data) => {
        // 消息处理回调
        // data: { connectionId, messageType, data, timestamp, event }
        handleMessage(data);
        updateUI(data);
    },
    onStateChange: (data) => {
        // 状态变化回调
        // data: { connectionId, oldState, newState, timestamp, state }
        updateConnectionState(data.newState);
    }
};

// 使用回调配置创建连接
const connection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, {
    ...defaultConfig,
    ...callbacks
});
```

#### 3.6 实际应用示例

```javascript
// 1. 远程控制连接配置
const ocConfig = {
    debug: true,
    heartbeatInterval: 30000,
    onConnecting: (data) => {
        updateOCStatusHTML('<span style="color: #2ec4b6;">正在连接远程控制服务器...</span>');
    },
    onConnected: (data) => {
        updateOCStatusHTML('<span style="color: green;">远程控制连接成功...</span>');
        showToast('远程控制连接成功');
    },
    onDisconnected: (data) => {
        updateOCStatusHTML('<span style="color: red;">远程控制连接断开...</span>');
    },
    onMessage: (data) => {
        updateOCStatusHTML(`<span style="color: blue;">收到远控消息: ${data.data.message}</span>`);
        handleOCMessage(data);
    }
};

// 2. 语音识别连接配置
const asrConfig = {
    debug: true,
    autoReconnect: true,
    maxReconnectAttempts: 3,
    onConnected: (data) => {
        updateASRStatusHTML('<span style="color: green;">ASR连接成功...</span>');
        startVoiceRecognition();
    },
    onMessage: (data) => {
        handleASRResult(data);
        updateTranscription(data);
    }
};

// 3. 数字人连接配置
const dhConfig = {
    debug: true,
    timeout: 15000,
    onConnected: (data) => {
        console.log('数字人连接成功:', data);
        initializeDigitalHuman();
    },
    onMessage: (data) => {
        handleDigitalHumanResponse(data);
    }
};

// 创建连接
const ocConnection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, ocConfig);
const asrConnection = createConnection(CONNECTION_TYPES.SPEECH_RECOGNITION, asrConfig);
const dhConnection = createConnection(CONNECTION_TYPES.DIGITAL_HUMAN, dhConfig);
```

### 4. 生命周期回调

```javascript
{
    onConnecting: (data) => {
        // 连接中
        // data: { url, connectionId, attempt, timestamp }
    },
    onConnected: (data) => {
        // 连接成功
        // data: { connectionId, sessionId, url, timestamp, event }
    },
    onDisconnected: (data) => {
        // 连接断开
        // data: { connectionId, code, reason, wasClean, timestamp, event }
    },
    onError: (error) => {
        // 连接错误
        // error: { connectionId, error, timestamp, state, originalError }
    },
    onMessage: (data) => {
        // 收到消息
        // data: { connectionId, messageType, data, timestamp, event }
    }
}
```

### 5. 连接状态

```javascript
// 获取连接状态
const state = wsConnection.getState();

// 可用的状态
CONNECTION_STATES.DISCONNECTED  // 已断开
CONNECTION_STATES.CONNECTING    // 连接中
CONNECTION_STATES.CONNECTED     // 已连接
CONNECTION_STATES.RECONNECTING  // 重连中
CONNECTION_STATES.ERROR        // 错误
```

### 6. 发送消息

```javascript
// 发送JSON数据
wsConnection.send({
    type: 'chat',
    content: 'Hello'
});

// 发送文本数据
wsConnection.send('Hello');
```

### 7. 断开连接

```javascript
// 断开单个连接
wsConnection.disconnect('用户手动断开');
wsConnection = null;

// 断开所有连接
import { disconnectAll } from './utils/websocket.js';
disconnectAll();
```

## 最佳实践

### 1. 连接管理

```javascript
// 存储不同类型的连接实例
let ocConnection = null;
let dhConnection = null;
let asrConnection = null;

// 创建连接函数
async function connectOCServer() {
    try {
        if (!ocConnection) {
            ocConnection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, {
                debug: true,
                onConnected: (data) => {
                    console.log('远程控制连接成功:', data);
                    updateStatus('连接成功');
                },
                // ... 其他回调
            });
        }
        
        await ocConnection.connect('ws://your-server/ws');
    } catch (error) {
        console.error('连接失败:', error);
        throw error;
    }
}

// 断开所有连接
function disconnectAllConnections() {
    [ocConnection, dhConnection, asrConnection].forEach(conn => {
        if (conn) {
            conn.disconnect('用户停止连接');
            conn = null;
        }
    });
}
```

### 2. 错误处理

```javascript
try {
    await connectOCServer();
} catch (error) {
    console.error('连接失败:', error);
    showToast('连接失败: ' + error.message);
}
```

### 3. 状态更新

```javascript
onConnecting: (data) => {
    updateStatusHTML('<span style="color: #2ec4b6;">正在连接服务器...</span>');
},
onConnected: (data) => {
    updateStatusHTML('<span style="color: green;">连接成功</span>');
},
onDisconnected: (data) => {
    updateStatusHTML('<span style="color: red;">连接断开</span>');
}
```

## 注意事项

1. 创建连接前先检查是否已存在连接实例
2. 断开连接后记得将连接实例设为null
3. 使用try-catch处理连接错误
4. 合理设置心跳间隔和重连参数
5. 在组件卸载时记得断开连接

## API参考

### WebSocketManager

- `connect(url)`: 连接到服务器
- `disconnect(reason)`: 断开连接
- `send(data)`: 发送数据
- `getState()`: 获取连接状态
- `isConnected()`: 检查是否已连接
- `reconnect()`: 手动重连

### 工具函数

- `createConnection(connectionId, options)`: 创建连接实例
- `getConnection(connectionId)`: 获取已存在的连接
- `removeConnection(connectionId)`: 移除连接
- `disconnectAll()`: 断开所有连接
- `getAllConnections()`: 获取所有连接ID
- `getConnectionState(connectionId)`: 获取指定连接的状态
