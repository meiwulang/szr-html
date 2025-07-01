import {getStorage, setStorage} from './storage.js';

// 统一请求拦截器和响应拦截器钩子
const interceptors = {
  request: [],
  response: []
};

// 全局 baseURL 变量
let baseURL = `http://192.168.3.100:8020`;
// 服务器替换为：
// let baseURL = `/api`;

/**
 * 设置全局 baseURL
 * @param {string} url
 */
export function setBaseURL(url) {
  baseURL = url || '';
}

export function getBaseURL() {
  return baseURL;
}

// 全局变量存储取消控制器
const abortControllers = {};

// 添加默认请求拦截器
interceptors.request.push((config) => {
  // 设置初始headers
  config.headers = config.headers || {};
  
  // 1. 自动设置 Content-Type: application/json
  const method = (config.method || 'httpGet').toUpperCase();
  if (['POST', 'PUT', 'PATCH'].includes(method) && 
      typeof config.data === 'object' && 
      !(config.data instanceof FormData) && 
      !(config.data instanceof Blob) &&
      !(config.data instanceof File) &&
      !config.headers['Content-Type']) {
    config.headers['Content-Type'] = 'application/json';
  }
  
  // 2. 请求参数标准化：移除空值、格式化日期等
  if (config.params) {
    config.params = Object.keys(config.params).reduce((acc, key) => {
      const value = config.params[key];
      if (value !== null && value !== undefined) {
        // 日期对象转ISO字符串
        if (value instanceof Date) {
          acc[key] = value.toISOString();
        } else {
          acc[key] = value;
        }
      }
      return acc;
    }, {});
  }
  
  // 3. 添加设备和环境信息
  const isMobile = /mobile|android|iphone/i.test(navigator.userAgent);
  config.headers['X-Device-Type'] = isMobile ? 'mobile' : 'desktop';
  config.headers['X-Client-Time'] = new Date().toISOString();
  
  // 4. 在线状态检查
  if (!navigator.onLine && !config.offlineAllowed) {
    throw new Error('网络连接已断开');
  }
  
  // 5. 请求计时与性能监控
  config._requestStartTime = Date.now();
  
  // 6. 开发环境记录请求信息
  if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'development') {
    console.log(`[请求] ${method} ${config.url}`, config);
  } else if (window.DEBUG_MODE) {
    console.log(`[请求] ${method} ${config.url}`, config);
  }
  
  return config;
});

// 添加默认响应拦截器
interceptors.response.push((response, config) => {
  // 计算请求耗时
  if (config && config._requestStartTime) {
    const duration = Date.now() - config._requestStartTime;
    
    // 开发环境下记录请求耗时
    if ((typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'development') || window.DEBUG_MODE) {
      console.log(`[响应] ${config.method.toUpperCase()} ${config.url} - ${duration}ms`, response);
    }
    
    // 添加性能信息到响应
    response._requestDuration = duration;
  }
  
  return response;
});

/**
 * 应用请求拦截器
 */
function applyRequestInterceptors(options) {
  let config = { ...options };
  for (const fn of interceptors.request) {
    config = fn(config) || config;
  }
  return config;
}

/**
 * 应用响应拦截器
 */
function applyResponseInterceptors(response, config) {
  let res = response;
  for (const fn of interceptors.response) {
    res = fn(res, config) || res;
  }
  return res;
}

/**
 * 格式化错误信息
 */
function formatError(error, config) {
  let message = error.message || '请求失败';
  let status = error.status || null;
  let url = config && config.url;
  return { message, status, url, originalError: error };
}

/**
 * 判断一个 URL 是否已经是一个完整的 HTTP(S) 地址
 * @param {string} url 
 * @returns {boolean}
 */
function isFullUrl(url) {
  // 以 http:// 或 https:// （也支持 // 协议相对）开头都算全路径
  return /^(https?:)?\/\//i.test(url);
}

/**
 * 根据 baseURL 和 url 生成最终请求地址
 * @param {string} url      — 可能是相对路径，也可能是完整地址
 * @param {string} baseURL  — 全局前缀，可能带或不带末尾斜杠
 * @returns {string}
 */
function resolveFetchUrl(url, baseURL) {
  // 完整地址直接返回
  if (isFullUrl(url)) {
    return url;
  }
  // 否则拼接 baseURL（去掉末尾 /，再保证 url 前面有 /）
  if (baseURL) {
    const prefix = baseURL.replace(/\/$/, '');
    const path   = url.startsWith('/') ? url : '/' + url;
    return prefix + path;
  }
  // 都不存在时，返回原 url
  return url;
}

/**
 * 构建URL参数
 */
export function buildUrl(url, params) {
  if (!params) return url;
  const esc = encodeURIComponent;
  const query = Object.keys(params)
    .filter(k => params[k] !== undefined && params[k] !== null)
    .map(k => `${esc(k)}=${esc(params[k])}`)
    .join('&');
  return query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url;
}

/**
 * 发送HTTP请求
 */
export async function request(url, options = {}) {
  // 请求拦截
  let config = applyRequestInterceptors({ url, ...options });
  const method = (config.method || 'httpGet').toUpperCase();
  
  // 拼接 baseURL
  let fetchUrl = resolveFetchUrl(url, baseURL)
  
  // [[待优化]]，将此处getStorage封装成getUserToken()/getAdminToken()
  // 获取token
  const token = getStorage('token', { namespace: 'auth' });
  config.headers = config.headers || {};
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  
  // get请求加时间戳
  if (method === 'GET') {
    config.params = {
      ...config.params,
      _t: Date.now()
    };
    fetchUrl = buildUrl(fetchUrl, config.params);
  }
  
  // body处理
  let body = undefined;
  if (config.body !== undefined) {
    body = config.body;
  } else if (config.data !== undefined) {
    if (config.headers['Content-Type'] && config.headers['Content-Type'].includes('application/json')) {
      body = JSON.stringify(config.data);
    } else if (config.headers['Content-Type'] && config.headers['Content-Type'].includes('multipart/form-data')) {
      body = config.data instanceof FormData ? config.data : (() => {
        const fd = new FormData();
        for (const k in config.data) fd.append(k, config.data[k]);
        return fd;
      })();
      delete config.headers['Content-Type'];
    } else {
      body = config.data;
    }
  }
  
  // 可取消请求
  let controller;
  if (config.signal) {
    controller = null;
  } else {
    controller = new AbortController();
    config.signal = controller.signal;
    if (config.requestId) {
      abortControllers[config.requestId] = controller;
    }
  }
  
  // fetch
  let response;
  try {
    response = await fetch(fetchUrl, {
      method,
      headers: config.headers,
      body,
      credentials: config.withCredentials ? 'include' : 'same-origin',
      signal: config.signal
    });
  } catch (error) {
    throw formatError(error, config);
  }
  
  // 统一响应处理
  let resData;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    resData = await response.json();
  } else if (contentType.includes('text/')) {
    resData = await response.text();
  } else {
    resData = await response.blob();
  }
  
  // 响应拦截
  const res = applyResponseInterceptors({
    data: resData,
    status: response.status,
    headers: Object.fromEntries(response.headers.entries()),
    config
  }, config);
  
  // 业务状态码处理
  // if (res.data && res.data.code !== undefined) {
  //   if (res.data.code === 0 || res.data.code === 200) {
  //     return res.data.data !== undefined ? res.data.data : res.data;
  //   } else {
  //     const error = new Error(res.data.message || '请求失败');
  //     error.code = res.data.code;
  //     error.data = res.data.data;
  //     throw error;
  //   }
  // }
  return res.data;
}

/**
 * GET请求
 */
export function httpGet(url, params = {}, config = {}) {
  return request(url, { ...config, method: 'GET', params });
}

/**
 * POST请求
 */
export function httpPost(url, data = {}, config = {}) {
  return request(url, { ...config, method: 'POST', data });
}

/**
 * PUT请求
 */
export function httpPut(url, data = {}, config = {}) {
  return request(url, { ...config, method: 'PUT', data });
}

/**
 * DELETE请求
 */
export function httpDel(url, params = {}, config = {}) {
  return request(url, { ...config, method: 'DELETE', params });
}

// 添加别名导出，方便使用
export { httpDel as httpDelete };

/**
 * PATCH请求
 */
export function patch(url, data = {}, config = {}) {
  return request(url, { ...config, method: 'PATCH', data });
}

/**
 * HEAD请求
 */
export function head(url, params = {}, config = {}) {
  return request(url, { ...config, method: 'HEAD', params });
}

/**
 * 表单提交
 */
export function postForm(url, formData, config = {}) {
  let data = formData;
  if (!(formData instanceof FormData)) {
    data = new FormData();
    for (const key in formData) {
      if (Object.prototype.hasOwnProperty.call(formData, key)) {
        data.append(key, formData[key]);
      }
    }
  }
  return request(url, {
    ...config,
    method: 'POST',
    data,
    headers: {
      ...config.headers,
      'Content-Type': 'multipart/form-data'
    }
  });
}

/**
 * 文件上传
 */
export function upload(url, file, options = {}) {
  const { onProgress, fieldName = 'file', data = {} } = options;
  const formData = new FormData();
  if (file instanceof FormData) {
    for (const [k, v] of file.entries()) formData.append(k, v);
  } else {
    formData.append(fieldName, file);
    for (const key in data) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        formData.append(key, data[key]);
      }
    }
  }
  // fetch原生不支持上传进度，需自定义xhr实现，这里仅做兼容API
  return request(url, {
    method: 'POST',
    data: formData,
    headers: { 'Content-Type': 'multipart/form-data' },
    ...options
  });
}

/**
 * 文件下载
 */
export function download(url, params = {}, options = {}) {
  const { filename, onProgress } = options;
  return request(url, {
    method: 'GET',
    params,
    responseType: 'blob',
    ...options
  }).then(blob => {
    let fname = filename;
    if (!fname && blob && blob.type) {
      const extension = `.${blob.type.split('/').pop()}`;
      fname = `download_${Date.now()}${extension}`;
    }
    const urlObj = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = urlObj;
    link.setAttribute('download', fname || 'download');
    document.body.appendChild(link);
    link.click();
    window.URL.revokeObjectURL(urlObj);
    document.body.removeChild(link);
    return { filename: fname, data: blob };
  });
}

/**
 * 取消请求
 */
export function httpCancel(requestId) {
  if (requestId && abortControllers && abortControllers[requestId]) {
    abortControllers[requestId].abort();
    delete abortControllers[requestId];
  }
}

/**
 * 创建可取消的请求
 */
export function createCancelableRequest(method, url, options = {}) {
  const controller = new AbortController();
  const requestId = options.requestId || `${method}_${url}_${Date.now()}`;
  abortControllers[requestId] = controller;
  const config = {
    ...options,
    signal: controller.signal,
    requestId
  };
  let promise;
  if (method.toLowerCase() === 'httpGet') {
    promise = httpGet(url, options.params || {}, config);
  } else if (method.toLowerCase() === 'post') {
    promise = httpPost(url, options.data || {}, config);
  } else if (method.toLowerCase() === 'put') {
    promise = httpPut(url, options.data || {}, config);
  } else if (method.toLowerCase() === 'delete') {
    promise = httpDel(url, options.params || {}, config);
  }
  return {
    promise,
    cancel: () => httpCancel(requestId),
    requestId
  };
}

/**
 * 添加请求拦截器
 */
export function addRequestInterceptor(fn) {
  interceptors.request.push(fn);
}

/**
 * 添加响应拦截器
 */
export function addResponseInterceptor(fn) {
  interceptors.response.push(fn);
}
