# Recorder.js 录音工具库

一个简单易用的JavaScript录音控制工具库，提供麦克风录音、暂停/恢复、音量监测等功能。

## 功能特点

- 麦克风录音控制（开始/停止/暂停/恢复）
- 音量实时监测
- 自动静音检测
- PCM/WAV格式转换
- WAV文件信息读取
- 麦克风权限测试

## 安装

```html
<!-- 引入依赖库 -->
<script src="path/to/recorder.js"></script>
```

## API 参考

### 初始化

```javascript
import { initRecorder } from './utils/recorder.js';

// 初始化录音器
initRecorder({
  type: "pcm", // 录音类型，可选值：pcm, wav
  bitRate: 16, // 比特率
  sampleRate: 16000, // 采样率
  onVolumeChange: (volume) => {
    console.log('当前音量:', volume);
  },
  onRecordStart: () => {
    console.log('录音开始');
  },
  onRecordStop: (blob, duration) => {
    console.log('录音结束，时长:', duration);
  },
  onRecordPause: () => {
    console.log('录音暂停');
  },
  onRecordResume: () => {
    console.log('录音恢复');
  },
  onRecordData: (data, duration) => {
    console.log('收到录音数据，时长:', duration);
  },
  onRecordError: (error) => {
    console.error('录音错误:', error);
  }
});
```

### 录音控制

```javascript
import { 
  startRecording, 
  stopRecording, 
  pauseRecording, 
  resumeRecording,
  isRecording,
  isRecordingPaused
} from './utils/recorder.js';

// 开始录音
startRecording().then(() => {
  console.log('录音已开始');
}).catch(err => {
  console.error('开始录音失败:', err);
});

// 停止录音
stopRecording().then(({blob, duration}) => {
  console.log('录音已停止，时长:', duration);
  // 可以使用blob进行音频播放或发送
}).catch(err => {
  console.error('停止录音失败:', err);
});

// 暂停录音
pauseRecording();

// 恢复录音
resumeRecording();

// 检查录音状态
console.log('是否正在录音:', isRecording);
console.log('录音是否暂停:', isRecordingPaused);
```

### 音频处理

```javascript
import { pcmToWav, readWavInfo } from './utils/recorder.js';

// PCM转WAV
pcmToWav(
  {sampleRate: 16000, bitRate: 16, blob: pcmBlob},
  (wavBlob, duration) => {
    console.log('WAV转换成功，时长:', duration);
    // 使用wavBlob进行音频播放或发送
  },
  (error) => {
    console.error('WAV转换失败:', error);
  }
);

// 读取WAV文件信息
const wavInfo = readWavInfo(wavArrayBuffer);
console.log('WAV文件信息:', wavInfo);
```

### 工具函数

```javascript
import { testMicrophoneAccess, setRecorderConfig } from './utils/recorder.js';

// 测试麦克风访问权限
testMicrophoneAccess().then(() => {
  console.log('麦克风访问正常');
}).catch(err => {
  console.error('麦克风访问失败:', err);
});

// 设置录音配置
setRecorderConfig({
  micMuteDuration: 3000, // 麦克风静音持续时间(毫秒)
  recoveryCheckInterval: 100, // 恢复检查间隔(毫秒)
  audioVolumeThreshold: 20 // 音量阈值
});
```

## 使用示例

```javascript
import { 
  initRecorder, 
  startRecording, 
  stopRecording,
  pauseRecording,
  resumeRecording
} from './utils/recorder.js';

// 初始化录音器
initRecorder({
  onVolumeChange: (volume) => {
    // 更新音量显示
    document.getElementById('volume-meter').style.width = `${volume}%`;
  },
  onRecordData: (data, duration) => {
    // 处理录音数据，例如发送到服务器
    console.log(`收到 ${data.length} 字节的录音数据`);
  }
});

// 绑定按钮事件
document.getElementById('start-btn').addEventListener('click', () => {
  startRecording();
});

document.getElementById('stop-btn').addEventListener('click', () => {
  stopRecording().then(({blob}) => {
    // 创建音频元素播放录音
    const audioURL = URL.createObjectURL(blob);
    const audio = document.getElementById('audio-player');
    audio.src = audioURL;
    audio.play();
  });
});

document.getElementById('pause-btn').addEventListener('click', () => {
  pauseRecording();
});

document.getElementById('resume-btn').addEventListener('click', () => {
  resumeRecording();
});
```

## 兼容性

本工具库依赖浏览器的 `getUserMedia` API，支持大多数现代浏览器。在iOS设备上可能需要用户交互才能开始录音。

## 注意事项

1. 录音前需确保已获得用户麦克风权限
2. 在某些浏览器中，只有在HTTPS或localhost环境下才能使用麦克风
3. 在移动设备上，可能需要用户交互才能开始录音 