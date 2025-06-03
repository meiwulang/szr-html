// WebSocket SDK - 通用版本

// 连接状态常量
export const CONNECTION_STATES = {
    DISCONNECTED: 'disconnected',
    CONNECTING: 'connecting',
    CONNECTED: 'connected',
    RECONNECTING: 'reconnecting',
    ERROR: 'error'
};

/**
 * WebSocket连接管理器
 */
class WebSocketManager {
    constructor(connectionId, options = {}) {
        this.connectionId = connectionId;
        
        // 默认配置
        this.config = {
            heartbeatInterval: 25000,
            maxReconnectAttempts: 5,
            reconnectDelay: 1000,
            autoReconnect: true,
            debug: false,
            timeout: 10000,
            ...options
        };
        
        // 状态管理
        this.state = {
            current: CONNECTION_STATES.DISCONNECTED,
            reconnectAttempts: 0,
            sessionId: null,
            lastError: null,
            connectTime: null,
            url: null
        };
        
        // 生命周期回调函数
        this.callbacks = {
            onConnecting: options.onConnecting || (() => {}),
            onConnected: options.onConnected || (() => {}),
            onDisconnected: options.onDisconnected || (() => {}),
            onReconnecting: options.onReconnecting || (() => {}),
            onError: options.onError || this._defaultErrorHandler,
            onMessage: options.onMessage || (() => {}),
            onHeartbeat: options.onHeartbeat || (() => {}),
            onStateChange: options.onStateChange || (() => {})
        };
        
        // 内部资源
        this.ws = null;
        this.reconnectTimer = null;
        this.heartbeatTimer = null;
        this.connectPromise = null;
        this.messageHandlers = new Map();
        
        // 绑定方法上下文
        this._bindMethods();
        
        this._log('WebSocket Manager created');
    }
    
    /**
     * 绑定方法上下文
     */
    _bindMethods() {
        const methods = [
            'connect', 'disconnect', 'send', 'reconnect', 
            'addMessageHandler', 'removeMessageHandler',
            'updateConfig', 'getState', 'isConnected'
        ];
        methods.forEach(method => {
            this[method] = this[method].bind(this);
        });
    }
    
    /**
     * 连接到WebSocket服务器
     * @param {string} url - WebSocket服务器URL
     * @param {Object} connectOptions - 连接选项
     * @returns {Promise<WebSocketManager>}
     */
    async connect(url, connectOptions = {}) {
        // 防止重复连接
        if (this.state.current === CONNECTION_STATES.CONNECTING) {
            this._log('Already connecting, waiting for current connection...');
            return this.connectPromise;
        }
        
        if (this.state.current === CONNECTION_STATES.CONNECTED) {
            this._log('Already connected');
            return Promise.resolve(this);
        }
        
        // 更新状态和URL
        this.state.url = url;
        this._updateState(CONNECTION_STATES.CONNECTING);
        
        // 创建连接Promise
        this.connectPromise = this._createConnection(url, connectOptions);
        
        try {
            await this.connectPromise;
            return this;
        } catch (error) {
            this.connectPromise = null;
            throw error;
        }
    }
    
    /**
     * 创建WebSocket连接
     * @param {string} url - WebSocket URL
     * @param {Object} options - 连接选项
     * @returns {Promise<void>}
     */
    _createConnection(url, options = {}) {
        return new Promise((resolve, reject) => {
            try {
                this._log(`Connecting to WebSocket server: ${url}`);
                
                // 触发连接中回调
                this._safeCallback('onConnecting', {
                    url,
                    connectionId: this.connectionId,
                    attempt: this.state.reconnectAttempts + 1,
                    timestamp: Date.now()
                });
                
                // 创建WebSocket实例
                this.ws = new WebSocket(url);
                
                // 设置连接超时
                const connectTimeout = setTimeout(() => {
                    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
                        this.ws.close();
                        reject(new Error('Connection timeout'));
                    }
                }, this.config.timeout);
                
                // 连接成功处理
                this.ws.onopen = (event) => {
                    clearTimeout(connectTimeout);
                    this._handleConnectionOpen(event);
                    resolve();
                };
                
                // 连接关闭处理
                this.ws.onclose = (event) => {
                    clearTimeout(connectTimeout);
                    this._handleConnectionClose(event);
                };
                
                // 连接错误处理
                this.ws.onerror = (error) => {
                    clearTimeout(connectTimeout);
                    this._handleConnectionError(error);
                    reject(error);
                };
                
                // 消息处理
                this.ws.onmessage = (event) => {
                    this._handleMessage(event);
                };
                
            } catch (error) {
                this._log(`Failed to create WebSocket connection: ${error.message}`, 'error');
                reject(error);
            }
        });
    }
    
    /**
     * 处理连接打开
     * @param {Event} event - 连接事件
     */
    _handleConnectionOpen(event) {
        this._log('WebSocket connection established');
        
        // 更新状态
        this.state.connectTime = Date.now();
        this.state.reconnectAttempts = 0;
        this.state.lastError = null;
        this._updateState(CONNECTION_STATES.CONNECTED);
        
        // 启动心跳
        this._startHeartbeat();
        
        // 触发连接成功回调
        this._safeCallback('onConnected', {
            connectionId: this.connectionId,
            sessionId: this.state.sessionId,
            url: this.state.url,
            timestamp: this.state.connectTime,
            event
        });
        
        this.connectPromise = null;
    }
    
    /**
     * 处理连接关闭
     * @param {CloseEvent} event - 关闭事件
     */
    _handleConnectionClose(event) {
        this._log(`WebSocket connection closed. Code: ${event.code}, Reason: ${event.reason}`);
        
        // 停止心跳
        this._stopHeartbeat();
        
        // 触发断开连接回调
        this._safeCallback('onDisconnected', {
            connectionId: this.connectionId,
            code: event.code,
            reason: event.reason,
            wasClean: event.wasClean,
            timestamp: Date.now(),
            event
        });
        
        // 判断是否需要重连
        const shouldReconnect = this._shouldReconnect(event);
        
        if (shouldReconnect) {
            this._updateState(CONNECTION_STATES.RECONNECTING);
            this._scheduleReconnect();
        } else {
            this._updateState(CONNECTION_STATES.DISCONNECTED);
            this.connectPromise = null;
        }
    }
    
    /**
     * 处理连接错误
     * @param {Event} error - 错误事件
     */
    _handleConnectionError(error) {
        this._log(`WebSocket connection error: ${error.message || 'Unknown error'}`, 'error');
        
        const errorObj = {
            connectionId: this.connectionId,
            error: error.message || 'WebSocket connection error',
            timestamp: Date.now(),
            state: { ...this.state },
            originalError: error
        };
        
        this.state.lastError = errorObj;
        this._updateState(CONNECTION_STATES.ERROR);
        
        // 触发错误回调
        this._safeCallback('onError', errorObj);
    }
    
    /**
     * 处理消息
     * @param {MessageEvent} event - 消息事件
     */
    _handleMessage(event) {
        try {
            const data = JSON.parse(event.data);
            
            // 处理心跳响应
            if (data.type === 'heartbeat_response' || data.type === 'pong') {
                this._log('Received heartbeat response');
                this._safeCallback('onHeartbeat', {
                    connectionId: this.connectionId,
                    timestamp: Date.now(),
                    data
                });
                return;
            }
            
            // 处理会话ID（兼容多种命名）
            if (data.type === 'session_id' || data.type === 'connection_id' || data.sessionId || data.connectionId) {
                this.state.sessionId = data.sessionId || data.connectionId || data.session_id || data.connection_id;
                this._log(`Received session ID: ${this.state.sessionId}`);
                return;
            }
            
            // 处理特定类型的消息
            if (this.messageHandlers.has(data.type)) {
                const handler = this.messageHandlers.get(data.type);
                handler(data, event);
            }
            
            // 触发通用消息回调
            this._safeCallback('onMessage', {
                connectionId: this.connectionId,
                messageType: data.type,
                data,
                timestamp: Date.now(),
                event
            });
            
            this._log(`Received message: ${data.type}`, data);
            
        } catch (error) {
            this._log(`Failed to parse message: ${error.message}`, 'error');
            
            // 触发原始消息回调（非JSON格式）
            this._safeCallback('onMessage', {
                connectionId: this.connectionId,
                messageType: 'raw',
                data: event.data,
                timestamp: Date.now(),
                event
            });
        }
    }
    
    /**
     * 判断是否应该重连
     * @param {CloseEvent} event - 关闭事件
     * @returns {boolean}
     */
    _shouldReconnect(event) {
        // 正常关闭不重连
        if (event.code === 1000 || event.code === 1001) {
            return false;
        }
        
        // 禁用自动重连
        if (!this.config.autoReconnect) {
            return false;
        }
        
        // 超过最大重连次数
        if (this.state.reconnectAttempts >= this.config.maxReconnectAttempts) {
            this._log('Max reconnect attempts reached');
            return false;
        }
        
        return true;
    }
    
    /**
     * 安排重连
     */
    _scheduleReconnect() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
        }
        
        const delay = Math.min(
            this.config.reconnectDelay * Math.pow(2, this.state.reconnectAttempts),
            30000
        );
        
        this._log(`Scheduling reconnect in ${delay}ms (attempt ${this.state.reconnectAttempts + 1}/${this.config.maxReconnectAttempts})`);
        
        // 触发重连回调
        this._safeCallback('onReconnecting', {
            connectionId: this.connectionId,
            attempt: this.state.reconnectAttempts + 1,
            maxAttempts: this.config.maxReconnectAttempts,
            delay,
            timestamp: Date.now()
        });
        
        this.reconnectTimer = setTimeout(() => {
            this.state.reconnectAttempts++;
            this.connect(this.state.url).catch(error => {
                this._log(`Reconnect attempt failed: ${error.message}`, 'error');
            });
        }, delay);
    }
    
    /**
     * 手动重连
     * @returns {Promise<WebSocketManager>}
     */
    async reconnect() {
        this._log('Manual reconnect triggered');
        
        // 先断开现有连接
        if (this.ws) {
            this.disconnect('Manual reconnect');
        }
        
        // 重置重连计数
        this.state.reconnectAttempts = 0;
        
        // 重新连接
        if (this.state.url) {
            return this.connect(this.state.url);
        } else {
            throw new Error('No URL available for reconnection');
        }
    }
    
    /**
     * 断开连接
     * @param {string} reason - 断开原因
     */
    disconnect(reason = 'User initiated disconnect') {
        this._log(`Disconnecting: ${reason}`);
        
        // 清理定时器
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
        this._stopHeartbeat();
        
        // 关闭WebSocket连接
        if (this.ws) {
            if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
                this.ws.close(1000, reason);
            }
            this.ws = null;
        }
        
        // 重置状态
        this.state.reconnectAttempts = 0;
        this.state.sessionId = null;
        this.state.lastError = null;
        this._updateState(CONNECTION_STATES.DISCONNECTED);
        
        this.connectPromise = null;
    }
    
    /**
     * 发送数据
     * @param {Object|String} data - 要发送的数据
     * @returns {boolean} 发送是否成功
     */
    send(data) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            return false;
        }
        
        try {
            if (data instanceof ArrayBuffer) {
                // 已经是ArrayBuffer，直接发送
                this.ws.send(data);
            } else if (data instanceof Int16Array || 
                       data instanceof Float32Array || 
                       data instanceof Uint8Array) {
                // 类型化数组，发送其底层buffer
                this.ws.send(data.buffer);
            } else if (typeof data === 'string') {
                // 字符串直接发送
                this.ws.send(data);
            } else {
                // 其他对象转为JSON字符串
                this.ws.send(JSON.stringify(data));
            }
            
            // console.log('数据发送成功', data);
            return true;
        } catch (error) {
            // console.error('发送数据失败:', error);
            return false;
        }
    }
    
    /**
     * 启动心跳
     */
    _startHeartbeat() {
        this._stopHeartbeat();
        
        this.heartbeatTimer = setInterval(() => {
            if (this.isConnected()) {
                this._log('Sending heartbeat');
                this.send({ type: 'heartbeat', timestamp: Date.now() });
            } else {
                this._log('Heartbeat stopped: connection not available');
                this._stopHeartbeat();
            }
        }, this.config.heartbeatInterval);
        
        this._log('Heartbeat started');
    }
    
    /**
     * 停止心跳
     */
    _stopHeartbeat() {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
            this._log('Heartbeat stopped');
        }
    }
    
    /**
     * 更新状态
     * @param {string} newState - 新状态
     */
    _updateState(newState) {
        const oldState = this.state.current;
        this.state.current = newState;
        
        this._log(`State changed: ${oldState} -> ${newState}`);
        
        // 触发状态变化回调
        this._safeCallback('onStateChange', {
            connectionId: this.connectionId,
            oldState,
            newState,
            timestamp: Date.now(),
            state: { ...this.state }
        });
    }
    
    /**
     * 添加消息处理器
     * @param {string} messageType - 消息类型
     * @param {Function} handler - 处理函数
     */
    addMessageHandler(messageType, handler) {
        if (typeof handler !== 'function') {
            throw new Error('Message handler must be a function');
        }
        
        this.messageHandlers.set(messageType, handler);
        this._log(`Message handler added for type: ${messageType}`);
    }
    
    /**
     * 移除消息处理器
     * @param {string} messageType - 消息类型
     */
    removeMessageHandler(messageType) {
        const removed = this.messageHandlers.delete(messageType);
        if (removed) {
            this._log(`Message handler removed for type: ${messageType}`);
        }
        return removed;
    }
    
    /**
     * 更新配置
     * @param {Object} newConfig - 新配置
     */
    updateConfig(newConfig) {
        const oldConfig = { ...this.config };
        this.config = { ...this.config, ...newConfig };
        
        this._log('Config updated', { oldConfig, newConfig });
        
        // 如果心跳间隔改变，重启心跳
        if (newConfig.heartbeatInterval && this.isConnected()) {
            this._startHeartbeat();
        }
    }
    
    /**
     * 获取当前状态
     * @returns {Object} 状态对象
     */
    getState() {
        return {
            ...this.state,
            isConnected: this.isConnected(),
            readyState: this.ws ? this.ws.readyState : WebSocket.CLOSED,
            config: { ...this.config }
        };
    }
    
    /**
     * 检查是否已连接
     * @returns {boolean}
     */
    isConnected() {
        return this.ws && this.ws.readyState === WebSocket.OPEN;
    }
    
    /**
     * 安全执行回调
     * @param {string} callbackName - 回调名称
     * @param {...any} args - 回调参数
     */
    _safeCallback(callbackName, ...args) {
        try {
            const callback = this.callbacks[callbackName];
            if (callback && typeof callback === 'function') {
                callback(...args);
            }
        } catch (error) {
            this._log(`Error in ${callbackName} callback: ${error.message}`, 'error');
        }
    }
    
    /**
     * 默认错误处理器
     * @param {Object} errorObj - 错误对象
     */
    _defaultErrorHandler(errorObj) {
        console.error(`[WebSocket ${errorObj.connectionId}] Error:`, errorObj);
    }
    
    /**
     * 日志方法
     * @param {string} message - 日志消息
     * @param {any} data - 日志数据
     * @param {string} level - 日志级别
     */
    _log(message, data = null, level = 'info') {
        if (this.config.debug) {
            const logMethod = console[level] || console.log;
            const prefix = `[WebSocket ${this.connectionId}]`;
            
            if (data) {
                logMethod(prefix, message, data);
            } else {
                logMethod(prefix, message);
            }
        }
    }
    
    /**
     * 销毁实例
     */
    destroy() {
        this._log('Destroying WebSocket Manager');
        
        // 断开连接
        this.disconnect('Manager destroyed');
        
        // 清理所有资源
        this.messageHandlers.clear();
        this.callbacks = {};
        
        // 重置状态
        this.state = {
            current: CONNECTION_STATES.DISCONNECTED,
            reconnectAttempts: 0,
            sessionId: null,
            lastError: null,
            connectTime: null,
            url: null
        };
    }
}

/**
 * WebSocket连接池管理器
 */
class WebSocketPool {
    constructor() {
        this.connections = new Map();
        this.defaultConfig = {
            heartbeatInterval: 25000,
            maxReconnectAttempts: 5,
            reconnectDelay: 1000,
            autoReconnect: true,
            debug: false,
            timeout: 10000
        };
    }
    
    /**
     * 创建或获取连接
     * @param {string} connectionId - 连接标识符
     * @param {Object} options - 连接选项
     * @returns {WebSocketManager}
     */
    getConnection(connectionId, options = {}) {
        if (!this.connections.has(connectionId)) {
            const config = { ...this.defaultConfig, ...options };
            const connection = new WebSocketManager(connectionId, config);
            this.connections.set(connectionId, connection);
        }
        
        return this.connections.get(connectionId);
    }
    
    /**
     * 检查连接是否存在
     * @param {string} connectionId - 连接标识符
     * @returns {boolean}
     */
    hasConnection(connectionId) {
        return this.connections.has(connectionId);
    }
    
    /**
     * 获取所有连接ID
     * @returns {string[]}
     */
    getConnectionIds() {
        return Array.from(this.connections.keys());
    }
    
    /**
     * 获取连接状态
     * @param {string} connectionId - 连接标识符
     * @returns {Object|null}
     */
    getConnectionState(connectionId) {
        const connection = this.connections.get(connectionId);
        return connection ? connection.getState() : null;
    }
    
    /**
     * 移除连接
     * @param {string} connectionId - 连接标识符
     */
    removeConnection(connectionId) {
        const connection = this.connections.get(connectionId);
        if (connection) {
            connection.destroy();
            this.connections.delete(connectionId);
        }
    }
    
    /**
     * 断开所有连接
     */
    disconnectAll() {
        this.connections.forEach(connection => {
            connection.disconnect('Pool shutdown');
        });
    }
    
    /**
     * 销毁连接池
     */
    destroy() {
        this.connections.forEach(connection => {
            connection.destroy();
        });
        this.connections.clear();
    }
}

// 全局连接池实例
const wsPool = new WebSocketPool();

// 导出主要接口
export default WebSocketManager;
export { wsPool as WebSocketPool };

// 便捷方法
export function createConnection(connectionId, options = {}) {
    return wsPool.getConnection(connectionId, options);
}

export function getConnection(connectionId) {
    return wsPool.hasConnection(connectionId) ? wsPool.getConnection(connectionId) : null;
}

export function removeConnection(connectionId) {
    return wsPool.removeConnection(connectionId);
}

export function disconnectAll() {
    return wsPool.disconnectAll();
}

export function getAllConnections() {
    return wsPool.getConnectionIds();
}

export function getConnectionState(connectionId) {
    return wsPool.getConnectionState(connectionId);
}