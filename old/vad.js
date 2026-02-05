// VAD (Voice Activity Detection) 工具类
// 基于WebRTC VAD实现语音活动检测

// 状态变量
let audioContext = null;
let audioWorklet = null;
let mediaStream = null;
let audioSource = null;
let vadProcessor = null;
let isInitialized = false;
let isRunning = false;

// 配置参数
let vadMode = 3; // VAD 模式 (0-3)，越高越严格
let frameSize = 480; // 30ms at 16kHz
let sampleRate = 16000; // 采样率
let smoothingTimeConstant = 0.95; // 平滑常数
let energyThreshold = 0.01; // 能量阈值
let silenceTimeout = 1500; // 静音超时时间(毫秒)

// 回调函数
let onSpeechStart = null;
let onSpeechEnd = null;
let onVADProcessed = null;
let onError = null;

// 内部状态
let isSpeaking = false;
let lastVoiceTime = 0;
let consecutiveSilence = 0;
let consecutiveSpeech = 0;

/**
 * 初始化VAD模块
 * @param {Object} options 配置选项
 * @param {number} [options.vadMode=3] VAD模式 (0-3)，越高越严格
 * @param {number} [options.frameSize=480] 帧大小
 * @param {number} [options.sampleRate=16000] 采样率
 * @param {number} [options.smoothingTimeConstant=0.95] 平滑常数
 * @param {number} [options.energyThreshold=0.01] 能量阈值
 * @param {number} [options.silenceTimeout=1500] 静音超时时间(毫秒)
 * @param {Function} [options.onSpeechStart] 语音开始回调
 * @param {Function} [options.onSpeechEnd] 语音结束回调
 * @param {Function} [options.onVADProcessed] VAD处理回调
 * @param {Function} [options.onError] 错误回调
 * @returns {Promise<boolean>} 初始化是否成功
 */
export async function initVAD(options = {}) {
    try {
        // 设置配置参数
        if (options.vadMode !== undefined) vadMode = options.vadMode;
        if (options.frameSize !== undefined) frameSize = options.frameSize;
        if (options.sampleRate !== undefined) sampleRate = options.sampleRate;
        if (options.smoothingTimeConstant !== undefined) smoothingTimeConstant = options.smoothingTimeConstant;
        if (options.energyThreshold !== undefined) energyThreshold = options.energyThreshold;
        if (options.silenceTimeout !== undefined) silenceTimeout = options.silenceTimeout;
        
        // 设置回调函数
        onSpeechStart = options.onSpeechStart;
        onSpeechEnd = options.onSpeechEnd;
        onVADProcessed = options.onVADProcessed;
        onError = options.onError;
        
        // 初始化音频上下文
        audioContext = new (window.AudioContext || window.webkitAudioContext)({
            sampleRate: sampleRate
        });
        
        // 加载VAD处理器
        await loadVADProcessor();
        
        isInitialized = true;
        return true;
    } catch (e) {
        console.error("初始化VAD失败:", e);
        if (onError && typeof onError === 'function') {
            onError(e);
        }
        return false;
    }
}

/**
 * 加载VAD处理器
 * @private
 */
async function loadVADProcessor() {
    // 加载WebRTC VAD WASM模块
    await loadWebRTCVAD();
    
    // 注册音频工作线程处理器
    await audioContext.audioWorklet.addModule(URL.createObjectURL(new Blob([`
        class VADProcessor extends AudioWorkletProcessor {
            constructor() {
                super();
                this.vadInstance = null;
                this.frameSize = 480; // 30ms at 16kHz
                this.vadMode = 3;
                this.sampleRate = 16000;
                this.buffer = new Float32Array(this.frameSize);
                this.bufferIndex = 0;
                
                this.port.onmessage = (event) => {
                    if (event.data.type === 'init') {
                        this.frameSize = event.data.frameSize;
                        this.vadMode = event.data.vadMode;
                        this.sampleRate = event.data.sampleRate;
                        this.buffer = new Float32Array(this.frameSize);
                        
                        // 创建VAD实例
                        this.vadInstance = new Module.VAD(this.vadMode);
                    }
                };
                
                // 通知主线程处理器已创建
                this.port.postMessage({ type: 'processorInitialized' });
            }
            
            process(inputs, outputs, parameters) {
                const input = inputs[0];
                if (!input || !input[0] || !this.vadInstance) return true;
                
                const samples = input[0];
                
                // 填充缓冲区
                for (let i = 0; i < samples.length; i++) {
                    this.buffer[this.bufferIndex++] = samples[i];
                    
                    // 当缓冲区满时，进行VAD处理
                    if (this.bufferIndex === this.frameSize) {
                        // 转换为16位整数
                        const int16Buffer = new Int16Array(this.frameSize);
                        for (let j = 0; j < this.frameSize; j++) {
                            int16Buffer[j] = Math.max(-1, Math.min(1, this.buffer[j])) * 0x7FFF;
                        }
                        
                        // 计算音频能量
                        let energy = 0;
                        for (let j = 0; j < int16Buffer.length; j++) {
                            energy += int16Buffer[j] * int16Buffer[j];
                        }
                        energy /= int16Buffer.length;
                        energy = Math.sqrt(energy) / 0x7FFF;
                        
                        // 进行VAD检测
                        const vadResult = this.vadInstance.process(int16Buffer, this.sampleRate);
                        
                        // 发送结果到主线程
                        this.port.postMessage({
                            type: 'vadResult',
                            isSpeech: vadResult > 0,
                            energy: energy
                        });
                        
                        // 重置缓冲区
                        this.bufferIndex = 0;
                    }
                }
                
                return true;
            }
        }
        
        registerProcessor('vad-processor', VADProcessor);
    `], { type: 'application/javascript' })));
    
    audioWorklet = audioContext.audioWorklet;
}

/**
 * 加载WebRTC VAD WASM模块
 * @private
 */
async function loadWebRTCVAD() {
    // 这里应该加载WebRTC VAD的WASM模块
    // 由于WASM模块较大，建议使用动态导入
    // 例如：await import('./webrtc_vad_wasm.js')
    
    // 在实际项目中，您需要添加WebRTC VAD的WASM模块
    // 这里仅作为示例，实际实现需要根据具体的VAD库来调整
    
    // 模拟加载成功
    return Promise.resolve();
}

/**
 * 启动VAD检测
 * @returns {Promise<boolean>} 是否成功启动
 */
export async function startVAD() {
    if (!isInitialized) {
        console.error("VAD未初始化");
        return false;
    }
    
    if (isRunning) {
        return true;
    }
    
    try {
        // 获取麦克风权限
        mediaStream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            }
        });
        
        // 创建音频源
        audioSource = audioContext.createMediaStreamSource(mediaStream);
        
        // 创建VAD处理器节点
        vadProcessor = new AudioWorkletNode(audioContext, 'vad-processor');
        
        // 初始化处理器
        vadProcessor.port.postMessage({
            type: 'init',
            frameSize: frameSize,
            vadMode: vadMode,
            sampleRate: sampleRate
        });
        
        // 处理VAD结果
        vadProcessor.port.onmessage = (event) => {
            if (event.data.type === 'vadResult') {
                processVADResult(event.data.isSpeech, event.data.energy);
            }
        };
        
        // 连接节点
        audioSource.connect(vadProcessor);
        vadProcessor.connect(audioContext.destination);
        
        isRunning = true;
        return true;
    } catch (e) {
        console.error("启动VAD失败:", e);
        if (onError && typeof onError === 'function') {
            onError(e);
        }
        return false;
    }
}

/**
 * 处理VAD结果
 * @param {boolean} isSpeech 是否检测到语音
 * @param {number} energy 音频能量
 * @private
 */
function processVADResult(isSpeech, energy) {
    const now = Date.now();
    
    // 根据VAD结果和能量级别判断是否有语音
    const hasSpeech = isSpeech && energy > energyThreshold;
    
    if (hasSpeech) {
        consecutiveSilence = 0;
        consecutiveSpeech++;
        lastVoiceTime = now;
        
        // 检测到语音开始
        if (!isSpeaking && consecutiveSpeech >= 3) {
            isSpeaking = true;
            if (onSpeechStart && typeof onSpeechStart === 'function') {
                onSpeechStart(energy);
            }
        }
    } else {
        consecutiveSpeech = 0;
        consecutiveSilence++;
        
        // 检测到语音结束
        if (isSpeaking && now - lastVoiceTime > silenceTimeout) {
            isSpeaking = false;
            if (onSpeechEnd && typeof onSpeechEnd === 'function') {
                onSpeechEnd();
            }
        }
    }
    
    // 回调VAD处理结果
    if (onVADProcessed && typeof onVADProcessed === 'function') {
        onVADProcessed({
            isSpeech: hasSpeech,
            isSpeaking: isSpeaking,
            energy: energy,
            consecutiveSilence: consecutiveSilence,
            consecutiveSpeech: consecutiveSpeech
        });
    }
}

/**
 * 停止VAD检测
 */
export function stopVAD() {
    if (!isRunning) {
        return;
    }
    
    try {
        // 断开连接
        if (audioSource) {
            audioSource.disconnect();
            audioSource = null;
        }
        
        if (vadProcessor) {
            vadProcessor.disconnect();
            vadProcessor = null;
        }
        
        // 停止媒体流
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }
        
        isRunning = false;
        isSpeaking = false;
        consecutiveSilence = 0;
        consecutiveSpeech = 0;
    } catch (e) {
        console.error("停止VAD失败:", e);
    }
}

/**
 * 更新VAD配置
 * @param {Object} config 配置参数
 */
export function updateVADConfig(config = {}) {
    if (config.vadMode !== undefined) vadMode = config.vadMode;
    if (config.frameSize !== undefined) frameSize = config.frameSize;
    if (config.sampleRate !== undefined) sampleRate = config.sampleRate;
    if (config.smoothingTimeConstant !== undefined) smoothingTimeConstant = config.smoothingTimeConstant;
    if (config.energyThreshold !== undefined) energyThreshold = config.energyThreshold;
    if (config.silenceTimeout !== undefined) silenceTimeout = config.silenceTimeout;
    
    // 如果处理器已创建，更新配置
    if (vadProcessor) {
        vadProcessor.port.postMessage({
            type: 'updateConfig',
            vadMode: vadMode,
            frameSize: frameSize,
            sampleRate: sampleRate
        });
    }
}

/**
 * 检查VAD是否正在运行
 * @returns {boolean} 是否正在运行
 */
export function isVADRunning() {
    return isRunning;
}

/**
 * 检查是否检测到语音
 * @returns {boolean} 是否检测到语音
 */
export function isSpeechDetected() {
    return isSpeaking;
}

/**
 * 销毁VAD资源
 */
export function destroyVAD() {
    stopVAD();
    
    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }
    
    isInitialized = false;
} 