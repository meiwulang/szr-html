/**
 * 在浏览器控制台打印格式化日志
 * @param {string} level - 日志级别: 'log', 'info', 'warn', 'error', 'debug'
 * @param {string} message - 日志消息
 * @param {*} data - 附加数据
 */
export function log(level, message, data = null) {
    const timestamp = formatDateTime(new Date(), 'YYYY-MM-DD HH:mm:ss.SSS');
    const prefix = `[${timestamp}] [${level.toUpperCase()}]`;
    
    switch (level.toLowerCase()) {
        case 'error':
            console.error(`${prefix} ${message}`, data || '');
            break;
        case 'warn':
            console.warn(`${prefix} ${message}`, data || '');
            break;
        case 'info':
            console.info(`${prefix} ${message}`, data || '');
            break;
        case 'debug':
            console.debug(`${prefix} ${message}`, data || '');
            break;
        default:
            console.log(`${prefix} ${message}`, data || '');
    }
}

/**
 * 检测当前环境
 * @returns {string} 环境类型: 'development', 'production'
 */
export function detectEnvironment() {
    // 优先使用 NODE_ENV
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV) {
        return process.env.NODE_ENV;
    }
    
    // 次优先使用 window.ENV 若存在
    if (typeof window !== 'undefined' && window.ENV) {
        return window.ENV;
    }
    
    // 通过域名判断
    if (typeof window !== 'undefined' && window.location) {
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            return 'development';
        }
    }
    
    // 默认生产环境
    return 'production';
}

/**
 * 获取调用源信息
 * @returns {string} 调用源信息（文件:行号）
 */
export function getCallSource() {
    try {
        const err = new Error();
        const stack = err.stack.split('\n');
        
        // 跳过前两行（Error构造和当前函数）
        for (let i = 2; i < stack.length; i++) {
            const line = stack[i].trim();
            
            // index.js中的调用
            if (!line.includes('index.js')) {
                // 提取文件名和行号
                const match = line.match(/\((.+?):(\d+):(\d+)\)/) || 
                            line.match(/at (.+?):(\d+):(\d+)/);
                
                if (match) {
                    const [, file, lineNum] = match;
                    // 提取文件名，如果需要完整路径则不要使用split
                    const filePath = file.split('/').pop().split('\\').pop();
                    return `${filePath}:${lineNum}`;
                }
                
                return line;
            }
        }
    } catch (e) {
        // 如果出错，返回空字符串
    }
    
    return '';
}

/**
 * 增强型日志函数集
 * 提供带环境检测、时间戳和调用位置的日志功能
 * 
 * 基本用法:
 * ```js
 * import { logger } from './core/utils.js';
 * 
 * // 基本日志
 * logger.log('Hello world'); // [12:34:56.789] Hello world	@app.js:42
 * logger.info('Loading data');
 * logger.warn('Deprecation notice');
 * logger.error('Failed to connect');
 * 
 * // 支持多参数，与console.log行为一致
 * logger.log('User data:', userData, otherData);
 * 
 * // 配置日志选项
 * logger.configure({
 *   disableInProduction: true, // 生产环境禁用日志
 *   showTimestamp: true,       // 显示时间戳
 *   showCallSite: true,        // 显示调用位置
 *   environment: 'development' // 手动指定环境
 * });
 * 
 * // 链式调用
 * logger.setEnvironment('development').log('Development mode');
 * 
 * // 高级功能
 * logger.group('User operations');
 * logger.log('Fetching user data');
 * logger.log('Processing user data');
 * logger.groupEnd();
 * 
 * // 性能计时
 * logger.time('operation');
 * // ... 执行耗时操作
 * logger.timeEnd('operation'); // 在控制台显示操作耗时
 * ```
 */
export const logger = {
    /**
     * 配置选项
     */
    options: {
        // 生产环境是否禁用日志
        disableInProduction: true,
        // 显示时间戳
        showTimestamp: true,
        // 显示调用位置
        showCallSite: true,
        // 当前环境，初始化时自动检测
        environment: detectEnvironment()
    },
    
    /**
     * 创建日志前缀
     * @returns {string} 格式化的日志前缀
     */
    createPrefix() {
        if (!this.options.showTimestamp) return '';
        
        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const milliseconds = String(now.getMilliseconds()).padStart(3, '0');
        
        return `[${hours}:${minutes}:${seconds}.${milliseconds}]`;
    },
    
    /**
     * 检查是否应该显示日志
     * @returns {boolean} 是否显示日志
     */
    shouldLog() {
        return !(this.options.environment === 'production' && this.options.disableInProduction);
    },
    
    /**
     * 处理日志参数
     * @param {Array} args - 日志参数
     * @returns {Array} 处理后的参数
     */
    processArgs(args) {
        if (!this.shouldLog()) return [];
        
        const prefix = this.createPrefix();
        const callSite = this.options.showCallSite ? getCallSource() : '';
        const newArgs = [...args];
        
        // 添加时间前缀
        if (prefix) {
            newArgs.unshift(prefix);
        }
        
        // 如果有调用位置，作为最后一个参数添加，并使用下划线突出显示
        if (callSite) {
            newArgs.push(`@ ${callSite}`);
        }
        
        return newArgs;
    },
    
    /**
     * 配置日志选项
     * @param {Object} options - 配置选项
     */
    configure(options = {}) {
        this.options = { ...this.options, ...options };
        
        // 如果没有明确设置environment，则自动检测
        if (!options.environment) {
            this.options.environment = detectEnvironment();
        }
        
        return this; // 链式调用
    },
    
    /**
     * 设置环境
     * @param {string} env - 环境名称
     */
    setEnvironment(env) {
        if (['development', 'test', 'production'].includes(env)) {
            this.options.environment = env;
        }
        return this;
    },
    
    /**
     * 普通日志
     */
    log(...args) {
        const processedArgs = this.processArgs(args);
        if (processedArgs.length > 0) {
            console.log(...processedArgs);
        }
    },
    
    /**
     * 信息日志
     */
    info(...args) {
        const processedArgs = this.processArgs(args);
        if (processedArgs.length > 0) {
            console.info(...processedArgs);
        }
    },
    
    /**
     * 警告日志
     */
    warn(...args) {
        const processedArgs = this.processArgs(args);
        if (processedArgs.length > 0) {
            console.warn(...processedArgs);
        }
    },
    
    /**
     * 错误日志（生产环境也会显示）
     */
    error(...args) {
        // 错误始终显示，除非明确禁用
        const originalDisableOption = this.options.disableInProduction;
        this.options.disableInProduction = false;
        const processedArgs = this.processArgs(args);
        this.options.disableInProduction = originalDisableOption;
        
        if (processedArgs.length > 0) {
            console.error(...processedArgs);
        }
    },
    
    /**
     * 调试日志
     */
    debug(...args) {
        const processedArgs = this.processArgs(args);
        if (processedArgs.length > 0) {
            console.debug(...processedArgs);
        }
    },
    
    /**
     * 分组日志开始
     */
    group(...args) {
        if (!this.shouldLog()) return;
        console.group(...args);
    },
    
    /**
     * 分组日志结束
     */
    groupEnd() {
        if (!this.shouldLog()) return;
        console.groupEnd();
    },
    
    /**
     * 计时开始
     * @param {string} label - 计时标签
     */
    time(label) {
        if (!this.shouldLog()) return;
        console.time(label);
    },
    
    /**
     * 计时结束
     * @param {string} label - 计时标签
     */
    timeEnd(label) {
        if (!this.shouldLog()) return;
        console.timeEnd(label);
    }
};