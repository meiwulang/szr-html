# Storage.js 使用示例文档

此模块提供统一的本地存储、会话存储和内存存储接口，支持自动序列化、过期策略、事件监听、命名空间、加密等功能。

---

## 📋 引入方式

```javascript
import {
  setDefaultStorage,
  getStorage,
  setStorage,
  removeStorage,
  clearStorage,
  keys,
  forEach,
  getStorageInfo,
  clearExpired,
  watch,
  setObjectField,
  getObjectField,
  removeObjectField,
  pushItem,
  popItem,
  checkSupport
} from './storage.js';
```

---

## 🌐 全局配置与检测

### 设置默认存储引擎

```javascript
// 支持 'local', 'session', 'memory'
setDefaultStorage('session');
```

### 检查浏览器存储支持情况

```javascript
const support = checkSupport();
console.log(support);
// → { localStorage: true, sessionStorage: true }
```

---

## 💾 基础存取

### 存储与获取

```javascript
// 存储：支持 expires(秒) 与 namespace
setStorage('token', 'abc123', { namespace: 'auth', expires: 3600 });

// 获取：自动反序列化、过期自动删除
const token = getStorage('token', { namespace: 'auth' });
console.log(token); // → 'abc123'
```

### 删除与清空

```javascript
removeStorage('token', { namespace: 'auth' });

// 清空指定命名空间
clearStorage({ namespace: 'auth' });

// 清空所有
clearStorage();
```

---

## 🔍 辅助方法

### 列出所有键名

```javascript
// 不带 namespace
const allKeys = keys();

// 带命名空间
const appKeys = keys({ namespace: 'app' });
```

### 遍历存储项

```javascript
forEach((key, value) => {
  console.log(key, value);
}, { namespace: 'settings' });
```

### 存储容量信息

```javascript
const info = getStorageInfo();
console.log(`已用 ${info.size} 字节，共 ${info.count} 项`);
```

### 清除已过期项

```javascript
const removedCount = clearExpired();
console.log(`清除 ${removedCount} 个过期项`);
```

---

## 🔔 事件监听

```javascript
// 监听某个键的变化
const unwatch = watch('theme', (newVal, oldVal, key) => {
  console.log(`键 ${key} 由 ${oldVal} 更新为 ${newVal}`);
}, { namespace: 'settings' });

// 停止监听
unwatch();
```

---

## 📂 结构化存储操作

### 对象字段操作

```javascript
// 假设 userInfo 是对象
setStorage('userInfo', { name: 'Alice', age: 30 });
// 设置字段
t:
setObjectField('userInfo', 'token', 'xyz', { namespace: 'app' });

// 获取字段
const userToken = getObjectField('userInfo', 'token', { namespace: 'app' });
console.log(userToken);

// 删除字段
removeObjectField('userInfo', 'age');
```

### 数组操作

```javascript
// 初始数组
setStorage('todoList', [], { namespace: 'app' });

// 推入新项
pushItem('todoList', { id: 1, text: 'Task' }, { namespace: 'app' });

// 弹出最后一项
const last = popItem('todoList', { namespace: 'app' });
console.log(last);
```

---

## 🔒 加密与过期示例

```javascript
// 带加密与过期
function encrypt(str) { /* ... */ return btoa(str); }
function decrypt(str) { /* ... */ return atob(str); }

setStorage('secret', { data: 42 }, {
  namespace: 'secure',
  expires: 120,       // 2 分钟后过期
  encrypt,
  decrypt
});

// 读取时会自动解密
const secret = getStorage('secret', { namespace: 'secure', decrypt });
console.log(secret);
```

---

> 文档示例完毕，可根据项目需求增删功能模块。
