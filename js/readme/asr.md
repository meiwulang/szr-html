# 数字人语音识别模块 (ASR) 使用指南

## 目录
- [简介](#简介)
- [快速开始](#快速开始)
- [核心功能](#核心功能)
- [配置项](#配置项)
- [API 参考](#api-参考)
- [事件系统](#事件系统)
- [使用示例](#使用示例)
- [唤醒词功能](#唤醒词功能)
- [常见问题](#常见问题)

## 简介

ASR (Automatic Speech Recognition) 模块提供完整的语音识别管理功能，支持实时语音转文字、唤醒词检测和状态管理。该模块采用事件驱动架构，将语音识别与具体业务逻辑解耦，便于集成到不同场景。

### 特性

- 支持多种语音识别模式（在线、离线、2pass 模式）
- 唤醒词检测和管理
- 事件驱动架构
- 状态管理和通知机制
- 配置持久化
- 错误处理

## 快速开始

### 1. 导入模块

```javascript
import {
  initASR,
  processASRMessage,
  handleFinalASRResult,
  addASREventListener,
  ASR_EVENTS
} from './js/core/asr.js';
```

### 2. 初始化

```javascript
// 使用默认配置初始化
initASR();

// 或使用自定义配置初始化
initASR({
  maxTextLength: 1000,
  micMuteDuration: 3000,
  useWakeWord: true,
  mode: '2pass-offline'
});
```

### 3. 添加事件监听

```javascript
// 监听最终识别结果
addASREventListener(ASR_EVENTS.FINAL_RESULT, (result) => {
  console.log('识别结果:', result.text);
  // 处理识别结果...
});

// 监听状态变化
addASREventListener(ASR_EVENTS.STATUS_CHANGE, (data) => {
  console.log('ASR状态变更:', data.status);
  // 更新UI状态...
});
```

### 4. 处理WebSocket消息

```javascript
// WebSocket收到消息时调用
webSocket.onmessage = (event) => {
  const result = processASRMessage(event.data);
  if (result) {
    // 处理中间结果...
  }
};
```

## 核心功能

### 语音识别处理

- 实时处理WebSocket消息中的语音识别结果
- 支持多种ASR模式
- 结果格式化和处理
- 自动处理过长文本

### 状态管理

- 跟踪ASR的工作状态：空闲、连接中、已连接、监听中、处理中、错误
- 状态变更通知

### 唤醒词检测

- 集成唤醒词检测功能
- 支持拼音匹配

## 配置项

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| maxTextLength | number | 500 | 最大文本长度，超过会自动清空 |
| micMuteDuration | number | 5000 | 麦克风静音时间(毫秒) |
| useWakeWord | boolean | true | 是否启用唤醒词检测 |
| mode | string | '2pass-offline' | ASR模式，可选值：'2pass-offline'、'online'、'offline' |

## API 参考

### 初始化和配置

#### `initASR(config)`

初始化ASR模块

- `config`: 配置对象，可选

#### `setASRConfig(config)`

更新ASR配置

- `config`: 新配置对象

#### `getASRConfig()`

获取当前ASR配置

- 返回: 当前配置对象

### 事件管理

#### `addASREventListener(eventType, callback)`

添加事件监听器

- `eventType`: 事件类型，见ASR_EVENTS
- `callback`: 回调函数
- 返回: 移除监听器的函数

#### `removeASREventListener(eventType, callback)`

移除事件监听器

- `eventType`: 事件类型
- `callback`: 回调函数

### 消息处理

#### `processASRMessage(data)`

处理WebSocket接收到的ASR消息

- `data`: WebSocket接收到的消息数据
- 返回: 处理后的ASR结果对象

#### `handleFinalASRResult(text, options, onSuccess, onError)`

处理最终ASR结果并发送到后端

- `text`: 识别文本
- `options`: 选项对象，可选
- `onSuccess`: 成功回调，可选
- `onError`: 错误回调，可选

### 状态和文本管理

#### `clearRecognitionText()`

清空识别文本

#### `getCurrentText()`

获取当前识别文本

#### `getASRStatus()`

获取当前ASR状态

## 事件系统

ASR模块提供了以下事件类型：

| 事件常量 | 说明 | 事件数据 |
|----------|------|----------|
| ASR_EVENTS.RESULT | 有新的识别结果 | `{text, fullText, timestamp, isFinal, mode}` |
| ASR_EVENTS.FINAL_RESULT | 最终识别结果 | `{text, timestamp, isFinal, mode, wakeWord?}` |
| ASR_EVENTS.ERROR | 识别错误 | `{error, message}` |
| ASR_EVENTS.STATUS_CHANGE | 状态变化 | `{status, message?}` |

## 使用示例

### 基本用法

```javascript
import { initASR, addASREventListener, ASR_EVENTS, processASRMessage } from './js/core/asr.js';

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  // 初始化ASR
  initASR({
    useWakeWord: true,
    mode: '2pass-offline'
  });
  
  // 设置事件监听器
  setupASREventListeners();
});

// 设置事件监听
function setupASREventListeners() {
  // 监听最终结果
  addASREventListener(ASR_EVENTS.FINAL_RESULT, (result) => {
    console.log('最终识别结果:', result);
    
    // 更新UI显示
    document.getElementById('recognition-result').textContent = result.text;
    
    // 如果有唤醒词匹配
    if (result.wakeWord) {
      console.log('检测到唤醒词:', result.wakeWord.word);
      // 执行唤醒后的操作...
    }
    
    // 发送到后端处理
    sendToBackend(result.text);
  });
  
  // 监听中间结果
  addASREventListener(ASR_EVENTS.RESULT, (result) => {
    // 更新实时预览
    document.getElementById('recognition-preview').textContent = result.fullText;
  });
  
  // 监听状态变化
  addASREventListener(ASR_EVENTS.STATUS_CHANGE, (data) => {
    // 更新状态显示
    document.getElementById('asr-status').textContent = data.status;
    
    if (data.message) {
      console.log('ASR状态信息:', data.message);
    }
  });
  
  // 监听错误
  addASREventListener(ASR_EVENTS.ERROR, (data) => {
    console.error('ASR错误:', data.error);
    document.getElementById('error-message').textContent = data.message;
  });
}

// WebSocket连接示例
let asrConnection = null;

function connectToASR() {
  asrConnection = new WebSocket('wss://www.funasr.com:10096/');
  
  asrConnection.onopen = () => {
    console.log('ASR连接成功');
    
    // 发送初始化请求
    const request = {
      "chunk_size": [5, 10, 5],
      "wav_name": "h5",
      "is_speaking": true,
      "chunk_interval": 10,
      "itn": true,
      "mode": "2pass-offline",
    };
    
    asrConnection.send(JSON.stringify(request));
  };
  
  asrConnection.onmessage = (event) => {
    // 使用ASR模块处理消息
    processASRMessage(event.data);
  };
  
  asrConnection.onerror = (error) => {
    console.error('ASR连接错误:', error);
  };
  
  asrConnection.onclose = () => {
    console.log('ASR连接已关闭');
  };
}

// 发送到后端
function sendToBackend(text) {
  fetch('/api/human', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text: text,
      sessionId: getCurrentSessionId()
    })
  })
  .then(response => response.json())
  .then(data => {
    console.log('后端响应:', data);
  })
  .catch(error => {
    console.error('发送失败:', error);
  });
}

// 获取会话ID
function getCurrentSessionId() {
  return document.getElementById('sessionid').value || '1';
}
```

### 与React集成示例

```jsx
import React, { useEffect, useState } from 'react';
import { initASR, addASREventListener, ASR_EVENTS, processASRMessage } from '../js/core/asr.js';

function ASRComponent() {
  const [recognizedText, setRecognizedText] = useState('');
  const [previewText, setPreviewText] = useState('');
  const [asrStatus, setAsrStatus] = useState('idle');
  const [error, setError] = useState(null);
  
  useEffect(() => {
    // 初始化ASR
    initASR({
      useWakeWord: true
    });
    
    // 监听最终结果
    const finalResultListener = addASREventListener(ASR_EVENTS.FINAL_RESULT, (result) => {
      setRecognizedText(result.text);
      // 处理唤醒词等...
    });
    
    // 监听中间结果
    const resultListener = addASREventListener(ASR_EVENTS.RESULT, (result) => {
      setPreviewText(result.fullText);
    });
    
    // 监听状态变化
    const statusListener = addASREventListener(ASR_EVENTS.STATUS_CHANGE, (data) => {
      setAsrStatus(data.status);
    });
    
    // 监听错误
    const errorListener = addASREventListener(ASR_EVENTS.ERROR, (data) => {
      setError(data.message);
    });
    
    // 清理函数
    return () => {
      finalResultListener();
      resultListener();
      statusListener();
      errorListener();
    };
  }, []);
  
  // 处理WebSocket消息(示意)
  useEffect(() => {
    function handleWebSocketMessage(data) {
      processASRMessage(data);
    }
    
    // 假设webSocket已在其他地方初始化
    window.webSocket?.addEventListener('message', handleWebSocketMessage);
    
    return () => {
      window.webSocket?.removeEventListener('message', handleWebSocketMessage);
    };
  }, []);
  
  return (
    <div className="asr-container">
      <div className="status">状态: {asrStatus}</div>
      
      {error && <div className="error">{error}</div>}
      
      <div className="preview">
        <h4>实时预览</h4>
        <p>{previewText || '等待语音输入...'}</p>
      </div>
      
      <div className="result">
        <h4>识别结果</h4>
        <p>{recognizedText || '尚无结果'}</p>
      </div>
    </div>
  );
}

export default ASRComponent;
```

## 唤醒词功能

启用唤醒词功能后，ASR模块会自动检测识别文本中是否包含唤醒词。如果检测到，会在结果对象中添加`wakeWord`属性。

### 唤醒词结果示例

```javascript
{
  text: "小飞鼠你好",
  timestamp: 1620000000000,
  isFinal: true,
  mode: "2pass-offline",
  wakeWord: {
    word: "小飞鼠",
    value: "你好，小飞鼠数字人",
    matchedText: "小飞鼠你好"
  }
}
```

## 常见问题

### Q: 如何处理长时间识别?

A: ASR模块内置了文本长度限制机制，当文本超过`maxTextLength`设置时，会自动清空文本并触发状态变更事件。
你可以在初始化时配置这个值：

```javascript
initASR({
  maxTextLength: 1000 // 允许更长的文本
});
```

### Q: 如何集成到现有项目?

A: ASR模块设计为独立组件，只需按照上面的使用示例导入必要的函数并初始化即可。通过事件系统与项目其他部分通信，无需紧耦合。

### Q: 如何处理不同的语音识别后端?

A: ASR模块主要负责解析和处理WebSocket消息，底层使用的语音识别服务可以灵活替换。只需修改WebSocket连接地址并保持消息格式兼容即可。 