import * as faceDetection from './face_detection.js';
import { setStorage, getStorage } from '../../utils/storage.js';
import { matchWakeWordByPinyin } from './wake_words.js';

// 存储命名空间
const STORAGE_NAMESPACE = {
    ASR_CONFIG: 'digitalHuman:asr:config',
    ASR_HISTORY: 'digitalHuman:asr:history',
};

// 事件类型常量
export const ASR_EVENTS = {
    RESULT: 'asr:result',           // 有新的识别结果
    FINAL_RESULT: 'asr:finalResult', // 最终识别结果
    ERROR: 'asr:error',             // 识别错误
    STATUS_CHANGE: 'asr:statusChange' // 状态变化
};

// ASR状态
export const ASR_STATUS = {
    IDLE: 'idle',           // 空闲状态
    CONNECTING: 'connecting', // 正在连接
    CONNECTED: 'connected',   // 已连接
    LISTENING: 'listening',   // 正在监听
    PROCESSING: 'processing', // 正在处理
    ERROR: 'error'           // 错误状态
};

// 配置
let asrConfig = {
    maxTextLength: 500,      // 最大文本长度
    micMuteDuration: 5000,  // 麦克风静音时间(ms)
    useWakeWord: true,      // 是否使用唤醒词
    mode: '2pass-offline'   // ASR模式
};

// 状态变量
let currentStatus = ASR_STATUS.IDLE;
let recognitionText = '';    // 当前识别文本
let offlineText = '';        // 离线识别文本
let eventCallbacks = {};     // 事件回调

/**
 * 初始化ASR模块
 * @param {Object} config - 配置项
 * @param {number} [config.maxTextLength] - 最大文本长度
 * @param {number} [config.micMuteDuration] - 麦克风静音时间(ms)
 * @param {boolean} [config.useWakeWord] - 是否使用唤醒词
 * @param {string} [config.mode] - ASR模式
 */
export function initASR(config = {}) {
    // 合并配置
    asrConfig = { ...asrConfig, ...config };
    
    // 尝试从存储加载配置
    try {
        const savedConfig = getStorage(STORAGE_NAMESPACE.ASR_CONFIG);
        if (savedConfig && typeof savedConfig === 'object') {
            asrConfig = { ...asrConfig, ...savedConfig };
        }
    } catch (err) {
        console.error('加载ASR配置失败:', err);
    }
    
    // 重置状态
    recognitionText = '';
    offlineText = '';
    currentStatus = ASR_STATUS.IDLE;
    
    // 触发状态变化事件
    triggerEvent(ASR_EVENTS.STATUS_CHANGE, { status: currentStatus });
}

/**
 * 设置ASR配置
 * @param {Object} config - 新的配置
 */
export function setASRConfig(config) {
    asrConfig = { ...asrConfig, ...config };
    
    // 保存配置到存储
    try {
        setStorage(STORAGE_NAMESPACE.ASR_CONFIG, asrConfig);
    } catch (err) {
        console.error('保存ASR配置失败:', err);
    }
}

/**
 * 获取当前ASR配置
 * @returns {Object} 当前配置
 */
export function getASRConfig() {
    return { ...asrConfig };
}

/**
 * 添加事件监听
 * @param {string} eventType - 事件类型，见ASR_EVENTS
 * @param {Function} callback - 回调函数
 * @returns {Function} 移除监听器的函数
 */
export function addASREventListener(eventType, callback) {
    if (!eventCallbacks[eventType]) {
        eventCallbacks[eventType] = [];
    }
    eventCallbacks[eventType].push(callback);
    
    // 返回移除监听器的函数
    return () => {
        removeASREventListener(eventType, callback);
    };
}

/**
 * 移除事件监听
 * @param {string} eventType - 事件类型
 * @param {Function} callback - 回调函数
 */
export function removeASREventListener(eventType, callback) {
    if (eventCallbacks[eventType]) {
        eventCallbacks[eventType] = eventCallbacks[eventType].filter(cb => cb !== callback);
    }
}

/**
 * 触发事件
 * @param {string} eventType - 事件类型
 * @param {Object} data - 事件数据
 * @private
 */
function triggerEvent(eventType, data) {
    if (eventCallbacks[eventType]) {
        eventCallbacks[eventType].forEach(callback => {
            try {
                callback(data);
            } catch (err) {
                console.error(`执行事件回调 ${eventType} 出错:`, err);
            }
        });
    }
}

/**
 * 处理WebSocket接收到的ASR消息
 * @param {string} data - WebSocket接收到的消息数据
 * @returns {Object} 处理后的ASR结果
 */
export function processASRMessage(data) {
    try {
        // 解析数据
        const jsonData = typeof data === 'string' ? JSON.parse(data) : data;
        const text = jsonData.text || '';
        const mode = jsonData.mode || asrConfig.mode;
        // const isFinal = jsonData.is_final || false;
        const isFinal = true;
        const timestamp = jsonData.timestamp || Date.now();
        
        // 检查文本长度限制
        if (recognitionText.length > asrConfig.maxTextLength) {
            recognitionText = '';
            offlineText = '';
            triggerEvent(ASR_EVENTS.STATUS_CHANGE, { 
                status: currentStatus,
                message: '识别文本已超过最大长度，已自动清空'
            });
        }
        
        // 根据不同模式处理文本
        let processedText = '';
        
        if (mode === '2pass-offline' || mode === 'offline') {
            processedText = text.replace(/ +/g, '');
            offlineText = processedText + '\n';
            recognitionText = offlineText;
            
            // 设置状态为处理中
            updateStatus(ASR_STATUS.PROCESSING);
            
            // 处理最终结果
            if (isFinal) {
                const result = {
                    text: processedText,
                    timestamp,
                    isFinal: true,  // 明确设置为true
                    mode
                };
                
                // 检查唤醒词
                if (asrConfig.useWakeWord) {
                    const wakeWordMatch = matchWakeWordByPinyin(processedText);
                    if (wakeWordMatch) {
                        result.wakeWord = wakeWordMatch;
                    }
                }
                
                // 触发最终结果事件
                triggerEvent(ASR_EVENTS.FINAL_RESULT, result);
                return result;
            }
        } else {
            // 在线模式，累加文本
            processedText = text;
            recognitionText = recognitionText + processedText;
        }
        
        // 触发结果事件 - 对于非最终结果也设置isFinal标志为false
        const result = {
            text: processedText,
            fullText: recognitionText,
            timestamp,
            isFinal: false,  // 明确设置为false
            mode
        };
        triggerEvent(ASR_EVENTS.RESULT, result);
        return result;
        
    } catch (err) {
        console.error('处理ASR消息出错:', err);
        triggerEvent(ASR_EVENTS.ERROR, { 
            error: err,
            message: '处理ASR消息失败' 
        });
        return null;
    }
}

/**
 * 更新ASR状态
 * @param {string} status - 新状态
 * @param {Object} additionalData - 附加数据
 * @private
 */
function updateStatus(status, additionalData = {}) {
    if (currentStatus !== status) {
        currentStatus = status;
        triggerEvent(ASR_EVENTS.STATUS_CHANGE, {
            status,
            ...additionalData
        });
    }
}

/**
 * 清空识别文本
 */
export function clearRecognitionText() {
    recognitionText = '';
    offlineText = '';
    triggerEvent(ASR_EVENTS.STATUS_CHANGE, {
        status: currentStatus,
        message: '已清空识别文本'
    });
}

/**
 * 获取当前识别文本
 * @returns {string} 当前识别文本
 */
export function getCurrentText() {
    return recognitionText;
}

/**
 * 获取当前ASR状态
 * @returns {string} 当前状态
 */
export function getASRStatus() {
    return currentStatus;
}

/**
 * 处理最终ASR结果并发送到后端
 * @param {string} text - 识别文本
 * @param {Object} options - 选项
 * @param {Function} onSuccess - 成功回调
 * @param {Function} onError - 错误回调
 */
export function handleFinalASRResult(text, options = {}, onSuccess = null, onError = null) {
    if (!text || typeof text !== 'string' || !text.trim()) {
        console.log('收到空的ASR结果，跳过处理');
        if (onError) onError(new Error('空的ASR结果'));
        return;
    }
    
    // 触发事件
    triggerEvent(ASR_EVENTS.FINAL_RESULT, {
        text,
        isFinal: true,
        timestamp: Date.now(),
        options
    });
    
    // 如果提供了成功回调，则调用
    if (onSuccess) {
        onSuccess({
            text,
            timestamp: Date.now()
        });
    }
}

/**
 * 直接从JSON格式的数组中获取热词
 * @param {Array|Object} hotWords - 包含热词和权重的数组或对象
 * 格式可以是：
 * 1. 对象形式: {"关键词1": 权重1, "关键词2": 权重2}
 * 2. 数组形式: [{word: "关键词1", weight: 权重1}, {word: "关键词2", weight: 权重2}]
 * @returns {String} JSON格式的热词字符串
 */
export function getHotwordsJson(hotWords) {
    // 如果参数为空，返回null
    if (!hotWords) {
        return null;
    }
    
    // 如果已经是期望的对象格式 {"关键词1": 权重1, ...}，直接转换
    if (typeof hotWords === 'object' && !Array.isArray(hotWords)) {
        let result = {};
        for (let word in hotWords) {
            if (hotWords.hasOwnProperty(word) && !isNaN(hotWords[word])) {
                result[word.trim()] = parseInt(hotWords[word]);
            }
        }
        console.log("hotwordsFromJson="+JSON.stringify(result));
        return JSON.stringify(result);
    }
    
    // 处理数组格式：[{word: "关键词1", weight: 权重1}, ...]
    if (Array.isArray(hotWords)) {
        let result = {};
        for (let item of hotWords) {
            // 检查word和weight属性是否存在且有效
            if (item.word && !isNaN(item.weight)) {
                result[item.word.trim()] = parseInt(item.weight);
            }
        }
        console.log("hotwordsFromJson="+JSON.stringify(result));
        return JSON.stringify(result);
    }
    
    // 如果格式都不匹配，返回空对象
    return "{}";
}

