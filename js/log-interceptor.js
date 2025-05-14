/**
 * 控制台日志拦截器
 * 提供日志增强功能，在开发和测试环境正常输出日志并附带时间戳
 * 在生产环境禁用普通日志输出以提高性能
 */

// 存储原始的console方法
const originalConsole = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
    debug: console.debug
};
  
// 当前环境
let currentEnv = 'development';

// 是否已初始化
let isInitialized = false;
  
// 默认配置
const defaultConfig = {
    disableInProduction: true,  // 生产环境下禁用log
    showTimestamp: true,        // 显示时间戳
    timestampFormat: 'HH:mm:ss.SSS', // 时间格式
    logLevel: 'all',            // 日志级别: 'all', 'error', 'warn', 'none'
    interceptIframes: true      // 是否拦截iframe中的日志
};
  
// 当前配置
let config = { ...defaultConfig };

// 存储已处理的iframe，避免重复处理
const processedIframes = new WeakSet();

/**
 * 格式化时间戳
 * @param {Date} date - 日期对象
 * @param {string} format - 格式字符串
 * @returns {string} 格式化后的时间字符串
 */
function formatTimestamp(date, format) {
    const d = date || new Date();

    const padZero = (num) => String(num).padStart(2, '0');

    const hours = padZero(d.getHours());
    const minutes = padZero(d.getMinutes());
    const seconds = padZero(d.getSeconds());
    const milliseconds = String(d.getMilliseconds()).padStart(3, '0');

    return format
        .replace('HH', hours)
        .replace('mm', minutes)
        .replace('ss', seconds)
        .replace('SSS', milliseconds);
    }

    /**
     * 获取简单的调用位置信息
     * @returns {string} 调用文件和行号，格式为 file:line
     */
    function getSimpleCallerInfo() {
    // 创建错误对象来获取堆栈
    const err = new Error();
    const stack = err.stack.split('\n');

    // 查找第一个非logger.js的调用位置
    for (let i = 1; i < stack.length; i++) {
        const line = stack[i].trim();
        if (!line.includes('logger.js')) {
        // 提取文件名和行号
        const match = line.match(/\((.+?):(\d+):(\d+)\)/) || 
                    line.match(/at (.+?):(\d+):(\d+)/);
        
        if (match) {
            const [, file, lineNum] = match;
            // 提取文件名，不包含路径
            const fileName = file.split('/').pop().split('\\').pop();
            return `${fileName}:${lineNum}`;
        }
        return line;
        }
    }

    return '';
}

/**
 * 从URL中提取文件路径或URL信息
 * @param {string} url - iframe的src URL
 * @returns {string} 文件路径或完整URL
 */
function getIframeIdentifier(url) {
    if (!url) return 'unknown-iframe';

    try {
        // 如果是data: URL或blob:，返回类型标识
        if (url.startsWith('data:')) return 'data-iframe';
        if (url.startsWith('blob:')) return 'blob-iframe';
        if (url.startsWith('about:')) return 'about-iframe';
        
        // 解析URL
        const urlObj = new URL(url, window.location.href);
        
        // 检查是否是同源URL
        const isSameOrigin = urlObj.origin === window.location.origin;
        
        if (isSameOrigin) {
        // 对于同源URL，返回完整路径（相对于域名）
        return urlObj.pathname.startsWith('/') ? urlObj.pathname.substring(1) : urlObj.pathname;
        } else {
        // 对于外部URL，尝试返回域名+路径
        if (urlObj.pathname === '/' || !urlObj.pathname) {
            return urlObj.hostname; // 只有域名，没有路径
        }
        return `${urlObj.hostname}${urlObj.pathname}`; // 域名+路径
        }
    } catch (e) {
        // 如果URL解析失败，返回原始URL
        return url;
    }
}

/**
 * 创建带时间戳的日志前缀
 * @param {boolean} isIframe - 是否来自iframe
 * @param {string} iframeSrc - iframe的源URL
 * @returns {string} 日志前缀
 */
function createLogPrefix(isIframe = false, iframeSrc = '') {
    const timestamp = config.showTimestamp ? formatTimestamp(new Date(), config.timestampFormat) : '';

    if (!isIframe) {
        return config.showTimestamp ? `[${timestamp}] ` : '';
    }

    const iframeId = getIframeIdentifier(iframeSrc);
    return config.showTimestamp 
        ? `[${timestamp}] [${iframeId}] ` 
        : `[${iframeId}] `;
}

/**
 * 检查是否应该显示特定级别的日志
 * @param {string} level - 日志级别
 * @returns {boolean} 是否显示
 */
function shouldLog(level) {
    if (currentEnv === 'production' && config.disableInProduction) {
        return level === 'error'; // 生产环境下只显示错误
    }

    if (config.logLevel === 'none') return false;
    if (config.logLevel === 'all') return true;
    if (config.logLevel === 'error') return level === 'error';
    if (config.logLevel === 'warn') return ['error', 'warn'].includes(level);

    return true;
}

/**
 * 创建控制台方法包装器
 * @param {string} method - 方法名称
 * @param {boolean} isIframe - 是否来自iframe
 * @param {string} iframeSrc - iframe的源URL
 * @returns {Function} 包装后的方法
 */
function createConsoleWrapper(method, isIframe = false, iframeSrc = '') {
    return function() {
        // 获取调用方信息
        const callerInfo = getSimpleCallerInfo();
        
        // 检查是否应该记录此级别的日志
        if (!shouldLog(method)) {
        return;
        }
        
        // 创建日志前缀
        const prefix = createLogPrefix(isIframe, iframeSrc);
        
        // 使用apply调用原始方法，保留所有参数和上下文
        if (callerInfo) {
        // 使用下划线突出显示调用位置
        originalConsole[method].apply(console, [prefix, ...arguments, `@${callerInfo}`]);
        } else {
        originalConsole[method].apply(console, [prefix, ...arguments]);
        }
    };
}

/**
 * 重写console方法
 */
function overrideConsole() {
    // 重写主窗口console方法
    console.log = createConsoleWrapper('log');
    console.info = createConsoleWrapper('info');
    console.warn = createConsoleWrapper('warn');
    console.error = createConsoleWrapper('error');
    console.debug = createConsoleWrapper('debug');
}

/**
 * 处理单个iframe的console对象
 * @param {HTMLIFrameElement} iframe - iframe元素
 */
function processIframeConsole(iframe) {
    try {
        // 获取iframe的window对象
        const iframeWindow = iframe.contentWindow;
        
        // 如果已经处理过或者无法访问，则跳过
        if (!iframeWindow || processedIframes.has(iframe) || !iframeWindow.console) {
        return;
        }
        
        // 获取iframe的src
        const iframeSrc = iframe.src || 'unknown-iframe';
        
        // 保存原始方法
        const originalIframeConsole = {
        log: iframeWindow.console.log,
        info: iframeWindow.console.info,
        warn: iframeWindow.console.warn,
        error: iframeWindow.console.error,
        debug: iframeWindow.console.debug
        };
        
        // 创建iframe日志包装器
        const createIframeWrapper = (method, iframeSrc) => {
        return function() {
            // 获取调用方信息
            const callerInfo = getSimpleCallerInfo();
            
            // 检查是否应该记录此级别的日志
            if (!shouldLog(method)) {
            return;
            }
            
            // 创建日志前缀，包含iframe标识
            const prefix = createLogPrefix(true, iframeSrc);
            
            // 使用apply调用原始方法，保留所有参数和上下文
            if (callerInfo) {
            // 使用下划线突出显示调用位置
            originalConsole[method].apply(console, [prefix, ...arguments, `@${callerInfo}`]);
            } else {
            originalConsole[method].apply(console, [prefix, ...arguments]);
            }
        };
        };
        
        // 重写iframe的console方法
        iframeWindow.console.log = createIframeWrapper('log', iframeSrc);
        iframeWindow.console.info = createIframeWrapper('info', iframeSrc);
        iframeWindow.console.warn = createIframeWrapper('warn', iframeSrc);
        iframeWindow.console.error = createIframeWrapper('error', iframeSrc);
        iframeWindow.console.debug = createIframeWrapper('debug', iframeSrc);
        
        // 标记为已处理
        processedIframes.add(iframe);
        
        // 处理iframe内部的iframe
        try {
        if (iframeWindow.document && iframeWindow.document.querySelectorAll) {
            const nestedIframes = iframeWindow.document.querySelectorAll('iframe');
            nestedIframes.forEach(processIframeConsole);
        }
        } catch (e) {
        // 跨域iframe无法访问其内部内容，忽略错误
        }
    } catch (e) {
        // 如果无法访问iframe（例如跨域限制），则忽略错误
        originalConsole.warn('[Logger] 无法处理iframe日志:', e.message);
    }
}

/**
 * 处理所有iframe
 */
function processAllIframes() {
    if (!config.interceptIframes) return;

    // 处理当前已存在的iframe
    const iframes = document.querySelectorAll('iframe');
    iframes.forEach(processIframeConsole);
}

/**
 * 监听新创建的iframe
 */
function watchForNewIframes() {
    if (!config.interceptIframes) return;

    // 使用MutationObserver监听DOM变化
    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
        if (mutation.type === 'childList') {
            mutation.addedNodes.forEach((node) => {
            // 处理直接添加的iframe
            if (node.tagName === 'IFRAME') {
                processIframeConsole(node);
            }
            
            // 处理添加的元素内部的iframe
            if (node.querySelectorAll) {
                const iframes = node.querySelectorAll('iframe');
                iframes.forEach(processIframeConsole);
            }
            });
        }
        }
    });

    // 开始监听整个文档
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    // 存储observer以便需要时清理
    window._loggerIframeObserver = observer;
}

/**
 * 恢复原始console方法
 */
export function restoreConsole() {
    console.log = originalConsole.log;
    console.info = originalConsole.info;
    console.warn = originalConsole.warn;
    console.error = originalConsole.error;
    console.debug = originalConsole.debug;

    // 停止iframe观察器
    if (window._loggerIframeObserver) {
        window._loggerIframeObserver.disconnect();
        window._loggerIframeObserver = null;
    }
}

/**
 * 初始化日志拦截器
 * @param {Object} options - 配置选项
 * @param {string} options.env - 环境: 'development', 'test', 'production'
 * @param {boolean} options.disableInProduction - 是否在生产环境禁用日志
 * @param {boolean} options.showTimestamp - 是否显示时间戳
 * @param {string} options.timestampFormat - 时间戳格式
 * @param {string} options.logLevel - 日志级别: 'all', 'error', 'warn', 'none'
 * @param {boolean} options.interceptIframes - 是否拦截iframe中的日志
 */
export function init(options = {}) {
    if (isInitialized) {
        console.warn('日志拦截器已经初始化');
        return;
    }

    // 合并配置
    config = { ...defaultConfig, ...options };

    // 设置环境
    currentEnv = options.env || 
                    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' 
                    ? 'development' : 'production');

    // 重写console方法
    overrideConsole();

    isInitialized = true;

    // 只有在非生产环境或配置为显示日志时才输出初始化消息
    if (currentEnv !== 'production' || !config.disableInProduction) {
        originalConsole.log(`[Logger] 初始化完成，当前环境: ${currentEnv}`);
    }

    // 处理iframe
    if (config.interceptIframes) {
        // 等待DOMContentLoaded以确保能访问iframe
        if (document.readyState !== 'loading') {
        processAllIframes();
        watchForNewIframes();
        } else {
        document.addEventListener('DOMContentLoaded', () => {
            processAllIframes();
            watchForNewIframes();
        });
        }
        
        // 监听iframe加载完成事件
        window.addEventListener('load', () => {
        processAllIframes();
        });
    }
}

/**
 * 设置日志级别
 * @param {string} level - 日志级别: 'all', 'error', 'warn', 'none'
 */
export function setLogLevel(level) {
    if (['all', 'error', 'warn', 'none'].includes(level)) {
        config.logLevel = level;
    }
}

/**
 * 设置环境
 * @param {string} env - 环境: 'development', 'test', 'production'
 */
export function setEnvironment(env) {
    if (['development', 'test', 'production'].includes(env)) {
        currentEnv = env;
    }
}

/**
 * 获取当前配置
 * @returns {Object} 当前配置
 */
export function getConfig() {
    return { ...config, currentEnv };
}

/**
 * 手动处理新的iframe
 * @param {HTMLIFrameElement} iframe - iframe元素
 */
export function interceptIframe(iframe) {
    if (!isInitialized || !config.interceptIframes) return;
    processIframeConsole(iframe);
}