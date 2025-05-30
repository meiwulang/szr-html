
# Speaker-Detector.js 扬声器检测工具库

一个用于检测系统或媒体元素音频输出状态的工具库，可用于监测扬声器是否正在播放声音。

## 功能特点

- 检测系统或指定媒体元素的音频输出
- 实时监测音量变化
- 自定义音量阈值和检测间隔
- 提供音频播放开始/结束事件回调

## 使用方法

### 初始化检测器

```javascript
import { initDetector, startDetection } from './utils/speaker-detector.js';

// 初始化检测器
initDetector({
  volumeThreshold: 20, // 音量阈值
  checkInterval: 100, // 检测间隔(毫秒)
  speakingHoldTime: 300, // 声音停止后保持状态的时间(毫秒)
  onSpeakingStart: (volume) => {
    console.log('检测到声音开始，音量:', volume);
  },
  onSpeakingEnd: () => {
    console.log('检测到声音结束');
  },
  onVolumeChange: (volume) => {
    console.log('当前音量:', volume);
    // 更新音量显示
    document.getElementById('speaker-volume').style.width = `${volume}%`;
  },
  onError: (error) => {
    console.error('扬声器检测错误:', error);
  }
});

// 启动检测
startDetection().then(() => {
  console.log('扬声器检测已启动');
}).catch(err => {
  console.error('启动扬声器检测失败:', err);
});
```

### 检测特定媒体元素

```javascript
import { startDetection, stopDetection } from './utils/speaker-detector.js';

// 检测特定的音频或视频元素
const audioElement = document.getElementById('my-audio');
startDetection(audioElement).then(() => {
  console.log('开始检测音频元素的声音输出');
});

// 停止检测
document.getElementById('stop-btn').addEventListener('click', () => {
  stopDetection();
});
```

### 更新检测配置

```javascript
import { updateConfig } from './utils/speaker-detector.js';

// 更新配置
updateConfig({
  volumeThreshold: 30, // 提高音量阈值
  speakingHoldTime: 500 // 增加声音保持时间
});
```

### 获取状态和配置

```javascript
import { 
  isSpeaking, 
  isDetecting, 
  getConfig, 
  getAudioContext 
} from './utils/speaker-detector.js';

// 检查当前状态
console.log('是否正在发声:', isSpeaking);
console.log('是否正在检测:', isDetecting);

// 获取当前配置
const config = getConfig();
console.log('当前音量阈值:', config.volumeThreshold);

// 获取音频上下文
const audioContext = getAudioContext();
```

## 注意事项

1. 系统音频检测在某些浏览器中可能不可用
2. 检测特定媒体元素时，元素必须处于可播放状态
3. 为了更好的性能，不使用时应调用stopDetection()释放资源 