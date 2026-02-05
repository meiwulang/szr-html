/**
 * recorder-initialize.js - 录音库初始化和改进脚本
 * 在此文件中我们应用配置并提供增强的功能
 */

document.addEventListener('DOMContentLoaded', () => {
  console.log("初始化录音库增强功能...");
  
  // 修复ScriptProcessor已废弃问题的提示
  if (window.Recorder && !window.recorderInitialized) {
    // 修复可能存在的问题，将worklet模式设为首选
    if (!Recorder.ConnectEnableWorklet) {
      console.log("启用AudioWorklet模式替代ScriptProcessor");
      Recorder.ConnectEnableWorklet = true;
    }

    // 禁用WebM，避免WebM Track非预期警告
    if (Recorder.ConnectEnableWebM) {
      console.log("禁用WebM以避免Track非预期问题");
      Recorder.ConnectEnableWebM = false;
    }

    // 增加buffer大小以提高性能
    if (Recorder.BufferSize < 8192) {
      console.log("增加BufferSize到8192以提高性能");
      Recorder.BufferSize = 8192;
    }

    // 标记初始化完成
    window.recorderInitialized = true;
  }
}); 