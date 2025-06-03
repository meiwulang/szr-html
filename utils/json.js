/**
 * JSON工具库 - 提供常用JSON处理和转换功能
 */

/**
 * 安全解析JSON字符串，不会抛出异常
 * @param {string} str - 要解析的JSON字符串
 * @param {*} defaultValue - 解析失败时返回的默认值
 * @returns {*} 解析结果或默认值
 */
export function safeJsonParse(str, defaultValue = null) {
  try {
    return JSON.parse(str);
  } catch (err) {
    console.error('JSON解析错误:', err);
    return defaultValue;
  }
}

/**
 * 安全stringify JSON对象，处理循环引用
 * @param {*} obj - 要序列化的对象
 * @param {number} space - 缩进空格数
 * @returns {string} JSON字符串
 */
export function safeJsonStringify(obj, space = 0) {
  try {
    // 处理循环引用
    const seen = new WeakSet();
    return JSON.stringify(obj, (key, value) => {
      if (typeof value === 'object' && value !== null) {
        if (seen.has(value)) {
          return '[循环引用]';
        }
        seen.add(value);
      }
      return value;
    }, space);
  } catch (err) {
    console.error('JSON序列化错误:', err);
    return '{}';
  }
}

/**
 * 深度合并多个对象
 * @param {...Object} objects - 要合并的对象列表
 * @returns {Object} 合并后的新对象
 */
export function deepMerge(...objects) {
  const result = {};
  
  for (const obj of objects) {
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
          result[key] = deepMerge(result[key] || {}, obj[key]);
        } else {
          result[key] = obj[key];
        }
      }
    }
  }
  
  return result;
}

/**
 * 按路径获取对象值
 * @param {Object} obj - 目标对象
 * @param {string} path - 路径字符串，如'user.profile.name'
 * @param {*} defaultValue - 未找到时返回的默认值
 * @returns {*} 找到的值或默认值
 */
export function getValueByPath(obj, path, defaultValue = undefined) {
  if (!obj || !path) return defaultValue;
  
  const keys = path.split('.');
  let current = obj;
  
  for (const key of keys) {
    if (current === null || current === undefined || !current.hasOwnProperty(key)) {
      return defaultValue;
    }
    current = current[key];
  }
  
  return current;
}

/**
 * 按路径设置对象值
 * @param {Object} obj - 目标对象
 * @param {string} path - 路径字符串，如'user.profile.name'
 * @param {*} value - 要设置的值
 * @returns {Object} 修改后的对象
 */
export function setValueByPath(obj, path, value) {
  if (!obj || !path) return obj;
  
  const keys = path.split('.');
  let current = obj;
  
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (current[key] === undefined || current[key] === null || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key];
  }
  
  current[keys[keys.length - 1]] = value;
  return obj;
}

/**
 * 转换对象数组为键值对对象
 * @param {Array} array - 对象数组
 * @param {string} keyField - 用作键的字段
 * @param {string} valueField - 用作值的字段
 * @returns {Object} 转换后的对象
 */
export function arrayToObject(array, keyField, valueField = null) {
  if (!Array.isArray(array)) return {};
  
  return array.reduce((result, item) => {
    if (item && item.hasOwnProperty(keyField)) {
      const key = item[keyField];
      const value = valueField ? item[valueField] : item;
      result[key] = value;
    }
    return result;
  }, {});
}

/**
 * 对象数组转为键值对 (适用于热词转换)
 * @param {Array} array - 格式为 [{word: "关键词", weight: 权重},...] 的数组
 * @returns {Object} 转换后的对象 {"关键词": 权重, ...}
 */
export function hotwordsToObject(array) {
  if (!Array.isArray(array)) return {};
  
  return array.reduce((result, item) => {
    if (item && item.word && !isNaN(item.weight)) {
      result[item.word.trim()] = parseInt(item.weight);
    }
    return result;
  }, {});
}

/**
 * 净化JSON对象 - 移除空值、转换类型等
 * @param {Object} obj - 需要净化的对象
 * @param {boolean} removeEmpty - 是否移除空值(null/undefined/'')
 * @param {boolean} trimStrings - 是否清理字符串的首尾空格
 * @returns {Object} 净化后的新对象
 */
export function cleanJsonObject(obj, removeEmpty = true, trimStrings = true) {
  if (!obj || typeof obj !== 'object') return obj;
  
  if (Array.isArray(obj)) {
    return obj
      .filter(item => !removeEmpty || (item !== null && item !== undefined && item !== ''))
      .map(item => cleanJsonObject(item, removeEmpty, trimStrings));
  }
  
  const result = {};
  
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      const value = obj[key];
      
      // 跳过空值
      if (removeEmpty && (value === null || value === undefined || value === '')) {
        continue;
      }
      
      // 处理不同类型的值
      if (typeof value === 'object' && value !== null) {
        result[key] = cleanJsonObject(value, removeEmpty, trimStrings);
      } else if (typeof value === 'string' && trimStrings) {
        result[key] = value.trim();
      } else {
        result[key] = value;
      }
    }
  }
  
  return result;
}

/**
 * 扁平化嵌套JSON对象
 * @param {Object} obj - 嵌套的JSON对象
 * @param {string} prefix - 当前路径前缀
 * @returns {Object} 扁平化后的对象，键为路径
 */
export function flattenJson(obj, prefix = '') {
  const result = {};
  
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      const value = obj[key];
      const newKey = prefix ? `${prefix}.${key}` : key;
      
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        Object.assign(result, flattenJson(value, newKey));
      } else {
        result[newKey] = value;
      }
    }
  }
  
  return result;
}

/**
 * 将扁平化的JSON对象恢复为嵌套结构
 * @param {Object} obj - 扁平化的对象，键为路径
 * @returns {Object} 嵌套结构的对象
 */
export function unflattenJson(obj) {
  const result = {};
  
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      setValueByPath(result, key, obj[key]);
    }
  }
  
  return result;
}

/**
 * 比较两个JSON对象的差异
 * @param {Object} obj1 - 第一个对象
 * @param {Object} obj2 - 第二个对象
 * @returns {Object} 包含添加、修改和删除项的差异对象
 */
export function compareJson(obj1, obj2) {
  const added = {};
  const modified = {};
  const deleted = {};
  
  // 检查添加和修改的项
  for (const key in obj2) {
    if (obj2.hasOwnProperty(key)) {
      if (!obj1.hasOwnProperty(key)) {
        added[key] = obj2[key]; // 添加的项
      } else if (JSON.stringify(obj1[key]) !== JSON.stringify(obj2[key])) {
        modified[key] = {
          oldValue: obj1[key],
          newValue: obj2[key]
        }; // 修改的项
      }
    }
  }
  
  // 检查删除的项
  for (const key in obj1) {
    if (obj1.hasOwnProperty(key) && !obj2.hasOwnProperty(key)) {
      deleted[key] = obj1[key]; // 删除的项
    }
  }
  
  return { added, modified, deleted };
}

/**
 * 格式化JSON字符串为美化的HTML
 * @param {string|Object} json - JSON字符串或对象
 * @returns {string} 格式化的HTML字符串
 */
export function formatJsonToHtml(json) {
  let obj;
  if (typeof json === 'string') {
    try {
      obj = JSON.parse(json);
    } catch (err) {
      return `<span style="color: red">无效的JSON: ${err.message}</span>`;
    }
  } else {
    obj = json;
  }
  
  const formatted = JSON.stringify(obj, null, 2);
  
  // 转义HTML字符
  const escaped = formatted
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  
  // 添加语法高亮
  return escaped
    .replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g, match => {
      let cls = 'number';
      if (/^"/.test(match)) {
        if (/:$/.test(match)) {
          cls = 'key';
        } else {
          cls = 'string';
        }
      } else if (/true|false/.test(match)) {
        cls = 'boolean';
      } else if (/null/.test(match)) {
        cls = 'null';
      }
      return `<span class="json-${cls}">${match}</span>`;
    });
}
