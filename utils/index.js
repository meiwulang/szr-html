/**
 * 实用工具函数模块
 */

// 全局变量
let cleanupFunctions = [];

/**
 * 生成唯一ID
 * @param {string} prefix - ID前缀
 * @returns {string} 唯一ID
 */
export function generateUniqueId(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 深度克隆对象
 * @param {Object} obj - 要克隆的对象
 * @returns {Object} 克隆后的对象
 */
export function deepClone(obj) {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    }
    
    // 处理日期
    if (obj instanceof Date) {
        return new Date(obj.getTime());
    }
    
    // 处理数组
    if (Array.isArray(obj)) {
        return obj.map(item => deepClone(item));
    }
    
    // 处理对象
    const clonedObj = {};
    for (const key in obj) {
        if (Object.prototype.hasOwnProperty.call(obj, key)) {
            clonedObj[key] = deepClone(obj[key]);
        }
    }
    
    return clonedObj;
}

/**
 * 防抖函数
 * @param {Function} func - 要执行的函数
 * @param {number} wait - 等待时间（毫秒）
 * @returns {Function} 防抖后的函数
 */
export function debounce(func, wait = 300) {
    let timeout;
    
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

/**
 * 节流函数
 * @param {Function} func - 要执行的函数
 * @param {number} limit - 时间限制（毫秒）
 * @returns {Function} 节流后的函数
 */
export function throttle(func, limit = 300) {
    let inThrottle;
    
    return function executedFunction(...args) {
        if (!inThrottle) {
            func(...args);
            inThrottle = true;
            setTimeout(() => {
                inThrottle = false;
            }, limit);
        }
    };
}

/**
 * 格式化日期时间
 * @param {Date|string|number} date - 日期对象、日期字符串或时间戳
 * @param {string} format - 格式化模板，例如 'YYYY-MM-DD HH:mm:ss'
 * @returns {string} 格式化后的日期时间字符串
 */
export function formatDateTime(date, format = 'YYYY-MM-DD HH:mm:ss') {
    const d = new Date(date);
    
    if (isNaN(d.getTime())) {
        return 'Invalid Date';
    }
    
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const hours = d.getHours();
    const minutes = d.getMinutes();
    const seconds = d.getSeconds();
    
    const replacements = {
        'YYYY': year.toString(),
        'YY': year.toString().slice(-2),
        'MM': month.toString().padStart(2, '0'),
        'M': month.toString(),
        'DD': day.toString().padStart(2, '0'),
        'D': day.toString(),
        'HH': hours.toString().padStart(2, '0'),
        'H': hours.toString(),
        'mm': minutes.toString().padStart(2, '0'),
        'm': minutes.toString(),
        'ss': seconds.toString().padStart(2, '0'),
        's': seconds.toString()
    };
    
    let result = format;
    for (const [pattern, value] of Object.entries(replacements)) {
        result = result.replace(new RegExp(pattern, 'g'), value);
    }
    
    return result;
}

/**
 * 将数据大小格式化为人类可读的字符串
 * @param {number} bytes - 字节数
 * @param {number} decimals - 小数位数
 * @returns {string} 格式化后的大小字符串，如 '1.5 MB'
 */
export function formatFileSize(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + ' ' + sizes[i];
}

/**
 * 解析URL参数
 * @param {string} url - URL字符串，默认为当前URL
 * @returns {Object} 参数对象
 */
export function parseUrlParams(url = window.location.href) {
    const params = {};
    const urlObj = new URL(url);
    const searchParams = new URLSearchParams(urlObj.search);
    
    for (const [key, value] of searchParams) {
        params[key] = value;
    }
    
    return params;
}

/**
 * 创建URL携带参数
 * @param {string} baseUrl - 基础URL
 * @param {Object} params - 参数对象
 * @returns {string} 带参数的URL
 */
export function createUrlWithParams(baseUrl, params = {}) {
    const url = new URL(baseUrl);
    
    for (const [key, value] of Object.entries(params)) {
        url.searchParams.append(key, value);
    }
    
    return url.toString();
}

/**
 * 带有重试机制的通用异步函数调用
 * @param {Function} asyncFn - 异步函数
 * @param {Object} options - 选项
 * @param {number} options.retries - 重试次数
 * @param {number} options.retryDelay - 重试延迟（毫秒）
 * @param {Function} options.onRetry - 重试回调
 * @returns {Promise} 返回Promise对象
 */
export async function withRetry(asyncFn, { retries = 3, retryDelay = 1000, onRetry = null } = {}) {
    let lastError;
    
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await asyncFn();
        } catch (error) {
            lastError = error;
            
            if (attempt < retries) {
                if (onRetry) {
                    onRetry(error, attempt + 1);
                }
                
                // 等待一段时间后重试
                await new Promise(resolve => setTimeout(resolve, retryDelay));
            }
        }
    }
    
    throw lastError;
}

/**
 * 注册清理函数
 * @param {Function} cleanupFn - 清理函数
 */
export function registerCleanupFunction(cleanupFn) {
    if (typeof cleanupFn === 'function') {
        cleanupFunctions.push(cleanupFn);
    }
}

/**
 * 清理系统资源
 * @param {Object} options - 清理选项
 */
export function cleanupResources(options = {}) {
    console.log('清理系统资源...');
    
    // 执行所有注册的清理函数
    for (const cleanupFn of cleanupFunctions) {
        try {
            cleanupFn();
        } catch (error) {
            console.error('执行清理函数时出错:', error);
        }
    }
    
    // 重置清理函数数组
    cleanupFunctions = [];
    
    console.log('系统资源清理完成');
}

/**
 * 安全地解析JSON
 * @param {string} jsonStr - JSON字符串
 * @param {*} defaultValue - 解析失败时返回的默认值
 * @returns {*} 解析结果或默认值
 */
export function safeParseJSON(jsonStr, defaultValue = null) {
    if (!jsonStr) return defaultValue;
    
    try {
        return JSON.parse(jsonStr);
    } catch (error) {
        console.error('JSON解析错误:', error);
        return defaultValue;
    }
}

/**
 * 从错误对象提取有用的信息
 * @param {Error} error - 错误对象
 * @returns {Object} 格式化后的错误信息
 */
export function formatError(error) {
    if (!error) {
        return { message: 'Unknown error', type: 'Unknown' };
    }
    
    return {
        message: error.message || String(error),
        type: error.name || error.constructor.name,
        stack: error.stack,
        code: error.code,
        details: error.details || null
    };
}

/**
 * 检测浏览器特性支持情况
 * @returns {Object} 支持的特性列表
 */
export function detectBrowserFeatures() {
    const features = {
        webRTC: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
        webGL: (() => {
            try {
                const canvas = document.createElement('canvas');
                return !!(window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
            } catch (e) {
                return false;
            }
        })(),
        webWorkers: !!window.Worker,
        localStorage: (() => {
            try {
                localStorage.setItem('test', 'test');
                localStorage.removeItem('test');
                return true;
            } catch (e) {
                return false;
            }
        })(),
        webSockets: 'WebSocket' in window,
        geolocation: 'geolocation' in navigator,
        touchEvents: 'ontouchstart' in window,
        serviceWorkers: 'serviceWorker' in navigator
    };
    
    return features;
}


