# 人脸检测模块 (face_detection.js) 文档

## 概述

`face_detection.js` 是一个基于 face-api.js 的人脸检测模块，提供了人脸检测、识别和身份验证功能。该模块能够打开摄像头、检测人脸、验证身份、注册新用户等功能，适用于需要人脸验证的场景，如语音识别前的身份确认。

## 依赖

- **face-api.js**: 提供基础人脸检测和识别功能
- **utils/face.js**: 通用人脸检测工具库
- **utils/storage.js**: 存储管理工具

## 存储命名空间

```javascript
const STORAGE_NAMESPACE = {
    FACE_CONFIG: 'digitalHuman:face:config',
    FACE_PROFILES: 'digitalHuman:face:profiles'
};
```

## 配置选项

`face_detection.js` 暴露了 `faceDetectionConfig` 对象，包含以下配置项：

| 配置项 | 类型 | 默认值 | 说明 |
|------|------|-------|------|
| `useFaceDetection` | Boolean | `true` | 是否开启人脸检测 |
| `requireVerification` | Boolean | `false` | 是否需要身份验证 |
| `detectionInterval` | Number | `150` | 检测间隔(毫秒) |
| `verificationThreshold` | Number | `0.6` | 身份验证阈值(0-1之间，越小越严格) |
| `autoSaveProfile` | Boolean | `true` | 是否自动保存人脸特征 |
| `displayDetectionBox` | Boolean | `false` | 是否显示人脸框 |

## API 参考

### 初始化与配置

#### `initFaceDetection(MODEL_URL)`

初始化人脸检测模块。

- **参数**：
  - `MODEL_URL` (String): 模型文件路径，默认为 `'./vendors/face-api/models/'`
- **返回值**：Promise<Boolean> - 初始化是否成功
- **示例**：
  ```javascript
  await initFaceDetection('./vendors/face-api/models/');
  ```

### 摄像头控制

#### `openCamera()`

打开摄像头。

- **返回值**：Promise<MediaStream> - 摄像头媒体流
- **示例**：
  ```javascript
  const stream = await openCamera();
  ```

#### `closeCamera()`

关闭摄像头。

- **示例**：
  ```javascript
  closeCamera();
  ```

### 人脸检测框控制

#### `showFaceDetectionBox()`

显示人脸检测框。

- **返回值**：Promise<Boolean> - 显示是否成功
- **示例**：
  ```javascript
  await showFaceDetectionBox();
  ```

#### `hideFaceDetectionBox()`

隐藏人脸检测框。

- **示例**：
  ```javascript
  hideFaceDetectionBox();
  ```

### 人脸检测与验证

#### `startFaceDetection(withVerification)`

开始人脸检测。

- **参数**：
  - `withVerification` (Boolean): 是否需要身份验证，默认为 `false`
- **返回值**：Promise<Boolean> - 开始检测是否成功
- **示例**：
  ```javascript
  await startFaceDetection(true); // 开始检测并进行身份验证
  ```

#### `stopFaceDetection()`

停止人脸检测。

- **示例**：
  ```javascript
  stopFaceDetection();
  ```

#### `registerCurrentFace(label, faceVideoElement)`

手动注册当前人脸。

- **参数**：
  - `label` (String): 用户名称/标签
  - `faceVideoElement` (HTMLVideoElement): 视频元素
- **返回值**：Promise<Boolean> - 注册是否成功
- **示例**：
  ```javascript
  const videoElement = document.getElementById('face-video');
  const success = await registerCurrentFace('张三', videoElement);
  ```

#### `getFaceVerificationStatus()`

获取当前验证状态。

- **返回值**：Object - 包含以下属性：
  - `isDetecting` (Boolean): 是否正在检测中
  - `hasDetectedFace` (Boolean): 是否检测到了人脸
  - `isVerified` (Boolean): 是否已验证身份
  - `verifiedUser` (String|null): 已验证的用户ID
- **示例**：
  ```javascript
  const status = getFaceVerificationStatus();
  if (status.isVerified) {
    console.log(`已验证用户: ${status.verifiedUser}`);
  }
  ```

### 配置管理

#### `setDetectionInterval(interval)`

设置检测间隔。

- **参数**：
  - `interval` (Number): 间隔时间(毫秒)，范围100-2000
- **示例**：
  ```javascript
  setDetectionInterval(300); // 设置检测间隔为300ms
  ```

#### `setVerificationThreshold(threshold)`

设置身份验证阈值。

- **参数**：
  - `threshold` (Number): 阈值，范围0-1，越小越严格
- **示例**：
  ```javascript
  setVerificationThreshold(0.5); // 设置更严格的验证阈值
  ```

### 数据管理

#### `clearUserFaceProfile(userId)`

清除指定用户的人脸数据。

- **参数**：
  - `userId` (String): 用户ID
- **示例**：
  ```javascript
  clearUserFaceProfile('user_1234567890');
  ```

#### `clearAllFaceProfiles()`

清除所有人脸数据。

- **示例**：
  ```javascript
  clearAllFaceProfiles();
  ```

## 使用示例

### 基本使用流程

```javascript
import { 
  initFaceDetection, 
  showFaceDetectionBox,
  startFaceDetection, 
  stopFaceDetection,
  getFaceVerificationStatus 
} from './core/face_detection.js';

// 初始化
async function init() {
  await initFaceDetection();
  console.log('人脸检测初始化完成');
}

// 验证人脸身份
async function verifyFace() {
  // 显示人脸检测框
  await showFaceDetectionBox();
  
  // 开始检测，需要身份验证
  await startFaceDetection(true);
  
  // 等待一段时间
  await new Promise(resolve => setTimeout(resolve, 5000));
  
  // 获取验证结果
  const status = getFaceVerificationStatus();
  
  if (status.isVerified) {
    console.log(`身份验证成功，用户ID: ${status.verifiedUser}`);
    // 执行需要身份验证的操作
  } else {
    console.log('身份验证失败');
  }
  
  // 停止检测
  stopFaceDetection();
}

// 在语音识别前验证身份
async function beforeSpeechRecognition() {
  try {
    await showFaceDetectionBox();
    await startFaceDetection(false); // 只检测是否有人脸，不需要验证身份
    
    // 等待一段时间
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // 获取检测结果
    const status = getFaceVerificationStatus();
    
    if (status.hasDetectedFace) {
      console.log('检测到人脸，开始语音识别');
      // 开始语音识别
    } else {
      console.log('未检测到人脸，取消语音识别');
    }
  } finally {
    // 停止检测并隐藏检测框
    stopFaceDetection();
  }
}

// 注册新用户
async function registerNewUser(username) {
  await showFaceDetectionBox();
  const videoElement = document.getElementById('face-video');
  
  // 等待一段时间确保视频已加载
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // 注册用户
  const success = await registerCurrentFace(username, videoElement);
  
  if (success) {
    console.log(`用户 ${username} 注册成功`);
  } else {
    console.log('用户注册失败');
  }
  
  // 隐藏检测框
  hideFaceDetectionBox();
}
```

### 在HTML中设置人脸检测容器

```html
<!-- 人脸检测摄像头容器 -->
<div id="face-detection-container" style="display:none; position: fixed; top: 20px; right: 20px; z-index: 1010; background: rgba(0,0,0,0.6); border-radius: 8px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.3);">
    <video id="face-video" width="320" height="240" autoplay muted style="transform: scaleX(-1);"></video>
    <canvas id="face-canvas" width="320" height="240" style="position: absolute; top: 0; left: 0; transform: scaleX(-1);"></canvas>
    <div id="face-status" style="position: absolute; bottom: 10px; left: 10px; color: white; font-size: 14px; background: rgba(0,0,0,0.5); padding: 5px 10px; border-radius: 4px;">等待检测...</div>
    <div id="face-controls" style="position: absolute; top: 10px; right: 10px; display: flex; gap: 5px;">
        <button id="face-close-btn" style="background: #f44336; color: white; border: none; border-radius: 4px; padding: 4px 8px; font-size: 12px; cursor: pointer;">关闭</button>
    </div>
</div>
```

### 绑定人脸检测框控制按钮

```javascript
document.getElementById('face-close-btn').addEventListener('click', () => {
  hideFaceDetectionBox();
});
```

## 注意事项

1. 使用前请确保已在页面中引入 face-api.js 库
2. 需要有正确的DOM元素结构（包含指定ID的video、canvas和status元素）
3. 人脸识别需要用户授权摄像头权限
4. 人脸特征数据会保存在 storage 中，可以通过 `clearAllFaceProfiles()` 清除
5. 验证阈值建议根据实际情况调整，值越小要求越严格
