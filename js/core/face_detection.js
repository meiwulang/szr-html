/**
 * face_detection.js - 重构版人脸检测模块
 */

import { 
    faceApiLoaded, 
    loadFaceApiModels,
    detectFace, 
    drawFaceDetections,
    addFaceProfile,
    loadFaceProfiles,
    recognizeFace,
    clearUserFaceProfile,
    clearAllFaceProfiles
} from '../../utils/face.js';
import { setStorage, getStorage } from '../../utils/storage.js';

// 存储命名空间
const STORAGE_NAMESPACE = {
    FACE_CONFIG: 'digitalHuman:face:config',
    FACE_PROFILES: 'digitalHuman:face:profiles'
};

// 人脸检测配置参数
export let faceDetectionConfig = {
    requireVerification: false,     // 是否需要身份验证
    detectionInterval: 150,         // 检测间隔(ms)
    verificationThreshold: 0.6,     // 身份验证阈值(0-1之间，越小越严格)
    autoSaveProfile: true,          // 是否自动保存人脸特征
};

// 人脸检测运行时状态
let isInitialized = false;
let isDetecting = false;
let detectionTimer = null;
let detectedFaceCount = 0;
let verifiedUser = null;
let lastDetectionResult = null;
let cameraStream = null;

// 回调函数 - 直接作为模块级变量
export let onFaceDetected = null;
export let onFaceVerified = null;
export let onFaceRejected = null;
export let onFaceRegistered = null;
export let onCameraOpened = null;
export let onCameraError = null;
export let onDrawDetection = null;
export let onStatusUpdate = null;
export let onError = null;
export let onTimeout = null;  // 新增：超时回调

/**
 * 初始化人脸检测
 * @param {Object} options 初始化选项
 * @returns {Promise<boolean>} 初始化是否成功
 */
export async function initFaceDetection(options = {}) {
    if (isInitialized) return true;

    faceDetectionConfig = {
        requireVerification: options.requireVerification || false,     // 是否需要身份验证
        detectionInterval: options.detectionInterval || 150,         // 检测间隔(ms)
        verificationThreshold: options.verificationThreshold || 0.6,     // 身份验证阈值(0-1之间，越小越严格)
        autoSaveProfile: options.autoSaveProfile || true,          // 是否自动保存人脸特征
    };
    
    try {
        // 设置回调函数
        onFaceDetected = options.onFaceDetected;
        onFaceVerified = options.onFaceVerified;
        onFaceRejected = options.onFaceRejected;
        onFaceRegistered = options.onFaceRegistered;
        onCameraOpened = options.onCameraOpened;
        onCameraError = options.onCameraError;
        onDrawDetection = options.onDrawDetection;
        onStatusUpdate = options.onStatusUpdate;
        onError = options.onError || console.error;
        onTimeout = options.onTimeout;
        
        // 加载模型
        const baseURLServer = 'https://szr.ai-tulip.site';
        const baseURLOSS = '.';

        const baseURL = window.host === 'szr.ai-tulip.site' ? baseURLServer : baseURLOSS;

        const tinyFaceDetectorModelURL = options.tinyFaceDetectorModelURL || `${baseURL}/vendors/face-api/models/tiny_face_detector_model-weights_manifest.json`;
        const faceLandmark68NetModelURL = options.faceLandmark68NetModelURL || `${baseURL}/vendors/face-api/models/face_landmark_68_model-weights_manifest.json`;
        const faceRecognitionNetModelURL = options.faceRecognitionNetModelURL || `${baseURL}/vendors/face-api/models/face_recognition_model-weights_manifest.json`;
        const success = await loadFaceApiModels(tinyFaceDetectorModelURL, faceLandmark68NetModelURL, faceRecognitionNetModelURL);
        if (!success) {
            if (onError) onError('人脸检测模型加载失败');
            return false;
        }
        
        // 从存储加载配置
        loadFaceConfig();
        
        // 加载已保存的人脸特征
        loadFaceProfiles();
        
        // 标记初始化完成
        isInitialized = true;
        console.log('人脸检测初始化完成');
        return true;
    } catch (error) {
        if (onError) onError('人脸检测初始化失败: ' + error.message);
        return false;
    }
}

/**
 * 打开摄像头
 * @param {HTMLVideoElement} videoElement 视频元素
 * @returns {Promise<MediaStream>} 摄像头媒体流
 */
export async function openCamera(videoElement) {
    try {
        if (!cameraStream) {
            // 获取视频元素的尺寸
            const width = videoElement ? (videoElement.width || videoElement.clientWidth || 320) : 320;
            const height = videoElement ? (videoElement.height || videoElement.clientHeight || 240) : 240;
            
            console.log(`请求摄像头分辨率: ${width}x${height}`);
            
            // 请求摄像头权限
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: {
                    width: { ideal: width },
                    height: { ideal: height },
                    facingMode: 'user'
                }
            });
            
            cameraStream = stream;
            console.log('摄像头打开成功');
            
            if (onCameraOpened) {
                onCameraOpened(stream);
            }
        }
        
        return cameraStream;
    } catch (error) {
        console.error('打开摄像头失败:', error);
        
        if (onCameraError) {
            onCameraError(error);
        }
        
        return null;
    }
}

/**
 * 关闭摄像头
 */
export function closeCamera() {
    if (cameraStream) {
        // 停止所有视频轨道
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
        console.log('摄像头已关闭');
    }
}

/**
 * 停止人脸检测
 */
export function stopFaceDetection() {
    // 清除检测定时器
    if (detectionTimer) {
        clearTimeout(detectionTimer);
        detectionTimer = null;
    }
    
    // 更新状态
    isDetecting = false;
    
    // 更新状态显示
    updateStatus('检测已停止');
    
    // 清除绘制
    if (onDrawDetection) {
        onDrawDetection(null);
    }
}

/**
 * 执行单次人脸检测
 * @param {HTMLVideoElement} videoElement 视频元素
 * @returns {Promise<Object>} 检测结果
 */
export async function detectOneFace(videoElement) {
    if (!videoElement) {
        throw new Error("视频元素未提供");
    }
    
    try {
        // 检测选项
        const options = {
            withLandmarks: true,
            withDescriptors: faceDetectionConfig.requireVerification // 只在需要身份验证时获取描述符
        };
        
        // 获取视频的实际尺寸
        const videoWidth = videoElement.videoWidth || videoElement.clientWidth || 320;
        const videoHeight = videoElement.videoHeight || videoElement.clientHeight || 240;
        
        // 执行检测
        const detectionResult = await detectFace(videoElement, options);
        
        // 确保检测结果包含正确的视频尺寸
        if (detectionResult) {
            detectionResult.dimensions = {
                width: videoWidth,
                height: videoHeight
            };
        }
        
        lastDetectionResult = detectionResult;
        
        if (detectionResult && detectionResult.detections.length > 0) {
            // 更新检测到的人脸计数
            detectedFaceCount++;
            
            // 如果有绘制回调，执行
            if (onDrawDetection) {
                onDrawDetection(detectionResult);
            }
            
            // 身份验证逻辑
            if (faceDetectionConfig.requireVerification) {
                const firstFace = detectionResult.detections[0];
                if (firstFace.descriptor) {
                    let match = null;
                    
                    try {
                        // 使用try-catch包裹recognizeFace调用
                        match = recognizeFace(
                            firstFace.descriptor, 
                            faceDetectionConfig.verificationThreshold
                        );
                    } catch (error) {
                        console.error('人脸识别过程出错:', error);
                        // 继续执行而不中断检测流程
                    }
                    
                    if (match) {
                        // 身份验证成功
                        verifiedUser = match.userId;
                        updateStatus(`已验证: ${match.label}`, 'success');
                        
                        if (onFaceVerified) {
                            onFaceVerified(match);
                        }
                    } else if (faceDetectionConfig.autoSaveProfile && detectedFaceCount >= 10) {
                        // 自动注册新用户逻辑
                        try {
                            const userId = 'user_' + new Date().getTime();
                            const label = '未命名用户';
                            
                            // 添加人脸特征
                            addFaceProfile(userId, label, firstFace.descriptor);
                            
                            // 重新加载人脸特征数据，确保新添加的特征可用于后续验证
                            loadFaceProfiles();
                            
                            // 设置验证状态
                            verifiedUser = userId;
                            
                            updateStatus('已自动注册新用户', 'warning');

                            const match = {
                                userId: userId,
                                label: label
                            };
                            
                            // 触发注册回调
                            if (onFaceRegistered) {
                                onFaceRegistered(match);
                            }
                            
                            // 自动注册新用户后，调用人脸检测身份验证成功方法
                            if (onFaceVerified) {
                                match.distance = 0;
                                onFaceVerified(match);
                            }
                        } catch (error) {
                            console.error('自动注册用户失败:', error);
                            
                            // 验证失败回调
                            if (onFaceRejected) {
                                onFaceRejected();
                            }
                        }
                    } else {
                        // 未能验证身份
                        updateStatus('未能验证身份', 'error');
                        
                        if (onFaceRejected) {
                            onFaceRejected();
                        }
                    }
                }
            } else {
                // 只需要检测到人脸，不需要验证
                updateStatus('已检测到人脸', 'success');
                
                if (onFaceDetected) {
                    onFaceDetected(detectionResult);
                }
            }
            
            return detectionResult;
        } else {
            // 未检测到人脸
            // 通知UI清空canvas
            if (onDrawDetection) {
                onDrawDetection(null);
            }
            
            updateStatus('未检测到人脸', 'error');
            return null;
        }
    } catch (error) {
        console.error('人脸检测执行出错:', error);
        updateStatus('检测错误', 'error');
        if (onError) onError(error);
        return null;
    }
}

/**
 * 启动人脸检测循环
 * @param {HTMLVideoElement} videoElement 视频元素
 * @param {boolean} withVerification 是否需要身份验证
 * @param {number} timeoutMs 超时时间(毫秒)，超过此时间未检测到人脸则触发超时回调
 * @returns {Promise<boolean>} 启动是否成功
 */
export async function startDetectionLoop(videoElement, withVerification = false, timeoutMs = 10000) {
    if (!isInitialized) {
        try {
            const initialized = await initFaceDetection({});
            if (!initialized) {
                if (onError) onError('初始化失败');
                return false;
            }
        } catch (err) {
            if (onError) onError(err);
            return false;
        }
    }
    
    try {
        // 更新验证要求
        faceDetectionConfig.requireVerification = withVerification;
        
        // 若已经在检测中，先停止
        if (isDetecting) {
            stopFaceDetection();
        }
        
        // 重置检测状态
        detectedFaceCount = 0;
        verifiedUser = null;
        
        updateStatus(withVerification ? '等待身份验证...' : '等待检测人脸...', 'pending');
        
        // 开始检测循环
        isDetecting = true;
        
        // 设置超时
        let timeoutTimer = null;
        if (timeoutMs > 0) {
            timeoutTimer = setTimeout(() => {
                if (isDetecting && !verifiedUser) {
                    // 检测超时
                    updateStatus('检测超时', 'error');
                    if (onTimeout) onTimeout();
                    stopFaceDetection();
                }
            }, timeoutMs);
        }
        
        // 运行检测循环
        const runLoop = async () => {
            if (!isDetecting) return;
            
            await detectOneFace(videoElement);
            
            // 如果验证成功或已停止检测，不再继续循环
            if (!isDetecting || verifiedUser) {
                if (timeoutTimer) clearTimeout(timeoutTimer);
                return;
            }
            
            // 继续检测循环
            detectionTimer = setTimeout(runLoop, faceDetectionConfig.detectionInterval);
        };
        
        // 开始循环
        runLoop();
        
        return true;
    } catch (error) {
        console.error('启动人脸检测失败:', error);
        if (onError) onError(error);
        return false;
    }
}

/**
 * 更新状态文本
 * @param {string} statusText 状态文本
 * @param {string} type 状态类型 (success, error, warning, pending)
 */
function updateStatus(statusText, type = 'pending') {
    if (onStatusUpdate) {
        onStatusUpdate(statusText, type);
    }
}

/**
 * 获取当前验证状态
 * @returns {Object} 验证状态
 */
export function getFaceVerificationStatus() {
    return {
        isDetecting: isDetecting,
        hasDetectedFace: detectedFaceCount > 0,
        isVerified: !!verifiedUser,
        verifiedUser: verifiedUser,
    };
}

/**
 * 设置检测间隔
 * @param {number} interval 间隔时间(毫秒)
 */
export function setDetectionInterval(interval) {
    if (interval >= 100 && interval <= 2000) {
        faceDetectionConfig.detectionInterval = interval;
        saveFaceConfig();
    }
}

/**
 * 设置身份验证阈值
 * @param {number} threshold 阈值(0-1)
 */
export function setVerificationThreshold(threshold) {
    if (threshold >= 0 && threshold <= 1) {
        faceDetectionConfig.verificationThreshold = threshold;
        saveFaceConfig();
    }
}

/**
 * 从storage加载配置
 */
function loadFaceConfig() {
    try {
        const savedConfig = getStorage(STORAGE_NAMESPACE.FACE_CONFIG);
        if (savedConfig && typeof savedConfig === 'object') {
            Object.assign(faceDetectionConfig, savedConfig);
        }
    } catch (e) {
        console.error('加载人脸检测配置失败:', e);
    }
}

/**
 * 保存配置到storage
 */
function saveFaceConfig() {
    try {
        setStorage(STORAGE_NAMESPACE.FACE_CONFIG, faceDetectionConfig);
    } catch (e) {
        console.error('保存人脸检测配置失败:', e);
    }
}

/**
 * 重新加载人脸特征数据
 * 在自动注册新用户后调用，确保最新的人脸特征可用于验证
 */
export function reloadFaceProfiles() {
    try {
        loadFaceProfiles();
        console.log('已重新加载人脸特征数据');
        return true;
    } catch (e) {
        console.error('重新加载人脸特征数据失败:', e);
        return false;
    }
}

// 导出其他功能
export {
    clearUserFaceProfile,
    clearAllFaceProfiles,
    drawFaceDetections
};