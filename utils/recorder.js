// recorder.js - 录音控制工具库
// 使用时外部 html 必须非模块地导入 recorder-core.js、wav.js 和 pcm.js 

// 录音对象
let recorder = null;

// 录音状态控制
export let isRecordingPaused = false;
export let isRecording = false;
let recorderOpened = false;

// 音频数据缓冲区
let sampleBuf = new Int16Array(0);

// 预录音缓冲区（用于解决首字截断问题）
let preRecordBuffer = new Int16Array(0);
const PRE_RECORD_DURATION = 1000; // 预录音缓冲区时长(毫秒)
let isPreRecording = false; // 是否处于预录音状态

// 事件回调
let onVolumeChange = null;
let onRecordStart = null;
let onRecordStop = null;
let onRecordPause = null;
let onRecordResume = null;
let onRecordData = null;
let onRecordError = null;
let onSendAudioData = null; // 新增：发送音频数据的回调函数

// 初始化录音器
export function initRecorder(options = {}) {
  const config = {
    type: options.type || "pcm",
    bitRate: options.bitRate || 16,
    sampleRate: options.sampleRate || 16000,
    onProcess: processRecordingData,
    // 添加音频约束，启用回声消除和噪声抑制
    audioTrackConstraints: {
      echoCancellation: true,  // 回声消除
      noiseSuppression: true,  // 噪声抑制
      autoGainControl: true,   // 自动增益控制
      channelCount: 1,         // 单声道录音
    }
  };
  
  try {
    recorder = Recorder(config);
    
    // 设置回调函数
    onVolumeChange = options.onVolumeChange;
    onRecordStart = options.onRecordStart;
    onRecordStop = options.onRecordStop;
    onRecordPause = options.onRecordPause;
    onRecordResume = options.onRecordResume;
    onRecordData = options.onRecordData;
    onRecordError = options.onRecordError;
    onSendAudioData = options.onSendAudioData; // 新增：初始化发送数据回调
    
    // 重置缓冲区
    sampleBuf = new Int16Array(0);
    
    // 初始化完成后自动启动预录音
    startPreRecording();
    
    return true;
  } catch (e) {
    console.error("初始化录音器失败:", e);
    return false;
  }
}

// 启动预录音（静默收集音频数据到预录音缓冲区）
export function startPreRecording() {
  if (!recorder) {
    console.error("录音器未初始化");
    return false;
  }
  if (isRecording) return false;

  try {
    if (!recorderOpened) {
      recorder.open(() => {
        recorderOpened = true;
        preRecordBuffer = new Int16Array(0);
        recorder.start();
        isPreRecording = true;
        console.log("预录音已启动");
      }, (err) => {
        console.error("启动预录音失败:", err);
        isPreRecording = false;
      });
    } else {
      // 已经open，直接start
      preRecordBuffer = new Int16Array(0);
      recorder.start();
      isPreRecording = true;
      console.log("预录音已启动（已open）");
    }
    return true;
  } catch (e) {
    console.error("启动预录音失败:", e);
    return false;
  }
}

// 处理录音数据
function processRecordingData(buffer, powerLevel, bufferDuration, bufferSampleRate, newBufferIdx, asyncEnd) {
  // 如果录音已暂停，不处理
  if (isRecordingPaused) {
      return;
  }
  
  // 回调音量级别
  if (onVolumeChange && typeof onVolumeChange === 'function') {
      onVolumeChange(powerLevel);
  }
  
  // 处理录音数据
  if (isRecording || isPreRecording) {
      const data_48k = buffer[buffer.length-1];  
      const array_48k = new Array(data_48k);
      const data_16k = Recorder.SampleData(array_48k, bufferSampleRate, 16000).data;
      
      if (isPreRecording) {
          // 将数据添加到预录音缓冲区
          const newPreRecordBuffer = new Int16Array(preRecordBuffer.length + data_16k.length);
          newPreRecordBuffer.set(preRecordBuffer);
          newPreRecordBuffer.set(data_16k, preRecordBuffer.length);
          preRecordBuffer = newPreRecordBuffer;
          
          // 限制预录音缓冲区大小
          const maxPreRecordSamples = 16000 * (PRE_RECORD_DURATION / 1000); // 16kHz采样率下的样本数
          if (preRecordBuffer.length > maxPreRecordSamples) {
              preRecordBuffer = preRecordBuffer.slice(preRecordBuffer.length - maxPreRecordSamples);
          }
      } else {
          // 正常录音模式
          // 将新数据添加到缓冲区
          const newSampleBuf = new Int16Array(sampleBuf.length + data_16k.length);
          newSampleBuf.set(sampleBuf);
          newSampleBuf.set(data_16k, sampleBuf.length);
          sampleBuf = newSampleBuf;
          
          // console.log("缓冲区大小:", sampleBuf.length, "音量:", powerLevel);
          
          // 按块发送数据到ASR服务
          const CHUNK_SIZE = 2048; // 块大小
          
          // 如果有发送回调并且有足够的数据，按块发送
          if (onSendAudioData && typeof onSendAudioData === 'function') {
              while (sampleBuf.length >= CHUNK_SIZE) {
                  const sendBuf = sampleBuf.slice(0, CHUNK_SIZE);
                  sampleBuf = sampleBuf.slice(CHUNK_SIZE);
                  
                  // 调用发送回调，直接发送ArrayBuffer
                  onSendAudioData(sendBuf.buffer, bufferDuration);
              }
          }
      }
  }
}

// 重置音频缓冲区
export function resetAudioBuffer() {
  sampleBuf = new Int16Array(0);
}

// 开始录音
export function startRecording(withPreBuffer = false) {
  if (!recorder) {
    console.error("录音器未初始化");
    return false;
  }
  return new Promise((resolve, reject) => {
    const doStart = () => {
      resetAudioBuffer();
      if (withPreBuffer && preRecordBuffer.length > 0) {
        const newSampleBuf = new Int16Array(preRecordBuffer.length);
        newSampleBuf.set(preRecordBuffer);
        sampleBuf = newSampleBuf;
        console.log("使用预录音缓冲区，长度:", preRecordBuffer.length);
      }
      recorder.start();
      isRecording = true;
      isPreRecording = false;
      isRecordingPaused = false;
      console.log("开始录音");
      if (onRecordStart && typeof onRecordStart === 'function') onRecordStart();
      resolve(true);
    };

    if (!recorderOpened) {
      recorder.open(() => {
        recorderOpened = true;
        doStart();
      }, (err) => {
        console.error("打开录音失败:", err);
        if (onRecordError && typeof onRecordError === 'function') onRecordError(err);
        reject(err);
      });
    } else {
      doStart();
    }
  });
}

// 停止录音
export function stopRecording() {
  if (!recorder || !isRecording) {
    return Promise.reject("未在录音中");
  }
  
  return new Promise((resolve, reject) => {
    isRecording = false;
    
    // 强制使用wav格式，确保返回的是整段录音数据
    const recConfig = recorder.set;
    const originalType = recConfig.type;
    recConfig.type = "wav"; // 临时修改类型为wav
    
    recorder.stop((blob, duration) => {
      console.log("录音已停止，时长:", duration);
      
      // 恢复原始类型设置
      recConfig.type = originalType;
      
      // 重置缓冲区
      resetAudioBuffer();
      
      if (onRecordStop && typeof onRecordStop === 'function') {
        onRecordStop(blob, duration);
      }
      
      // 停止录音后释放麦克风资源
      closeMicrophone();
      
      // 录音停止后重新启动预录音
      setTimeout(() => {
        startPreRecording();
      }, 300);
      
      resolve({blob, duration});
    }, (err) => {
      console.error("停止录音失败:", err);
      
      // 出错时也恢复原始类型
      recConfig.type = originalType;
      
      // 即使出错也尝试释放麦克风资源
      closeMicrophone();
      
      // 录音停止后重新启动预录音
      setTimeout(() => {
        startPreRecording();
      }, 300);
      
      if (onRecordError && typeof onRecordError === 'function') {
        onRecordError(err);
      }
      
      reject(err);
    });
  });
}

// 暂停录音
export function pauseRecording() {
  if (!recorder || !isRecording || isRecordingPaused) {
    return false;
  }
  
  recorder.pause();
  isRecordingPaused = true;
  console.log("录音已暂停");
  
  if (onRecordPause && typeof onRecordPause === 'function') {
    onRecordPause();
  }
  
  return true;
}

// 恢复录音
export function resumeRecording() {
  if (!recorder || !isRecording || !isRecordingPaused) {
    return false;
  }
  
  recorder.resume();
  isRecordingPaused = false;
  console.log("录音已恢复");
  
  if (onRecordResume && typeof onRecordResume === 'function') {
    onRecordResume();
  }
  
  return true;
}

// 将PCM转换为WAV
export function pcmToWav(data, callback, errorCallback) {
  try {
    Recorder.pcm2wav(
      data,
      (blob, duration) => {
        if (callback && typeof callback === 'function') {
          callback(blob, duration);
        }
      },
      (err) => {
        if (errorCallback && typeof errorCallback === 'function') {
          errorCallback(err);
        }
      }
    );
  } catch (e) {
    if (errorCallback && typeof errorCallback === 'function') {
      errorCallback(e);
    }
  }
}

// 读取WAV文件信息
export function readWavInfo(bytes) {
  if (bytes.byteLength < 44) {
    return null;
  }
  
  const wavView = bytes;
  const eq = function(p, s) {
    for (let i = 0; i < s.length; i++) {
      if (wavView[p+i] != s.charCodeAt(i)) {
        return false;
      }
    }
    return true;
  };
  
  if (eq(0, "RIFF") && eq(8, "WAVEfmt ")) {
    const numCh = wavView[22];
    if (wavView[20] == 1 && (numCh == 1 || numCh == 2)) { // raw pcm 单或双声道
      const sampleRate = wavView[24] + (wavView[25]<<8) + (wavView[26]<<16) + (wavView[27]<<24);
      const bitRate = wavView[34] + (wavView[35]<<8);
      const heads = [wavView.subarray(0, 12)], headSize = 12; // head只保留必要的块
      
      // 搜索data块的位置
      let dataPos = 0;
      for (let i = 12, iL = wavView.length - 8; i < iL;) {
        if (wavView[i] == 100 && wavView[i+1] == 97 && wavView[i+2] == 116 && wavView[i+3] == 97) { // eq(i, "data")
          heads.push(wavView.subarray(i, i+8));
          headSize += 8;
          dataPos = i+8;
          break;
        }
        const i0 = i;
        i += 4;
        i += 4 + wavView[i] + (wavView[i+1]<<8) + (wavView[i+2]<<16) + (wavView[i+3]<<24);
        if (i0 == 12) { // fmt 
          heads.push(wavView.subarray(i0, i));
          headSize += i-i0;
        }
      }
      
      if (dataPos) {
        const wavHead = new Uint8Array(headSize);
        for (let i = 0, n = 0; i < heads.length; i++) {
          wavHead.set(heads[i], n);
          n += heads[i].length;
        }
        
        return {
          sampleRate: sampleRate,
          bitRate: bitRate,
          numChannels: numCh,
          wavHead44: wavHead,
          dataPos: dataPos
        };
      }
    }
  }
  
  return null;
}

// 请求访问麦克风权限
export function requestMicrophoneAccess() {
  return new Promise((resolve, reject) => {
    try {
      // 添加音频约束，启用回声消除和噪声抑制
      const audioConstraints = {
        audio: {
          echoCancellation: true,  // 回声消除
          noiseSuppression: true,  // 噪声抑制
          autoGainControl: true,   // 自动增益控制
          channelCount: 1,         // 单声道录音
          sampleRate: 16000        // 采样率
        }
      };
      
      navigator.mediaDevices.getUserMedia(audioConstraints)
        .then((stream) => {
          console.log("麦克风访问成功，已启用回声消除和噪声抑制");
          // 关闭测试流
          stream.getTracks().forEach(track => track.stop());
          resolve(true);
        })
        .catch((err) => {
          console.error("麦克风访问失败:", err);
          // 如果高级功能失败，尝试基本访问
          console.log("尝试基本麦克风访问...");
          navigator.mediaDevices.getUserMedia({ audio: true })
            .then((stream) => {
              console.log("基本麦克风访问成功");
              stream.getTracks().forEach(track => track.stop());
              resolve(true);
            })
            .catch((basicErr) => {
              console.error("基本麦克风访问也失败:", basicErr);
              reject(basicErr);
            });
        });
    } catch (e) {
      console.error("麦克风访问测试异常:", e);
      reject(e);
    }
  });
}

// 关闭麦克风资源
export function closeMicrophone() {
  if (!recorder) return false;
  try {
    recorder.close();
    recorderOpened = false;
    console.log("麦克风资源已释放");
    return true;
  } catch (e) {
    console.error("关闭麦克风资源失败:", e);
    return false;
  }
}

/**
 * 获取当前录音数据（WAV格式）
 * 注意：此方法不会停止当前录音，只是获取当前已录制的数据
 * @returns {Promise<{blob: Blob, duration: number}>} 返回一个Promise，包含WAV格式的音频数据和时长
 */
export function getCurrentRecording() {
  if (!recorder || !isRecording) {
    return Promise.reject("未在录音中");
  }
  
  return new Promise((resolve, reject) => {
    try {
      // 创建一个recorder的副本用于获取数据，不影响当前录音
      let recCopy = recorder;
      
      // 使用mock方法获取当前录音数据，不会影响原始录音
      recCopy.mock(recCopy.buffers, recCopy.srcSampleRate).stop((blob, duration) => {
        console.log("获取当前录音，时长:", duration);
        resolve({blob, duration});
      }, (err) => {
        console.error("获取当前录音失败:", err);
        reject(err);
      });
    } catch (e) {
      console.error("获取当前录音异常:", e);
      reject(e);
    }
  });
}

/**
 * 获取当前录音器
 * @returns {Recorder} 返回当前录音器  
 */
export function getRecorder() {
  return recorder;
}

/**
 * 获取当前录音器配置
 * @returns {Object} 返回当前录音器配置  
 */
export function getRecorderConfig() {
  return recorder.config;
}