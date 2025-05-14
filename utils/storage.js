/**
 * storage.js - 通用存储模块
 * 提供localStorage、sessionStorage和内存存储的统一接口
 */

// 内存存储，在localStorage/sessionStorage不可用时使用
const memoryStorage = new Map();

// 存储事件监听器
const listeners = new Map();

// 默认存储引擎
let defaultStorage = 'local';

/**
 * 检查存储是否可用
 * @param {string} type 存储类型
 * @return {boolean} 是否可用
 */
export function isStorageAvailable(type = 'localStorage') {
  try {
    const storage = window[type];
    const testKey = '__storage_test__';
    storage.setItem(testKey, testKey);
    storage.removeItem(testKey);
    return true;
  } catch (e) {
    return false;
  }
}

// 检查存储可用性
const isLocalStorageAvailable = isStorageAvailable('localStorage');
const isSessionStorageAvailable = isStorageAvailable('sessionStorage');

/**
 * 设置默认存储引擎
 * @param {string} type 存储类型：'local'、'session'或'memory'
 */
export function setDefaultStorage(type) {
  if (['local', 'session', 'memory'].includes(type)) {
    defaultStorage = type;
  } else {
    console.warn('无效的存储类型，只能是 local、session 或 memory');
  }
}

/**
 * 获取指定类型的存储对象
 * @param {string} type 存储类型
 * @return {object} 存储对象
 */
function getStorageEngine(type) {
  switch (type) {
    case 'local':
      return isLocalStorageAvailable ? localStorage : memoryStorage;
    case 'session':
      return isSessionStorageAvailable ? sessionStorage : memoryStorage;
    case 'memory':
      return memoryStorage;
    default:
      return isLocalStorageAvailable ? localStorage : memoryStorage;
  }
}

/**
 * 构建存储键名
 * @param {string} key 原始键名
 * @param {object} options 选项
 * @return {string} 完整键名
 */
function buildStorageKey(key, options = {}) {
  const { namespace } = options;
  return namespace ? `${namespace}:${key}` : key;
}

/**
 * 序列化存储值
 * @param {any} value 要存储的值
 * @param {object} options 选项
 * @return {string} 序列化后的值
 */
function serializeStorageValue(value, options = {}) {
  const { encrypt } = options;
  
  // 处理过期时间
  if (options.expires) {
    value = {
      data: value,
      expires: options.expires instanceof Date 
        ? options.expires.getTime() 
        : Date.now() + options.expires * 1000
    };
  }
  
  // 序列化
  const serialized = JSON.stringify(value);
  
  // 如果需要加密
  if (encrypt && typeof encrypt === 'function') {
    return encrypt(serialized);
  }
  
  return serialized;
}

/**
 * 反序列化存储值
 * @param {string} value 存储的值
 * @param {object} options 选项
 * @return {any} 原始值
 */
function deserializeStorageValue(value, options = {}) {
  if (!value) return null;
  
  const { decrypt } = options;
  
  // 如果需要解密
  let deserialized = value;
  if (decrypt && typeof decrypt === 'function') {
    deserialized = decrypt(value);
  }
  
  try {
    const parsed = JSON.parse(deserialized);
    
    // 检查是否过期
    if (parsed && typeof parsed === 'object' && parsed.expires) {
      if (Date.now() > parsed.expires) {
        return null; // 已过期
      }
      return parsed.data;
    }
    
    return parsed;
  } catch (e) {
    return deserialized;
  }
}

/**
 * 存储数据
 * @param {string} key 键名
 * @param {any} value 值
 * @param {object} options 选项
 * @return {boolean} 是否成功
 */
export function setStorage(key, value, options = {}) {
  const { type = defaultStorage } = options;
  const storage = getStorageEngine(type);
  const fullKey = buildStorageKey(key, options);
  const serialized = serializeStorageValue(value, options);
  
  try {
    if (storage instanceof Map) {
      storage.set(fullKey, serialized);
    } else {
      storage.setItem(fullKey, serialized);
    }
    
    // 触发事件监听
    triggerListeners(fullKey, value);
    
    return true;
  } catch (e) {
    // 存储空间不足时，可以尝试清理过期项
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      clearExpired(type);
      
      // 再次尝试保存
      try {
        if (storage instanceof Map) {
          storage.set(fullKey, serialized);
        } else {
          storage.setItem(fullKey, serialized);
        }
        return true;
      } catch (innerError) {
        console.error('存储空间不足', innerError);
      }
    }
    console.error('存储失败', e);
    return false;
  }
}

/**
 * 获取存储数据
 * @param {string} key 键名
 * @param {object} options 选项
 * @return {any} 存储的值
 */
export function getStorage(key, options = {}) {
  const { type = defaultStorage, defaultValue } = options;
  const storage = getStorageEngine(type);
  const fullKey = buildStorageKey(key, options);
  
  try {
    let value;
    if (storage instanceof Map) {
      value = storage.get(fullKey);
    } else {
      value = storage.getItem(fullKey);
    }
    
    const result = deserializeStorageValue(value, options);
    
    // 如果值为空或已过期，返回默认值
    if (result === null || result === undefined) {
      // 如果是过期的，自动删除
      if (value !== null && value !== undefined) {
        remove(key, options);
      }
      return defaultValue;
    }
    
    return result;
  } catch (e) {
    console.error('获取存储数据失败', e);
    return defaultValue;
  }
}

/**
 * 移除存储数据
 * @param {string} key 键名
 * @param {object} options 选项
 * @return {boolean} 是否成功
 */
export function removeStorage(key, options = {}) {
  const { type = defaultStorage } = options;
  const storage = getStorageEngine(type);
  const fullKey = buildStorageKey(key, options);
  
  try {
    if (storage instanceof Map) {
      storage.delete(fullKey);
    } else {
      storage.removeItem(fullKey);
    }
    
    // 触发事件监听
    triggerListeners(fullKey, undefined);
    
    return true;
  } catch (e) {
    console.error('移除存储数据失败', e);
    return false;
  }
}

/**
 * 清空所有存储数据
 * @param {object} options 选项
 * @return {boolean} 是否成功
 */
export function clearStorage(options = {}) {
  const { type = defaultStorage, namespace } = options;
  const storage = getStorageEngine(type);
  
  try {
    // 如果指定了命名空间，则只清空该命名空间下的数据
    if (namespace) {
      if (storage instanceof Map) {
        // 对于Map，先收集需要删除的键，避免遍历时修改
        const keysToDelete = [];
        const nsPrefix = `${namespace}:`;
        for (const key of storage.keys()) {
          if (key.startsWith(nsPrefix)) {
            keysToDelete.push(key);
          }
        }
        keysToDelete.forEach(key => storage.delete(key));
      } else {
        const keys = [];
        const nsPrefix = `${namespace}:`;
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && key.startsWith(nsPrefix)) {
            keys.push(key);
          }
        }
        keys.forEach(key => storage.removeItem(key));
      }
    } else {
      if (storage instanceof Map) {
        storage.clear();
      } else {
        storage.clear();
      }
    }
    
    // 触发清空事件
    if (namespace) {
      triggerListeners(`${namespace}:*`, undefined);
    } else {
      triggerListeners('*', undefined);
    }
    
    return true;
  } catch (e) {
    console.error('清空存储失败', e);
    return false;
  }
}

/**
 * 获取所有键名
 * @param {object} options 选项
 * @return {string[]} 键名数组
 */
export function keys(options = {}) {
  const { type = defaultStorage, namespace } = options;
  const storage = getStorageEngine(type);
  const result = [];
  
  try {
    if (storage instanceof Map) {
      for (const key of storage.keys()) {
        if (!namespace || key.startsWith(`${namespace}:`)) {
          // 如果指定了命名空间，则去掉前缀
          result.push(namespace ? key.substring(namespace.length + 1) : key);
        }
      }
    } else {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!namespace || key.startsWith(`${namespace}:`)) {
          // 如果指定了命名空间，则去掉前缀
          result.push(namespace ? key.substring(namespace.length + 1) : key);
        }
      }
    }
  } catch (e) {
    console.error('获取键名失败', e);
  }
  
  return result;
}

/**
 * 遍历存储项
 * @param {function} callback 回调函数(key, value, index)
 * @param {object} options 选项
 */
export function forEach(callback, options = {}) {
  const { type = defaultStorage, namespace } = options;
  const keyList = keys({ type, namespace });
  
  for (let i = 0; i < keyList.length; i++) {
    const key = keyList[i];
    const value = get(key, options);
    callback(key, value, i);
  }
}

/**
 * 获取存储容量信息
 * @param {object} options 选项
 * @return {object} 容量信息
 */
export function getStorageInfo(options = {}) {
  const { type = defaultStorage } = options;
  const storage = getStorageEngine(type);
  
  try {
    if (storage instanceof Map) {
      let size = 0;
      for (const [key, value] of storage.entries()) {
        size += key.length + (value ? value.length : 0);
      }
      return {
        size,
        count: storage.size,
        limit: Infinity
      };
    } else {
      let size = 0;
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        const value = storage.getItem(key);
        size += key.length + (value ? value.length : 0);
      }
      return {
        size,
        count: storage.length,
        limit: 5 * 1024 * 1024 // 一般浏览器localStorage限制为5MB
      };
    }
  } catch (e) {
    console.error('获取存储信息失败', e);
    return { size: 0, count: 0, limit: 0 };
  }
}

/**
 * 清除过期的存储项
 * @param {string} type 存储类型
 * @return {number} 清除的项数
 */
export function clearExpired(type = defaultStorage) {
  const storage = getStorageEngine(type);
  let count = 0;
  
  try {
    const itemsToCheck = [];
    
    if (storage instanceof Map) {
      for (const [key, value] of storage.entries()) {
        itemsToCheck.push([key, value]);
      }
    } else {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        const value = storage.getItem(key);
        itemsToCheck.push([key, value]);
      }
    }
    
    for (const [key, value] of itemsToCheck) {
      try {
        const parsed = JSON.parse(value);
        if (parsed && typeof parsed === 'object' && parsed.expires) {
          if (Date.now() > parsed.expires) {
            if (storage instanceof Map) {
              storage.delete(key);
            } else {
              storage.removeItem(key);
            }
            count++;
          }
        }
      } catch (e) {
        // 无法解析，跳过
      }
    }
  } catch (e) {
    console.error('清除过期项失败', e);
  }
  
  return count;
}

/**
 * 添加存储变更监听
 * @param {string} key 键名
 * @param {function} callback 回调函数(newValue, oldValue, key)
 * @param {object} options 选项
 * @return {function} 取消监听的函数
 */
export function watch(key, callback, options = {}) {
  const fullKey = buildStorageKey(key, options);
  
  if (!listeners.has(fullKey)) {
    listeners.set(fullKey, new Set());
  }
  
  listeners.get(fullKey).add(callback);
  
  // 返回取消监听的函数
  return () => {
    const callbacks = listeners.get(fullKey);
    if (callbacks) {
      callbacks.delete(callback);
      if (callbacks.size === 0) {
        listeners.delete(fullKey);
      }
    }
  };
}

/**
 * 触发监听器
 * @param {string} key 键名
 * @param {any} newValue 新值
 */
function triggerListeners(key, newValue) {
  // 精确匹配的监听器
  if (listeners.has(key)) {
    const callbacks = listeners.get(key);
    callbacks.forEach(callback => {
      try {
        callback(newValue, undefined, key);
      } catch (e) {
        console.error('存储监听器执行失败', e);
      }
    });
  }
  
  // 通配符监听器
  if (listeners.has('*')) {
    const callbacks = listeners.get('*');
    callbacks.forEach(callback => {
      try {
        callback(newValue, undefined, key);
      } catch (e) {
        console.error('存储监听器执行失败', e);
      }
    });
  }
}

/**
 * 设置对象存储
 * @param {string} key 对象键
 * @param {string} field 字段名
 * @param {any} value 字段值
 * @param {object} options 选项
 * @return {boolean} 是否成功
 */
export function setObjectField(key, field, value, options = {}) {
  const obj = get(key, options) || {};
  obj[field] = value;
  return set(key, obj, options);
}

/**
 * 获取对象字段
 * @param {string} key 对象键
 * @param {string} field 字段名
 * @param {object} options 选项
 * @return {any} 字段值
 */
export function getObjectField(key, field, options = {}) {
  const { defaultValue } = options;
  const obj = get(key, options);
  return obj && obj[field] !== undefined ? obj[field] : defaultValue;
}

/**
 * 删除对象字段
 * @param {string} key 对象键
 * @param {string} field 字段名
 * @param {object} options 选项
 * @return {boolean} 是否成功
 */
export function removeObjectField(key, field, options = {}) {
  const obj = get(key, options);
  if (obj && obj[field] !== undefined) {
    delete obj[field];
    return set(key, obj, options);
  }
  return false;
}

/**
 * 操作数组存储
 * @param {string} key 数组键
 * @param {string} action 操作类型：'push'、'pop'、'shift'、'unshift'、'splice'
 * @param {array} args 操作参数
 * @param {object} options 选项
 * @return {any} 操作结果
 */
export function arrayOp(key, action, args = [], options = {}) {
  const array = get(key, options) || [];
  
  if (!Array.isArray(array)) {
    return null;
  }
  
  let result;
  switch (action) {
    case 'push':
      result = array.push(...args);
      break;
    case 'pop':
      result = array.pop();
      break;
    case 'shift':
      result = array.shift();
      break;
    case 'unshift':
      result = array.unshift(...args);
      break;
    case 'splice':
      result = array.splice(...args);
      break;
    default:
      return null;
  }
  
  set(key, array, options);
  return result;
}

/**
 * 添加项到数组
 * @param {string} key 数组键
 * @param {any} item 要添加的项
 * @param {object} options 选项
 * @return {number} 新数组长度
 */
export function pushItem(key, item, options = {}) {
  return arrayOp(key, 'push', [item], options);
}

/**
 * 移除并返回数组最后一项
 * @param {string} key 数组键
 * @param {object} options 选项
 * @return {any} 移除的项
 */
export function popItem(key, options = {}) {
  return arrayOp(key, 'pop', [], options);
}

/**
 * 检测浏览器是否支持存储
 */
export function checkSupport() {
  return {
    localStorage: isLocalStorageAvailable,
    sessionStorage: isSessionStorageAvailable
  };
}
