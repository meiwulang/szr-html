/**
 * 音频处理工具类 - 用于实现回声消除和语音打断功能
 */

// 音频上下文
let audioContext = null;
// 麦克风源节点
let microphoneSource = null;
// 扬声器源节点
let speakerSource = null;
// 处理器节点
let processorNode = null;
// 输出节点
let outputNode = null;
// 音频分析器
let analyser = null;
// 是否已初始化
let isInitialized = false;
// 回声消除状态
let echoSuppressionActive = false;
// 回调函数
let onAudioProcessCallback = null;

/**
 * 初始化音频处理系统
 * @param {Object} options 配置选项
 * @returns {Promise} 初始化结果
 */
export async function initAudioProcessor(options = {}) {
    if (isInitialized) {
        console.log("音频处理器已初始化");
        return true;
    }
    
    try {
        // 创建音频上下文
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // 初始化分析器
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.8;
        
        // 创建输出节点
        outputNode = audioContext.createGain();
        outputNode.gain.value = 1.0;
        
        // 连接分析器到输出
        outputNode.connect(analyser);
        
        // 设置回调
        onAudioProcessCallback = options.onAudioProcess || null;
        
        isInitialized = true;
        console.log("音频处理器初始化成功");
        return true;
    } catch (error) {
        console.error("初始化音频处理器失败:", error);
        return false;
    }
}

/**
 * 连接麦克风输入
 * @param {MediaStream} micStream 麦克风媒体流
 * @returns {boolean} 是否成功
 */
export function connectMicrophone(micStream) {
    if (!isInitialized || !audioContext) {
        console.error("音频处理器未初始化");
        return false;
    }
    
    try {
        // 创建麦克风源
        microphoneSource = audioContext.createMediaStreamSource(micStream);
        
        // 连接到输出
        microphoneSource.connect(outputNode);
        
        console.log("麦克风连接成功");
        return true;
    } catch (error) {
        console.error("连接麦克风失败:", error);
        return false;
    }
}

/**
 * 连接扬声器输出作为参考信号
 * @param {HTMLMediaElement} speakerElement 扬声器元素（audio或video）
 * @returns {boolean} 是否成功
 */
export function connectSpeaker(speakerElement) {
    if (!isInitialized || !audioContext) {
        console.error("音频处理器未初始化");
        return false;
    }
    
    try {
        // 创建扬声器源
        speakerSource = audioContext.createMediaElementSource(speakerElement);
        
        // 将扬声器连接到目标设备（扬声器）
        speakerSource.connect(audioContext.destination);
        
        // 启用回声消除
        enableEchoSuppression();
        
        console.log("扬声器连接成功");
        return true;
    } catch (error) {
        console.error("连接扬声器失败:", error);
        return false;
    }
}

/**
 * 启用回声消除
 * @returns {boolean} 是否成功
 */
export function enableEchoSuppression() {
    if (!isInitialized || !audioContext || !microphoneSource || !speakerSource) {
        console.error("无法启用回声消除，组件未完全初始化");
        return false;
    }
    
    if (echoSuppressionActive) {
        console.log("回声消除已经启用");
        return true;
    }
    
    try {
        // 创建处理器节点
        processorNode = audioContext.createScriptProcessor(4096, 2, 2);
        
        // 设置处理函数
        processorNode.onaudioprocess = (audioProcessingEvent) => {
            // 获取麦克风输入数据
            const inputBuffer = audioProcessingEvent.inputBuffer;
            const outputBuffer = audioProcessingEvent.outputBuffer;
            
            // 处理音频数据
            processAudioData(inputBuffer, outputBuffer);
        };
        
        // 重新连接节点
        microphoneSource.disconnect(outputNode);
        microphoneSource.connect(processorNode);
        processorNode.connect(outputNode);
        
        echoSuppressionActive = true;
        console.log("回声消除已启用");
        return true;
    } catch (error) {
        console.error("启用回声消除失败:", error);
        return false;
    }
}

/**
 * 禁用回声消除
 * @returns {boolean} 是否成功
 */
export function disableEchoSuppression() {
    if (!isInitialized || !echoSuppressionActive) {
        return false;
    }
    
    try {
        // 断开处理器节点
        if (processorNode) {
            processorNode.disconnect();
            microphoneSource.disconnect(processorNode);
            microphoneSource.connect(outputNode);
        }
        
        echoSuppressionActive = false;
        console.log("回声消除已禁用");
        return true;
    } catch (error) {
        console.error("禁用回声消除失败:", error);
        return false;
    }
}

/**
 * 处理音频数据（回声消除）
 * @param {AudioBuffer} inputBuffer 输入缓冲区
 * @param {AudioBuffer} outputBuffer 输出缓冲区
 */
function processAudioData(inputBuffer, outputBuffer) {
    // 获取输入数据
    const inputDataL = inputBuffer.getChannelData(0);
    const inputDataR = inputBuffer.length > 1 ? inputBuffer.getChannelData(1) : inputDataL;
    
    // 获取输出数据
    const outputDataL = outputBuffer.getChannelData(0);
    const outputDataR = outputBuffer.getChannelData(1);
    
    // 简单回声消除 - 实际应用中应使用更复杂的算法
    for (let i = 0; i < inputBuffer.length; i++) {
        // 这里可以实现更复杂的回声消除算法
        // 现在只是简单传递原始信号
        outputDataL[i] = inputDataL[i];
        outputDataR[i] = inputDataR[i];
    }
    
    // 调用回调函数
    if (onAudioProcessCallback && typeof onAudioProcessCallback === 'function') {
        onAudioProcessCallback(inputBuffer, outputBuffer);
    }
}

/**
 * 获取音频分析数据
 * @returns {Uint8Array} 频域数据
 */
export function getAudioAnalysisData() {
    if (!isInitialized || !analyser) {
        return new Uint8Array(0);
    }
    
    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(dataArray);
    return dataArray;
}

/**
 * 获取当前音量级别
 * @returns {number} 音量级别 (0-1)
 */
export function getCurrentVolume() {
    const data = getAudioAnalysisData();
    if (data.length === 0) return 0;
    
    // 计算平均音量
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
        sum += data[i];
    }
    
    return sum / (data.length * 255); // 归一化到0-1范围
}

/**
 * 释放资源
 */
export function releaseAudioProcessor() {
    if (!isInitialized) return;
    
    try {
        // 断开所有连接
        if (microphoneSource) microphoneSource.disconnect();
        if (speakerSource) speakerSource.disconnect();
        if (processorNode) processorNode.disconnect();
        if (outputNode) outputNode.disconnect();
        if (analyser) analyser.disconnect();
        
        // 关闭音频上下文
        if (audioContext && audioContext.state !== 'closed') {
            audioContext.close();
        }
        
        // 重置变量
        audioContext = null;
        microphoneSource = null;
        speakerSource = null;
        processorNode = null;
        outputNode = null;
        analyser = null;
        isInitialized = false;
        echoSuppressionActive = false;
        
        console.log("音频处理器资源已释放");
    } catch (error) {
        console.error("释放音频处理器资源失败:", error);
    }
} 