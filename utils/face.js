/**
 * face.js - 人脸检测通用工具库
 * 依赖 face-api.js 库
 */

import { setStorage, getStorage } from './storage.js';

// 存储命名空间
const STORAGE_NAMESPACE = {
    FACE_PROFILES: 'digitalHuman:face:profiles'
};

// 标记人脸API是否已加载
export let faceApiLoaded = false;

// 存储人脸特征数据的对象
const faceProfiles = {
    // 存储格式: { userId: { label: '用户名', descriptors: [...特征向量数组] } }
};

/**
 * 加载人脸检测所需的模型
 * @param {string} MODEL_URL 模型文件路径，例如 './vendors/face-api/models/'
 * @returns {Promise<boolean>} 加载是否成功
 */
export async function loadFaceApiModels(tinyFaceDetectorModelURL, faceLandmark68NetModelURL, faceRecognitionNetModelURL) {
    try {
        // 加载基本的人脸检测模型
        await faceapi.nets.tinyFaceDetector.loadFromUri(tinyFaceDetectorModelURL);
        
        // 加载人脸特征点模型（用于更精确的检测）
        await faceapi.nets.faceLandmark68Net.loadFromUri(faceLandmark68NetModelURL);
        
        // 加载人脸识别模型（用于身份验证）
        await faceapi.nets.faceRecognitionNet.loadFromUri(faceRecognitionNetModelURL);
        
        console.log('人脸检测模型加载成功');
        faceApiLoaded = true;
        return true;
    } catch (error) {
        console.error('人脸检测模型加载失败:', error);
        return false;
    }
}

/**
 * 从视频元素中检测人脸
 * @param {HTMLVideoElement} faceVideoElement 视频元素
 * @param {Object} options 选项
 * @param {boolean} options.withLandmarks 是否包含特征点
 * @param {boolean} options.withDescriptors 是否包含特征描述符
 * @returns {Promise<Object>} 检测结果，包含检测到的人脸信息
 */
export async function detectFace(faceVideoElement, options = { withLandmarks: false, withDescriptors: false }) {
    if (!faceApiLoaded) {
        console.error('人脸API尚未加载，请先调用loadFaceApiModels');
        return null;
    }

    try {
        // 设置检测选项
        const detectionOptions = new faceapi.TinyFaceDetectorOptions({ 
            inputSize: 320,
            scoreThreshold: 0.5
        });
        
        // 执行检测
        let detections;
        if (options.withLandmarks && options.withDescriptors) {
            // 全面检测（包括特征点和特征描述符，用于身份识别）
            detections = await faceapi
                .detectAllFaces(faceVideoElement, detectionOptions)
                .withFaceLandmarks()
                .withFaceDescriptors();
        } else if (options.withLandmarks) {
            // 包含特征点的检测
            detections = await faceapi
                .detectAllFaces(faceVideoElement, detectionOptions)
                .withFaceLandmarks();
        } else {
            // 基本检测
            detections = await faceapi.detectAllFaces(faceVideoElement, detectionOptions);
        }

        return {
            detections,
            dimensions: { width: faceVideoElement.width, height: faceVideoElement.height }
        };
    } catch (error) {
        console.error('人脸检测失败:', error);
        return null;
    }
}

/**
 * 在画布上绘制人脸检测结果
 * @param {HTMLCanvasElement} canvas 画布元素
 * @param {Object} detectionResult 检测结果
 */
export function drawFaceDetections(canvas, detectionResult) {
    if (!detectionResult || !detectionResult.detections) return;
    
    const { detections, dimensions } = detectionResult;
    const ctx = canvas.getContext('2d');
    
    // 清除画布
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // 调整画布尺寸
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    
    // 绘制检测结果
    if (detections.length > 0) {
        faceapi.draw.drawDetections(canvas, detections);
        
        // 如果有特征点，也绘制出来
        if (detections[0].landmarks) {
            faceapi.draw.drawFaceLandmarks(canvas, detections);
        }
    }
}

/**
 * 添加/注册用户人脸特征
 * @param {string} userId 用户ID
 * @param {string} label 用户标签/名称
 * @param {Float32Array} descriptor 人脸特征描述符
 */
export function addFaceProfile(userId, label, descriptor) {
    if (!faceProfiles[userId]) {
        faceProfiles[userId] = {
            label,
            descriptors: []
        };
    }
    faceProfiles[userId].descriptors.push(descriptor);
    
    // 存储到存储系统
    try {
        setStorage(STORAGE_NAMESPACE.FACE_PROFILES, faceProfiles);
    } catch (e) {
        console.error('保存人脸特征失败:', e);
    }
}

/**
 * 加载保存的人脸特征数据
 */
export function loadFaceProfiles() {
    try {
        const savedProfiles = getStorage(STORAGE_NAMESPACE.FACE_PROFILES);
        if (savedProfiles && typeof savedProfiles === 'object') {
            Object.assign(faceProfiles, savedProfiles);
        }
    } catch (e) {
        console.error('加载人脸特征失败:', e);
    }
}

/**
 * 识别人脸身份
 * @param {Float32Array} descriptor 要识别的人脸特征描述符
 * @param {number} threshold 匹配阈值，值越小要求越严格（范围0-1，推荐0.6）
 * @returns {Object|null} 匹配到的用户信息或null
 */
export function recognizeFace(descriptor, threshold = 0.6) {
    if (Object.keys(faceProfiles).length === 0) {
        return null; // 没有注册的人脸
    }
    
    if (!descriptor || descriptor.length === 0) {
        console.error('错误: 无效的人脸特征向量');
        return null;
    }
    
    let bestMatch = null;
    let bestDistance = Infinity;
    
    // 遍历所有注册的人脸特征
    for (const userId in faceProfiles) {
        const profile = faceProfiles[userId];
        
        // 计算与每个已保存的特征的距离
        for (const savedDescriptor of profile.descriptors) {
            // 检查向量长度是否匹配
            if (!savedDescriptor || savedDescriptor.length !== descriptor.length) {
                console.warn(`跳过不匹配的特征向量: 当前长度 ${descriptor.length}, 已存储长度 ${savedDescriptor ? savedDescriptor.length : 'undefined'}`);
                continue; // 跳过不匹配的向量
            }
            
            try {
                const distance = faceapi.euclideanDistance(descriptor, savedDescriptor);
                
                // 更新最佳匹配
                if (distance < bestDistance) {
                    bestDistance = distance;
                    bestMatch = { 
                        userId, 
                        label: profile.label, 
                        distance
                    };
                }
            } catch (error) {
                console.error('计算特征向量距离出错:', error);
                // 继续处理下一个特征向量
            }
        }
    }
    
    // 如果最佳匹配的距离小于阈值，则认为是同一个人
    if (bestMatch && bestMatch.distance < threshold) {
        return bestMatch;
    }
    
    return null; // 未找到匹配
}

/**
 * 清除指定用户的人脸数据
 * @param {string} userId 用户ID
 */
export function clearUserFaceProfile(userId) {
    if (faceProfiles[userId]) {
        delete faceProfiles[userId];
        
        // 更新存储
        try {
            setStorage(STORAGE_NAMESPACE.FACE_PROFILES, faceProfiles);
        } catch (e) {
            console.error('清除人脸特征失败:', e);
        }
    }
}

/**
 * 清除所有人脸数据
 */
export function clearAllFaceProfiles() {
    Object.keys(faceProfiles).forEach(key => {
        delete faceProfiles[key];
    });
    
    // 更新存储
    try {
        setStorage(STORAGE_NAMESPACE.FACE_PROFILES, {});
    } catch (e) {
        console.error('清除所有人脸特征失败:', e);
    }
} 