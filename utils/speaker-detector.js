// speaker-detector.js - 扬声器检测工具库

// 扬声器状态
export let isSpeaking = false;
export let isDetecting = false;

// 音频分析相关变量
let audioContext = null;
let audioAnalyser = null;
let audioSource = null;
let dataArray = null;
let analyseInterval = null;

// 配置参数
let volumeThreshold = 20; // 音量阈值，当检测到的音量高于此值时认为有声音输出
let checkInterval = 200; // 检测间隔时间(毫秒)
let speakingHoldTime = 300; // 声音停止后保持"正在发声"状态的时间(毫秒)
let minDecibels = -90; // 分析器最小分贝值
let maxDecibels = -10; // 分析器最大分贝值
let fftSize = 1024; // FFT大小，必须是2的幂

// 最后一次检测到声音的时间
let lastSoundTime = 0;

// 事件回调
let onSpeakingStart = null; // 开始发声时的回调
let onSpeakingEnd = null; // 结束发声时的回调
let onSpeaking = null; // 每次检测到声音超过阈值的生命周期回调
let onVolumeChange = null; // 音量变化时的回调
let onError = null; // 错误回调

/**
 * 初始化扬声器检测器
 * @param {Object} options 配置选项
 * @param {number} [options.volumeThreshold=20] 音量阈值
 * @param {number} [options.checkInterval=200] 检测间隔(毫秒)
 * @param {number} [options.speakingHoldTime=300] 声音停止后保持状态的时间(毫秒)
 * @param {number} [options.minDecibels=-90] 分析器最小分贝值
 * @param {number} [options.maxDecibels=-10] 分析器最大分贝值
 * @param {number} [options.fftSize=1024] FFT大小
 * @param {Function} [options.onSpeakingStart] 开始发声回调
 * @param {Function} [options.onSpeakingEnd] 结束发声回调
 * @param {Function} [options.onSpeaking] 每次检测到声音超过阈值的生命周期回调
 * @param {Function} [options.onVolumeChange] 音量变化回调，参数为音量值(0-100)
 * @param {Function} [options.onError] 错误回调
 * @returns {boolean} 初始化是否成功
 */
export function initDetector(options = {}) {
  try {
    // 设置配置参数
    if (options.volumeThreshold !== undefined) volumeThreshold = options.volumeThreshold;
    if (options.checkInterval !== undefined) checkInterval = options.checkInterval;
    if (options.speakingHoldTime !== undefined) speakingHoldTime = options.speakingHoldTime;
    if (options.minDecibels !== undefined) minDecibels = options.minDecibels;
    if (options.maxDecibels !== undefined) maxDecibels = options.maxDecibels;
    if (options.fftSize !== undefined) fftSize = options.fftSize;
    
    // 设置回调函数
    onSpeakingStart = options.onSpeakingStart;
    onSpeakingEnd = options.onSpeakingEnd;
    onSpeaking = options.onSpeaking;
    onVolumeChange = options.onVolumeChange;
    onError = options.onError;
    
    return true;
  } catch (e) {
    console.error("初始化扬声器检测器失败:", e);
    if (onError && typeof onError === 'function') {
      onError(e);
    }
    return false;
  }
}

/**
 * 启动扬声器检测
 * @param {HTMLMediaElement|HTMLMediaElement[]} mediaElements 单个媒体元素或媒体元素数组
 * @returns {Promise<boolean>} 是否成功启动检测
 */
export function startDetection(mediaElements = null) {
  return new Promise((resolve, reject) => {
    if (isDetecting) {
      resolve(true);
      return;
    }
    
    // 转换为数组便于统一处理
    const elementsArray = Array.isArray(mediaElements) ? mediaElements : (mediaElements ? [mediaElements] : []);
    
    try {
      // 创建音频上下文
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      // 创建分析器
      audioAnalyser = audioContext.createAnalyser();
      audioAnalyser.minDecibels = minDecibels;
      audioAnalyser.maxDecibels = maxDecibels;
      audioAnalyser.fftSize = fftSize;
      
      // 创建数据数组
      dataArray = new Uint8Array(audioAnalyser.frequencyBinCount);
      
      // 创建合并节点用于混合多个音频源
      const merger = audioContext.createChannelMerger(elementsArray.length || 1);
      merger.connect(audioAnalyser);
      audioAnalyser.connect(audioContext.destination);
      
      // 没有媒体元素则尝试系统音频
      if (elementsArray.length === 0) {
        fallbackToSystemAudio(resolve, reject);
        return;
      }
      
      // 连接所有媒体元素
      const connectionPromises = elementsArray.map((mediaElement, index) => {
        return new Promise((resolveConnection) => {
          try {
            // 检查是否WebRTC流
            const isWebRTCStream = mediaElement.srcObject && 
                                (mediaElement.srcObject instanceof MediaStream);
            
            let source;
            if (isWebRTCStream) {
              // mediaElement.crossOrigin = "anonymous";
              
              if (typeof mediaElement.captureStream === 'function') {
                const stream = mediaElement.captureStream();
                source = audioContext.createMediaStreamSource(stream);
              } else {
                volumeThreshold = Math.max(5, volumeThreshold / 2);
                source = audioContext.createMediaElementSource(mediaElement);
              }
            } else {
              source = audioContext.createMediaElementSource(mediaElement);
            }
            
            // 连接到合并器
            source.connect(merger, 0, index % merger.numberOfInputs);
            resolveConnection(true);
          } catch (error) {
            console.warn(`连接媒体元素 ${index} 失败:`, error);
            resolveConnection(false);
          }
        });
      });
      
      // 等待所有连接尝试完成
      Promise.all(connectionPromises).then(results => {
        const connectedCount = results.filter(r => r).length;
        
        if (connectedCount === 0) {
          console.warn("没有成功连接任何媒体元素，尝试系统音频");
          fallbackToSystemAudio(resolve, reject);
          return;
        }
        
        // 开始检测
        startAnalysing();
        isDetecting = true;
        window.speakerDetectionActive = true;
        resolve(true);
      });
      
    } catch (e) {
      console.error("启动扬声器检测失败:", e);
      if (onError && typeof onError === 'function') {
        onError("启动扬声器检测失败: " + e.message);
      }
      cleanup();
      reject(e);
    }
  });
}

/**
 * 向已启动的检测中添加新的媒体元素
 * @param {HTMLMediaElement|HTMLMediaElement[]} mediaElements 要追加的媒体元素或数组
 * @returns {Promise<{success: boolean, connectedCount: number, message: string}>} 添加结果
 */
export function appendDetection(mediaElements) {
  return new Promise((resolve, reject) => {
    // 检查是否已启动检测
    if (!isDetecting || !audioContext || !audioAnalyser) {
      reject({
        success: false, 
        connectedCount: 0,
        message: "未启动检测，请先调用startDetection"
      });
      return;
    }
    
    // 转换为数组便于统一处理
    const elementsArray = Array.isArray(mediaElements) ? mediaElements : (mediaElements ? [mediaElements] : []);
    
    if (elementsArray.length === 0) {
      resolve({
        success: true,
        connectedCount: 0,
        message: "没有提供媒体元素"
      });
      return;
    }
    
    try {
      // 连接所有媒体元素
      const connectionPromises = elementsArray.map((mediaElement, index) => {
        return new Promise((resolveConnection) => {
          try {
            // 检查元素是否已有连接标记
            if (mediaElement._connectedToDetector) {
              console.log("媒体元素已连接到检测器，跳过");
              resolveConnection(false);
              return;
            }
            
            // 检查媒体元素是否有WebRTC流
            const isWebRTCStream = mediaElement.srcObject && 
                               (mediaElement.srcObject instanceof MediaStream);
            
            if (isWebRTCStream) {
              console.log("检测到WebRTC媒体流");
              
              // 尝试使用captureStream API (更现代的方法)
              if (typeof mediaElement.captureStream === 'function') {
                console.log("使用captureStream捕获WebRTC音频流");
                const stream = mediaElement.captureStream();
                const source = audioContext.createMediaStreamSource(stream);
                source.connect(audioAnalyser);
                
                // 标记连接状态
                mediaElement._connectedToDetector = {
                  source: source,
                  type: 'stream'
                };
                
                resolveConnection(true);
              }
              // 回退到直接连接媒体元素
              else {
                console.log("使用标准方式连接WebRTC音频流");
                
                try {
                  const source = audioContext.createMediaElementSource(mediaElement);
                  source.connect(audioAnalyser);
                  
                  // 标记连接状态
                  mediaElement._connectedToDetector = {
                    source: source,
                    type: 'element'
                  };
                  
                  resolveConnection(true);
                } catch (sourceError) {
                  console.error("连接WebRTC流失败:", sourceError);
                  resolveConnection(false);
                }
              }
            } else {
              // 标准处理：非WebRTC流
              console.log("使用标准方式连接媒体元素");
              
              try {
                const source = audioContext.createMediaElementSource(mediaElement);
                source.connect(audioAnalyser);
                
                // 标记连接状态
                mediaElement._connectedToDetector = {
                  source: source,
                  type: 'element'
                };
                
                resolveConnection(true);
              } catch (sourceError) {
                console.error("连接媒体元素失败:", sourceError);
                resolveConnection(false);
              }
            }
          } catch (error) {
            console.warn(`连接媒体元素 ${index} 失败:`, error);
            resolveConnection(false);
          }
        });
      });
      
      // 等待所有连接尝试完成
      Promise.all(connectionPromises).then(results => {
        const connectedCount = results.filter(r => r).length;
        
        resolve({
          success: connectedCount > 0,
          connectedCount,
          message: connectedCount > 0 
            ? `成功添加 ${connectedCount} 个媒体元素到检测器` 
            : "没有成功连接任何媒体元素"
        });
      });
      
    } catch (e) {
      console.error("追加媒体检测失败:", e);
      if (onError && typeof onError === 'function') {
        onError("追加媒体检测失败: " + e.message);
      }
      reject({
        success: false,
        connectedCount: 0,
        message: "追加媒体检测失败: " + e.message
      });
    }
  });
}

/**
 * 回退到系统音频检测
 * @private
 */
function fallbackToSystemAudio(resolve, reject) {
  navigator.mediaDevices.getUserMedia({ 
    audio: { 
      mandatory: { 
        echoCancellation: false,
        googEchoCancellation: false
      } 
    }
  })
  .then(stream => {
    audioSource = audioContext.createMediaStreamSource(stream);
    audioSource.connect(audioAnalyser);
    
    // 开始检测
    startAnalysing();
    isDetecting = true;
    window.speakerDetectionActive = true;
    resolve(true);
  })
  .catch(err => {
    console.error("获取音频流失败:", err);
    if (onError && typeof onError === 'function') {
      onError("获取音频流失败: " + err.message);
    }
    cleanup();
    reject(err);
  });
}

/**
 * 开始分析音频数据
 * @private
 */
function startAnalysing() {
  if (analyseInterval) {
    clearInterval(analyseInterval);
  }
  
  analyseInterval = setInterval(() => {
    if (!audioAnalyser || !dataArray) return;
    
    // 获取频率数据
    audioAnalyser.getByteFrequencyData(dataArray);
    
    // 计算平均音量
    let sum = 0;
    for (let i = 0; i < dataArray.length; i++) {
      sum += dataArray[i];
    }
    const avgVolume = sum / dataArray.length;
    
    // 音量归一化到0-100
    const volume = Math.min(100, Math.round(avgVolume / 256 * 100));
    
    // 回调音量变化
    if (onVolumeChange && typeof onVolumeChange === 'function') {
      onVolumeChange(volume);
    }
    
    // 检查是否有声音
    const now = Date.now();
    if (volume > volumeThreshold) {
      lastSoundTime = now;
      
      // 如果之前没有检测到声音，触发开始发声事件
      if (!isSpeaking) {
        isSpeaking = true;
        if (onSpeakingStart && typeof onSpeakingStart === 'function') {
          onSpeakingStart(volume);
        }
      }

      // 每次检测到声音超过阈值的生命周期回调
      if (onSpeaking && typeof onSpeaking === 'function') {
        onSpeaking(volume);
      }
    } else if (isSpeaking && now - lastSoundTime > speakingHoldTime) {
      // 超过保持时间没有检测到声音，触发结束发声事件
      isSpeaking = false;
      if (onSpeakingEnd && typeof onSpeakingEnd === 'function') {
        onSpeakingEnd();
      }
    }
  }, checkInterval);
}

/**
 * 停止扬声器检测
 */
export function stopDetection() {
  if (!isDetecting) return;
  
  cleanup();
  
  // 重置状态
  isDetecting = false;
  isSpeaking = false;
  window.speakerDetectionActive = false;
  
  console.log("扬声器检测已停止");
}

/**
 * 清理资源
 * @private
 */
function cleanup() {
  // 清除检测定时器
  if (analyseInterval) {
    clearInterval(analyseInterval);
    analyseInterval = null;
  }
  
  // 断开并释放音频源
  if (audioSource) {
    try {
      audioSource.disconnect();
    } catch (e) {
      console.warn("断开音频源失败:", e);
    }
    audioSource = null;
  }
  
  // 断开并释放分析器
  if (audioAnalyser) {
    try {
      audioAnalyser.disconnect();
    } catch (e) {
      console.warn("断开分析器失败:", e);
    }
    audioAnalyser = null;
  }
  
  // 关闭音频上下文
  if (audioContext) {
    try {
      if (audioContext.state !== 'closed') {
        audioContext.close();
      }
    } catch (e) {
      console.warn("关闭音频上下文失败:", e);
    }
    audioContext = null;
  }
  
  // 释放数据数组
  dataArray = null;
}

/**
 * 更新检测配置
 * @param {Object} config 配置参数
 * @param {number} [config.volumeThreshold] 音量阈值
 * @param {number} [config.checkInterval] 检测间隔(毫秒)
 * @param {number} [config.speakingHoldTime] 声音停止后保持状态的时间(毫秒)
 */
export function updateConfig(config = {}) {
  let needRestart = false;
  
  if (config.volumeThreshold !== undefined) {
    volumeThreshold = config.volumeThreshold;
  }
  
  if (config.speakingHoldTime !== undefined) {
    speakingHoldTime = config.speakingHoldTime;
  }
  
  if (config.checkInterval !== undefined && config.checkInterval !== checkInterval) {
    checkInterval = config.checkInterval;
    needRestart = isDetecting; // 如果检测间隔变了，需要重启检测
  }
  
  if (config.minDecibels !== undefined && config.minDecibels !== minDecibels) {
    minDecibels = config.minDecibels;
    if (audioAnalyser) audioAnalyser.minDecibels = minDecibels;
  }
  
  if (config.maxDecibels !== undefined && config.maxDecibels !== maxDecibels) {
    maxDecibels = config.maxDecibels;
    if (audioAnalyser) audioAnalyser.maxDecibels = maxDecibels;
  }
  
  if (config.fftSize !== undefined && config.fftSize !== fftSize) {
    fftSize = config.fftSize;
    if (audioAnalyser) {
      audioAnalyser.fftSize = fftSize;
      dataArray = new Uint8Array(audioAnalyser.frequencyBinCount);
    }
  }
  
  // 如果需要重启检测
  if (needRestart) {
    if (analyseInterval) {
      clearInterval(analyseInterval);
      startAnalysing();
    }
  }
}

/**
 * 获取当前音频上下文
 * @returns {AudioContext|null} 当前音频上下文或null
 */
export function getAudioContext() {
  return audioContext;
}

/**
 * 获取当前分析器
 * @returns {AnalyserNode|null} 当前分析器或null
 */
export function getAnalyser() {
  return audioAnalyser;
}

/**
 * 获取当前检测配置
 * @returns {Object} 当前配置
 */
export function getConfig() {
  return {
    volumeThreshold,
    checkInterval,
    speakingHoldTime,
    minDecibels,
    maxDecibels,
    fftSize
  };
}

/**
 * 检测是否支持音频分析
 * @returns {boolean} 是否支持
 */
export function isSupported() {
  return !!(window.AudioContext || window.webkitAudioContext);
}

/**
 * 设置静音检测回调
 * @param {Object} callbacks 回调函数集合
 * @param {Function} [callbacks.onSpeakingStart] 开始发声回调
 * @param {Function} [callbacks.onSpeakingEnd] 结束发声回调
 * @param {Function} [callbacks.onVolumeChange] 音量变化回调
 * @param {Function} [callbacks.onError] 错误回调
 */
export function setCallbacks(callbacks = {}) {
  if (callbacks.onSpeakingStart !== undefined) onSpeakingStart = callbacks.onSpeakingStart;
  if (callbacks.onSpeakingEnd !== undefined) onSpeakingEnd = callbacks.onSpeakingEnd;
  if (callbacks.onVolumeChange !== undefined) onVolumeChange = callbacks.onVolumeChange;
  if (callbacks.onError !== undefined) onError = callbacks.onError;
} 