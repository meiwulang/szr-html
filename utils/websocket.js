// WebSocket连接池模块

// 连接类型常量
export const WS_CONNECTION_TYPES = {
    DH: 'dh',      // 数字人连接
    OC: 'oc'       // 远控连接
};

// 连接池
const wsConnectionPool = new Map();

// 连接配置
const connectionConfigs = {
    [WS_CONNECTION_TYPES.DH]: {
        heartbeatInterval: 25000,
        maxReconnectAttempts: 5,
        reconnectDelay: 1000,
        autoReconnect: true
    },
    [WS_CONNECTION_TYPES.OC]: {
        heartbeatInterval: 25000,
        maxReconnectAttempts: 5,
        reconnectDelay: 1000,
        autoReconnect: true
    }
};

/**
 * 连接类 - 管理单个WebSocket连接
 */
class WebSocketConnection {
    constructor(connectionType, options = {}) {
        this.connectionType = connectionType;
        this.options = { ...connectionConfigs[connectionType], ...options };
        this.ws = null;
        this.url = null;
        this.connectionId = null;
        this.reconnectTimer = null;
        this.heartbeatTimer = null;
        this.reconnectAttempts = 0;
        this.connecting = false;
        this.messageHandlers = new Map();
        this.listeners = {
            onOpen: [],
            onClose: [],
            onError: [],
            onMessage: []
        };
    }

    /**
     * 连接到WebSocket服务器
     * @param {string} url - WebSocket服务器URL
     * @returns {Promise<WebSocket>}
     */
    connect(url) {
        // 如果已经连接或正在连接，则返回
        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            console.log(`[${this.connectionType}] WebSocket已连接或正在连接`);
            return Promise.resolve(this.ws);
        }

        // 如果正在进行连接操作，防止重复调用
        if (this.connecting) {
            console.log(`[${this.connectionType}] WebSocket正在连接中，请等待`);
            return Promise.reject(new Error('WebSocket正在连接中'));
        }

        // 设置连接标志
        this.connecting = true;
        this.url = url;

        return new Promise((resolve, reject) => {
            try {
                console.log(`[${this.connectionType}] 正在连接WebSocket服务器: ${url}`);

                // 创建新的WebSocket连接
                this.ws = new WebSocket(url);

                // 连接打开处理
                this.ws.onopen = (event) => {
                    console.log(`[${this.connectionType}] WebSocket连接已建立`);
                    this.connecting = false;
                    this.reconnectAttempts = 0;

                    // 启动心跳
                    this.startHeartbeat();

                    // 触发onOpen监听器
                    this.emit('onOpen', event);

                    resolve(this.ws);
                };

                // 连接关闭处理
                this.ws.onclose = (event) => {
                    console.log(`[${this.connectionType}] WebSocket连接已关闭，代码: ${event.code}, 原因: ${event.reason}`);
                    this.connecting = false;
                    this.stopHeartbeat();

                    // 触发onClose监听器
                    this.emit('onClose', event);

                    // 如果是正常关闭，不进行重连
                    if (event.code === 1000 || event.code === 1001 || !this.options.autoReconnect) {
                        console.log(`[${this.connectionType}] WebSocket正常关闭，不进行重连`);
                        return;
                    }

                    // 尝试重连
                    if (this.reconnectAttempts < this.options.maxReconnectAttempts) {
                        const delay = Math.min(this.options.reconnectDelay * (2 ** this.reconnectAttempts), 30000);
                        console.log(`[${this.connectionType}] WebSocket ${this.reconnectAttempts + 1}/${this.options.maxReconnectAttempts} 次重连将在 ${delay}ms 后尝试`);

                        this.reconnectTimer = setTimeout(() => {
                            this.reconnectAttempts++;
                            this.connect(this.url).catch(console.error);
                        }, delay);
                    } else {
                        console.log(`[${this.connectionType}] WebSocket重连次数已达上限，停止重连`);
                    }
                };

                // 连接错误处理
                this.ws.onerror = (error) => {
                    console.error(`[${this.connectionType}] WebSocket连接错误:`, error);
                    this.connecting = false;

                    // 触发onError监听器
                    this.emit('onError', error);

                    reject(error);
                };

                // 消息处理
                this.ws.onmessage = (event) => {
                    try {
                        const data = JSON.parse(event.data);

                        // 如果是心跳响应，不做特殊处理
                        if (data.type === 'heartbeat_response') {
                            console.log(`[${this.connectionType}] 收到心跳响应`);
                            return;
                        }

                        // 处理连接ID
                        if (data.type === 'connection_id') {
                            this.connectionId = data.connection_id;
                            console.log(`[${this.connectionType}] 收到WebSocket连接ID: ${this.connectionId}`);
                            return;
                        }

                        // 触发消息处理器
                        if (this.messageHandlers.has(data.type)) {
                            this.messageHandlers.get(data.type)(data);
                        }

                        // 触发通用消息监听器
                        this.emit('onMessage', data);

                        console.log(`[${this.connectionType}] 收到WebSocket消息:`, data);

                    } catch (e) {
                        console.error(`[${this.connectionType}] 处理WebSocket消息出错:`, e);
                    }
                };

            } catch (e) {
                console.error(`[${this.connectionType}] 创建WebSocket连接出错:`, e);
                this.connecting = false;
                reject(e);
            }
        });
    }

    /**
     * 开启心跳检测
     */
    startHeartbeat() {
        // 清除已有的心跳定时器
        this.stopHeartbeat();

        // 设置新的心跳定时器
        this.heartbeatTimer = setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                console.log(`[${this.connectionType}] 发送心跳包`);
                this.ws.send(JSON.stringify({ type: 'heartbeat' }));
            } else {
                console.warn(`[${this.connectionType}] 心跳检测：WebSocket未连接，停止心跳`);
                this.stopHeartbeat();
            }
        }, this.options.heartbeatInterval);
    }

    /**
     * 停止心跳检测
     */
    stopHeartbeat() {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
    }

    /**
     * 断开连接
     * @param {string} reason - 断开原因
     */
    disconnect(reason = 'User initiated disconnect') {
        // 停止重连和心跳
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this.stopHeartbeat();

        // 关闭WebSocket连接
        if (this.ws) {
            if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
                this.ws.close(1000, reason);
                console.log(`[${this.connectionType}] WebSocket连接已手动关闭`);
            }
            this.ws = null;
        }

        // 重置标志
        this.connecting = false;
        this.connectionId = null;
        this.reconnectAttempts = 0;
    }

    /**
     * 发送数据
     * @param {Object} data - 要发送的数据
     * @returns {boolean} 发送是否成功
     */
    send(data) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            console.error(`[${this.connectionType}] WebSocket未连接，无法发送数据`);
            return false;
        }

        try {
            this.ws.send(JSON.stringify(data));
            return true;
        } catch (e) {
            console.error(`[${this.connectionType}] WebSocket发送数据出错:`, e);
            return false;
        }
    }

    /**
     * 注册消息处理器
     * @param {string} messageType - 消息类型
     * @param {Function} handler - 处理函数
     */
    addMessageHandler(messageType, handler) {
        this.messageHandlers.set(messageType, handler);
    }

    /**
     * 移除消息处理器
     * @param {string} messageType - 消息类型
     */
    removeMessageHandler(messageType) {
        this.messageHandlers.delete(messageType);
    }

    /**
     * 添加事件监听器
     * @param {string} eventType - 事件类型
     * @param {Function} listener - 监听函数
     */
    addEventListener(eventType, listener) {
        if (this.listeners[eventType]) {
            this.listeners[eventType].push(listener);
        }
    }

    /**
     * 移除事件监听器
     * @param {string} eventType - 事件类型
     * @param {Function} listener - 监听函数
     */
    removeEventListener(eventType, listener) {
        if (this.listeners[eventType]) {
            const index = this.listeners[eventType].indexOf(listener);
            if (index !== -1) {
                this.listeners[eventType].splice(index, 1);
            }
        }
    }

    /**
     * 触发事件
     * @param {string} eventType - 事件类型
     * @param {*} data - 事件数据
     */
    emit(eventType, data) {
        if (this.listeners[eventType]) {
            this.listeners[eventType].forEach(listener => listener(data));
        }
    }

    /**
     * 获取连接状态
     * @returns {number} WebSocket readyState
     */
    getReadyState() {
        return this.ws ? this.ws.readyState : WebSocket.CLOSED;
    }

    /**
     * 是否已连接
     * @returns {boolean}
     */
    isConnected() {
        return this.ws && this.ws.readyState === WebSocket.OPEN;
    }
}

/**
 * 初始化WebSocket模块
 * @param {Object} options - 初始化选项
 */
export function init(options = {}) {
    // 更新连接配置
    if (options.configs) {
        Object.keys(options.configs).forEach(connType => {
            if (connectionConfigs[connType]) {
                Object.assign(connectionConfigs[connType], options.configs[connType]);
            }
        });
    }

    console.log('WebSocket连接池模块初始化完成');
}

/**
 * 创建或获取连接
 * @param {string} connectionType - 连接类型
 * @param {Object} options - 连接选项
 * @returns {WebSocketConnection}
 */
export function getConnection(connectionType, options = {}) {
    if (!wsConnectionPool.has(connectionType)) {
        const connection = new WebSocketConnection(connectionType, options);
        wsConnectionPool.set(connectionType, connection);
    }
    return wsConnectionPool.get(connectionType);
}

/**
 * 连接到数字人服务器
 * @param {string} sessionid - 会话ID
 * @param {Object} options - 连接选项
 * @returns {Promise<WebSocket>}
 */
export function connectDHServer(sessionid, options = {}) {
    const connection = getConnection(WS_CONNECTION_TYPES.DH, options);

    // 构建WebSocket服务器URL
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.host || window.location.host;
    const url = options.url || `${protocol}//${host}/ws?sessionid=${sessionid}`;

    // 设置UI更新监听器
    if (options.updateInfoDiv) {
        connection.addEventListener('onOpen', () => {
            updateInfoDiv('<span style="color:#2ec4b6">✓ 数字人服务连接已建立</span>');
        });

        connection.addEventListener('onClose', (event) => {
            if (event.code === 1000 || event.code === 1001) {
                updateInfoDiv('<span style="color:#ff9f1c">数字人服务连接已关闭</span>');
            } else {
                const currentAttempts = connection.reconnectAttempts;
                const maxAttempts = connection.options.maxReconnectAttempts;
                updateInfoDiv(`<span style="color:#ff9f1c">数字人服务连接断开，${currentAttempts}/${maxAttempts} 次重连中...</span>`);
            }
        });

        connection.addEventListener('onError', () => {
            updateInfoDiv('<span style="color:#f72585">❌ 数字人服务连接错误</span>');
        });
    }

    // 注册媒体消息处理器
    connection.addMessageHandler('media', (data) => {
        if (typeof handleMediaWebSocketMessage === 'function') {
            handleMediaWebSocketMessage(data);
        }
    });

    return connection.connect(url);
}

/**
 * 连接到远程控制服务器
 * @returns {Promise<WebSocket>}
 */
export function connectOCServer() {
    const connection = getConnection(WS_CONNECTION_TYPES.OC);

    // 更新UI显示
    updateInfoDiv('正在连接远程控制服务器...');

    const url = `ws://${window.ocHost}/ws/client`;

    // 设置监听器
    connection.addEventListener('onOpen', () => {
        updateInfoDiv('<span style="color:#2ec4b6">✓ 远程控制服务连接已建立</span>');

        // 添加断开连接按钮点击事件
        const disconnectBtn = document.getElementById('disconnect-ws-btn');
        if (disconnectBtn) {
            disconnectBtn.onclick = () => disconnectOCServer();
        }
    });

    connection.addEventListener('onClose', (event) => {
        if (event.code === 1000 || event.code === 1001) {
            updateInfoDiv('<span style="color:#ff9f1c">远程控制服务连接已关闭</span>');
        } else {
            const currentAttempts = connection.reconnectAttempts;
            const maxAttempts = connection.options.maxReconnectAttempts;
            updateInfoDiv(`<span style="color:#ff9f1c">远程控制服务连接断开，${currentAttempts}/${maxAttempts} 次重连中...</span>`);
        }
    });

    connection.addEventListener('onError', () => {
        updateInfoDiv('<span style="color:#f72585">❌ 远程控制服务连接错误</span>');
    });

    return connection.connect(url)
        .catch(error => {
            console.error('连接远程控制服务器失败:', error);
            updateInfoDiv(`<span style="color:#f72585">❌ 连接远程控制服务器失败: ${error.message}</span>`);
            throw error;
        });
}

/**
 * 断开数字人服务器连接
 */
export function disconnectDHServer() {
    const connection = wsConnectionPool.get(WS_CONNECTION_TYPES.DH);
    if (connection) {
        connection.disconnect();
        wsConnectionPool.delete(WS_CONNECTION_TYPES.DH);
    }
}

/**
 * 断开远程控制服务器连接
 */
export function disconnectOCServer() {
    const connection = wsConnectionPool.get(WS_CONNECTION_TYPES.OC);
    if (connection) {
        connection.disconnect();
        wsConnectionPool.delete(WS_CONNECTION_TYPES.OC);
    }

    updateInfoDiv('<span style="color:#ff9f1c">已断开与远程控制服务器的连接</span>');

    // 重置按钮事件
    const connectBtn = document.getElementById('connect-ws-btn');
    const disconnectBtn = document.getElementById('disconnect-ws-btn');

    if (connectBtn) {
        connectBtn.onclick = connectOCServer;
    }

    if (disconnectBtn) {
        disconnectBtn.onclick = null;
    }
}

/**
 * 断开所有连接
 */
export function disconnectAll() {
    wsConnectionPool.forEach((connection, type) => {
        connection.disconnect();
    });
    wsConnectionPool.clear();
}

/**
 * 通过指定连接发送数据
 * @param {string} connectionType - 连接类型
 * @param {Object} data - 要发送的数据
 * @returns {boolean} 发送是否成功
 */
export function sendData(connectionType, data) {
    const connection = wsConnectionPool.get(connectionType);
    if (!connection) {
        console.error(`连接类型 ${connectionType} 不存在`);
        return false;
    }
    return connection.send(data);
}

/**
 * 获取指定连接的状态
 * @param {string} connectionType - 连接类型
 * @returns {boolean} 是否已连接
 */
export function isConnected(connectionType) {
    const connection = wsConnectionPool.get(connectionType);
    return connection ? connection.isConnected() : false;
}

/**
 * 兼容原有的接口
 */
export function sendWebSocketData(data) {
    // 尝试使用DH连接发送，如果不存在则使用OC连接
    if (isConnected(WS_CONNECTION_TYPES.DH)) {
        return sendData(WS_CONNECTION_TYPES.DH, data);
    } else if (isConnected(WS_CONNECTION_TYPES.OC)) {
        return sendData(WS_CONNECTION_TYPES.OC, data);
    }
    console.error('没有可用的WebSocket连接');
    return false;
}

/**
 * 断开服务器连接（兼容原有接口）
 */
export function disconnectFromServer() {
    disconnectAll();
}

/**
 * 更新信息显示
 * @param {string} html - 要显示的HTML内容
 */
function updateInfoDiv(html) {
    if (elements.statusElement) {
        elements.statusElement = html;
    } else {
        console.warn("statusElement 不存在");
    }
}

// 导出连接类型常量
export { WS_CONNECTION_TYPES };