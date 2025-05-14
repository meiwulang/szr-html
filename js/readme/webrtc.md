# WebRTC Utils 使用示例文档

本模块封装了一套用于 WebRTC 客户端初始化、连接、轨道处理和资源释放的工具函数，适用于与远端媒体服务器建立音视频流连接。

---

## 1. 创建 PeerConnection

```javascript
import { createPeerConnection } from './webrtc-utils.js';

const config = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' }
    ]
};

const pc = createPeerConnection(config);
```

---

## 2. 添加视频/音频收发器

```javascript
import { addTransceivers } from './webrtc-utils.js';

addTransceivers(pc); // 设置为只接收音视频
```

---

## 3. 创建 offer 并设置本地描述

```javascript
import { createOfferAndSetLocalDescription } from './webrtc-utils.js';

await createOfferAndSetLocalDescription(pc);
console.log('本地描述设置成功，等待 ICE 收集完毕');
```

---

## 4. 与服务器交换 SDP 描述

```javascript
import { exchangeDescriptions } from './webrtc-utils.js';

await exchangeDescriptions(pc, pc.localDescription, '/offer');
console.log('远程描述设置完成');
```

---

## 5. 处理视频轨道并绑定到 Video 标签

```javascript
import { handleVideoTrack } from './webrtc-utils.js';

const videoEl = document.querySelector('#remoteVideo');
handleVideoTrack(pc, videoEl);
```

---

## 6. 处理音频轨道并绑定到 Audio 标签

```javascript
import { handleAudioTrack } from './webrtc-utils.js';

const audioEl = document.querySelector('#remoteAudio');
handleAudioTrack(pc, audioEl);
```

---

## 7. 关闭连接与释放资源

```javascript
import { closeConnection } from './webrtc-utils.js';

closeConnection(pc, videoEl, audioEl);
console.log('连接关闭，资源已释放');
```

---

## 注意事项

* 所有接口均为轻量封装，适合快速搭建 WebRTC 客户端。
* 默认传入 `direction: 'recvonly'`，适用于播放远程媒体流。
* 使用 `exchangeDescriptions` 时需保证服务器能正确处理 WebRTC 的 offer/answer 协议。
* `closeConnection` 会彻底停止轨道，释放资源，避免浏览器内存泄漏。

---

如需更多功能如双向通信、ICE 候选发送、数据通道支持等，可在此基础上扩展。
