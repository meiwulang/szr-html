/**
 * face_init.js - 人脸检测功能初始化脚本
 * 用于将人脸检测功能整合到主应用中
 */

import { 
    initFaceDetection, 
    showFaceDetectionBox, 
    hideFaceDetectionBox,
    startFaceDetection, 
    stopFaceDetection,
    registerCurrentFace,
    setDetectionInterval,
    setVerificationThreshold,
    clearAllFaceProfiles,
    faceDetectionConfig,
    getFaceVerificationStatus
} from './core/face_detection.js';
import { setStorage, getStorage } from '../utils/storage.js';

// 存储命名空间
const STORAGE_NAMESPACE = {
    FACE_USER_CONFIG: 'digitalHuman:face:userConfig'
};

// 人脸检测的全局状态
window.useFaceDetection = true;

// DOM元素引用
let registerDialog = null;
let userNameInput = null;
let registerConfirmBtn = null;
let registerCancelBtn = null;
let videoElement = null;

/**
 * 初始化人脸检测功能
 */
export async function initFaceModule() {
    console.log('初始化人脸检测模块...');
    
    try {
        // 加载配置
        loadUserConfig();
        
        // 初始化人脸检测
        const MODEL_URL = './vendors/face-api/models/';
        await initFaceDetection(MODEL_URL);
        
        // 获取视频元素引用
        videoElement = document.getElementById('face-video');
        
        // 绑定事件处理程序
        bindEventHandlers();
        
        // 初始化设置面板
        initSettingsPanel();
        
        console.log('人脸检测模块初始化完成');
    } catch (error) {
        console.error('人脸检测模块初始化失败:', error);
    }
}

/**
 * 从storage加载用户配置
 */
function loadUserConfig() {
    try {
        // 获取人脸检测启用状态
        const userConfig = getStorage(STORAGE_NAMESPACE.FACE_USER_CONFIG);
        if (userConfig && typeof userConfig.useFaceDetection !== 'undefined') {
            window.useFaceDetection = userConfig.useFaceDetection;
        }
        
        // 更新复选框状态
        const faceDetectionToggle = document.getElementById('face-detection-toggle');
        if (faceDetectionToggle) {
            faceDetectionToggle.checked = window.useFaceDetection;
        }
    } catch (e) {
        console.error('加载人脸检测配置失败:', e);
    }
}

/**
 * 绑定事件处理程序
 */
function bindEventHandlers() {
    // 绑定人脸检测切换开关
    const faceDetectionToggle = document.getElementById('face-detection-toggle');
    if (faceDetectionToggle) {
        faceDetectionToggle.addEventListener('change', function() {
            window.useFaceDetection = this.checked;
            try {
                setStorage(STORAGE_NAMESPACE.FACE_USER_CONFIG, { useFaceDetection: window.useFaceDetection });
                if (!this.checked) {
                    hideFaceDetectionBox(); // 如果关闭功能，则隐藏人脸检测框
                }
                showToast(`人脸检测已${window.useFaceDetection ? '开启' : '关闭'}`, 
                    window.useFaceDetection ? 'success' : 'info');
            } catch (e) {
                console.error('保存人脸检测设置失败:', e);
            }
        });
    }
    
    // 绑定关闭按钮
    const closeBtn = document.getElementById('face-close-btn');
    if (closeBtn) {
        closeBtn.addEventListener('click', function() {
            hideFaceDetectionBox();
        });
    }
    
    // 绑定注册按钮
    const registerBtn = document.getElementById('face-register-btn');
    if (registerBtn) {
        registerBtn.addEventListener('click', function() {
            showRegisterDialog();
        });
    }
    
    // 获取注册对话框元素
    registerDialog = document.getElementById('face-register-dialog');
    userNameInput = document.getElementById('face-user-name');
    registerConfirmBtn = document.getElementById('face-register-confirm');
    registerCancelBtn = document.getElementById('face-register-cancel');
    
    // 绑定注册对话框按钮
    if (registerConfirmBtn) {
        registerConfirmBtn.addEventListener('click', async function() {
            const username = userNameInput.value.trim();
            if (username) {
                const success = await registerCurrentFace(username, videoElement);
                if (success) {
                    showToast(`已成功注册用户: ${username}`, 'success');
                } else {
                    showToast('注册失败，无法识别人脸', 'error');
                }
            } else {
                showToast('请输入用户名', 'warning');
                return;
            }
            hideRegisterDialog();
        });
    }
    
    if (registerCancelBtn) {
        registerCancelBtn.addEventListener('click', function() {
            hideRegisterDialog();
        });
    }
}

/**
 * 初始化设置面板
 */
function initSettingsPanel() {
    // 身份验证开关
    const verificationToggle = document.getElementById('face-verification-toggle');
    if (verificationToggle) {
        verificationToggle.checked = faceDetectionConfig.requireVerification;
        verificationToggle.addEventListener('change', function() {
            faceDetectionConfig.requireVerification = this.checked;
            
            // 显示或隐藏注册按钮
            const registerBtn = document.getElementById('face-register-btn');
            if (registerBtn) {
                registerBtn.style.display = this.checked ? 'block' : 'none';
            }
        });
    }
    
    // 自动保存开关
    const autoSaveToggle = document.getElementById('face-auto-save-toggle');
    if (autoSaveToggle) {
        autoSaveToggle.checked = faceDetectionConfig.autoSaveProfile;
        autoSaveToggle.addEventListener('change', function() {
            faceDetectionConfig.autoSaveProfile = this.checked;
        });
    }
    
    // 检测间隔滑块
    const intervalSlider = document.getElementById('face-detection-interval');
    const intervalValue = document.getElementById('face-detection-interval-value');
    if (intervalSlider && intervalValue) {
        intervalSlider.value = faceDetectionConfig.detectionInterval;
        intervalValue.textContent = `${faceDetectionConfig.detectionInterval} ms`;
        
        intervalSlider.addEventListener('input', function() {
            const value = parseInt(this.value);
            intervalValue.textContent = `${value} ms`;
            setDetectionInterval(value);
        });
    }
    
    // 验证阈值滑块
    const thresholdSlider = document.getElementById('face-verification-threshold');
    const thresholdValue = document.getElementById('face-verification-threshold-value');
    if (thresholdSlider && thresholdValue) {
        thresholdSlider.value = faceDetectionConfig.verificationThreshold;
        thresholdValue.textContent = faceDetectionConfig.verificationThreshold.toFixed(2);
        
        thresholdSlider.addEventListener('input', function() {
            const value = parseFloat(this.value);
            thresholdValue.textContent = value.toFixed(2);
            setVerificationThreshold(value);
        });
    }
    
    // 清除数据按钮
    const clearBtn = document.getElementById('face-clear-profiles-btn');
    if (clearBtn) {
        clearBtn.addEventListener('click', function() {
            if (confirm('确定要清除所有已保存的人脸数据吗？此操作不可撤销。')) {
                clearAllFaceProfiles();
                showToast('已清除所有人脸数据', 'success');
            }
        });
    }
}

/**
 * 显示注册对话框
 */
function showRegisterDialog() {
    if (registerDialog) {
        registerDialog.style.display = 'flex';
        if (userNameInput) {
            userNameInput.value = '';
            userNameInput.focus();
        }
    }
}

/**
 * 隐藏注册对话框
 */
function hideRegisterDialog() {
    if (registerDialog) {
        registerDialog.style.display = 'none';
    }
}

/**
 * 验证人脸并执行回调
 * @param {Function} onSuccess 成功回调
 * @param {Function} onFailure 失败回调
 */
export async function verifyFaceAndExecute(onSuccess, onFailure) {
    // 如果未开启人脸检测，直接成功
    if (!window.useFaceDetection) {
        if (onSuccess) onSuccess();
        return;
    }

    try {
        // 开始人脸检测
        const success = await startFaceDetection(faceDetectionConfig.requireVerification);
        if (!success) {
            if (onFailure) onFailure('无法启动人脸检测');
            return;
        }
        
        // 等待人脸检测
        await waitForFaceDetection();
        
        // 获取验证状态
        const status = getFaceVerificationStatus();
        
        // 检查是否需要身份验证
        if (faceDetectionConfig.requireVerification) {
            if (status.isVerified) {
                if (onSuccess) onSuccess(status);
                return;
            } else {
                if (onFailure) onFailure('身份验证失败');
                return;
            }
        } else {
            // 不需要身份验证，只要检测到人脸即可
            if (status.hasDetectedFace) {
                if (onSuccess) onSuccess(status);
                return;
            } else {
                if (onFailure) onFailure('未检测到人脸');
                return;
            }
        }
    } catch (error) {
        console.error('人脸验证出错:', error);
        if (onFailure) onFailure('人脸验证过程出错');
    } finally {
        // 延迟停止检测，给用户时间看到结果
        setTimeout(() => {
            stopFaceDetection();
        }, 1500);
    }
}

/**
 * 等待人脸检测完成
 * @param {number} timeout 超时时间(毫秒)
 * @returns {Promise} 检测结果
 */
function waitForFaceDetection(timeout = 5000) {
    return new Promise((resolve) => {
        const startTime = Date.now();
        
        // 检查是否检测到人脸
        const checkInterval = setInterval(() => {
            const status = getFaceVerificationStatus();
            const elapsed = Date.now() - startTime;
            
            // 如果检测到人脸或者超时，则结束
            if (status.hasDetectedFace || elapsed > timeout) {
                clearInterval(checkInterval);
                resolve(status);
            }
        }, 300);
    });
}

// 当页面加载完成时初始化人脸检测模块
document.addEventListener('DOMContentLoaded', function() {
    // 如果DOM中包含人脸检测相关元素，则初始化模块
    if (document.getElementById('face-detection-container')) {
        initFaceModule();
    }
}); 