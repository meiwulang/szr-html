/**
 * 录音库(recorder-core.js)全局配置文件
 */

// 启用AudioWorklet以替代废弃的ScriptProcessor
Recorder.ConnectEnableWorklet = true;

// 避免WebM Track非预期警告，当浏览器不支持WebM+PCM时禁用此特性
Recorder.ConnectEnableWebM = false;

// 设置工作方式相关配置 
Recorder.BufferSize = 8192; // 调整缓冲区大小，可以改善性能

// 调试信息记录级别，数字越大输出的日志越少
Recorder.CLog = function(msg, level) {
    if (level == 1) { // 错误
        console.error('[Recorder]', msg);
    } else if (level == 2) { // 警告
        console.warn('[Recorder]', msg);
    } else if (level >= 3) { // 一般日志
        // 不输出一般日志，减少控制台信息
        // console.log('[Recorder]', msg);
    }
};

// 禁用统计功能
Recorder.TrafficImgUrl = ""; 