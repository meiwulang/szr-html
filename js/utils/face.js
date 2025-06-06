/**
 * face.js - 人脸检测通用工具库
 * 依赖 face-api.js 库
 */

import { setStorage, getStorage } from '../../utils/storage.js';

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
export async function loadFaceApiModels(MODEL_URL) {
    try {
        // 加载基本的人脸检测模型
        await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        
        // 加载人脸特征点模型（用于更精确的检测）
        await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
        
        // 加载人脸识别模型（用于身份验证）
        await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
        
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
        // 获取视频的实际尺寸
        const videoWidth = faceVideoElement.videoWidth || faceVideoElement.clientWidth || 320;
        const videoHeight = faceVideoElement.videoHeight || faceVideoElement.clientHeight || 240;
        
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

        // 返回结果，包含正确的视频尺寸
        return {
            detections,
            dimensions: {
                width: videoWidth,
                height: videoHeight
            }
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
    
    // 获取视频元素和画布的实际尺寸
    const videoWidth = dimensions.width;
    const videoHeight = dimensions.height;
    const canvasWidth = canvas.clientWidth || canvas.width;
    const canvasHeight = canvas.clientHeight || canvas.height;
    
    // 调整画布内部尺寸以匹配其显示尺寸
    // 这确保了绘图的坐标系与元素的实际显示尺寸一致
    if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
    }
    
    // 检查检测结果中的坐标系与视频尺寸是否匹配
    const detectionWidth = detections[0]?.detection?._imageDims?._width || videoWidth;
    const detectionHeight = detections[0]?.detection?._imageDims?._height || videoHeight;
    
    // 计算缩放比例 - 考虑检测坐标系与视频/画布的尺寸差异
    const scaleX = canvasWidth / detectionWidth;
    const scaleY = canvasHeight / detectionHeight;
    
    // 输出调试信息
    console.log('人脸检测坐标系统:', {
        videoSize: `${videoWidth}x${videoHeight}`,
        canvasSize: `${canvasWidth}x${canvasHeight}`,
        detectionSize: `${detectionWidth}x${detectionHeight}`,
        scale: `${scaleX.toFixed(2)}x${scaleY.toFixed(2)}`,
        faceBox: detections[0]?.detection?._box
    });
    
    // 保存当前上下文状态
    ctx.save();
    
    // 应用缩放
    ctx.scale(scaleX, scaleY);
    
    // 绘制检测结果
    if (detections.length > 0) {
        // 使用face-api.js提供的绘制函数
        faceapi.draw.drawDetections(canvas, detections);
        
        // 如果有特征点，也绘制出来
        if (detections[0].landmarks) {
            faceapi.draw.drawFaceLandmarks(canvas, detections);
        }
    }
    
    // 恢复上下文状态
    ctx.restore();
}

/**
 * 添加/注册用户人脸特征
 * @param {string} userId 用户ID
 * @param {string} label 用户标签/名称
 * @param {Float32Array} descriptor 人脸特征描述符
 */
export function addFaceProfile(userId, label, descriptor) {
    if (!userId || typeof userId !== 'string') {
        console.error('无效的用户ID');
        return false;
    }
    
    if (!descriptor || !(descriptor instanceof Float32Array)) {
        console.error('无效的人脸特征描述符');
        return false;
    }
    
    try {
        // 如果用户不存在，创建新用户
        if (!faceProfiles[userId]) {
            faceProfiles[userId] = {
                label: label || '未命名用户',
                descriptors: []
            };
        }
        
        // 添加描述符
        faceProfiles[userId].descriptors.push(descriptor);
        
        // 存储到存储系统
        try {
            // 创建一个可序列化的副本
            const serializableProfiles = {};
            
            for (const id in faceProfiles) {
                const profile = faceProfiles[id];
                serializableProfiles[id] = {
                    label: profile.label,
                    descriptors: profile.descriptors.map(desc => Array.from(desc))
                };
            }
            
            setStorage(STORAGE_NAMESPACE.FACE_PROFILES, serializableProfiles);
            console.log(`已保存用户 ${userId} 的人脸特征数据`);
            return true;
        } catch (e) {
            console.error('保存人脸特征失败:', e);
            return false;
        }
    } catch (error) {
        console.error('添加人脸特征时出错:', error);
        return false;
    }
}

/**
 * 加载保存的人脸特征数据
 */
export function loadFaceProfiles() {
    try {
        const savedProfiles = getStorage(STORAGE_NAMESPACE.FACE_PROFILES);
        
        if (savedProfiles && typeof savedProfiles === 'object') {
            // 清空当前内存中的人脸特征数据
            Object.keys(faceProfiles).forEach(key => {
                delete faceProfiles[key];
            });
            
            // 加载存储的数据
            Object.assign(faceProfiles, savedProfiles);
            
            // 验证加载的数据是否有效
            let validProfileCount = 0;
            let invalidProfileCount = 0;
            
            for (const userId in faceProfiles) {
                const profile = faceProfiles[userId];
                
                if (!profile || !profile.descriptors || !Array.isArray(profile.descriptors)) {
                    console.warn(`用户 ${userId} 的人脸特征数据格式无效`);
                    delete faceProfiles[userId]; // 删除无效数据
                    invalidProfileCount++;
                    continue;
                }
                
                // 确保每个描述符都是Float32Array类型
                let validDescriptors = [];
                
                for (let i = 0; i < profile.descriptors.length; i++) {
                    const descriptor = profile.descriptors[i];
                    
                    // 如果是普通数组，转换为Float32Array
                    if (Array.isArray(descriptor)) {
                        validDescriptors.push(new Float32Array(descriptor));
                    } else if (descriptor instanceof Float32Array) {
                        validDescriptors.push(descriptor);
                    } else {
                        console.warn(`用户 ${userId} 的第 ${i+1} 个人脸特征描述符无效`);
                    }
                }
                
                // 更新描述符数组
                if (validDescriptors.length > 0) {
                    faceProfiles[userId].descriptors = validDescriptors;
                    validProfileCount++;
                } else {
                    console.warn(`用户 ${userId} 没有有效的人脸特征描述符，已删除`);
                    delete faceProfiles[userId];
                    invalidProfileCount++;
                }
            }
            
            console.log(`已加载 ${validProfileCount} 个有效人脸特征，忽略 ${invalidProfileCount} 个无效数据`);
        } else {
            console.log('没有找到已保存的人脸特征数据');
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
    if (!descriptor || !(descriptor instanceof Float32Array)) {
        console.error('人脸特征描述符无效:', descriptor);
        return null; // 无效的描述符
    }
    
    if (Object.keys(faceProfiles).length === 0) {
        console.log('没有注册的人脸特征数据');
        return null; // 没有注册的人脸
    }
    
    let bestMatch = null;
    let bestDistance = Infinity;
    
    try {
        // 遍历所有注册的人脸特征
        for (const userId in faceProfiles) {
            const profile = faceProfiles[userId];
            
            if (!profile || !profile.descriptors || !Array.isArray(profile.descriptors) || profile.descriptors.length === 0) {
                console.warn(`用户 ${userId} 的人脸特征数据无效，已跳过`);
                continue;
            }
            
            // 计算与每个已保存的特征的距离
            for (const savedDescriptor of profile.descriptors) {
                if (!savedDescriptor) {
                    console.warn(`用户 ${userId} 的某个人脸特征描述符无效，已跳过`);
                    continue;
                }
                
                // 检查特征向量长度是否匹配
                if (savedDescriptor.length !== descriptor.length) {
                    console.warn(`跳过不匹配的特征向量: 当前长度 ${descriptor.length}, 已存储长度 ${savedDescriptor.length}`);
                    continue;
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
                } catch (err) {
                    console.error(`计算用户 ${userId} 的人脸特征距离时出错:`, err);
                }
            }
        }
        
        // 如果最佳匹配的距离小于阈值，则认为是同一个人
        if (bestMatch && bestMatch.distance < threshold) {
            console.log(`找到匹配: ${bestMatch.label}, 距离: ${bestMatch.distance.toFixed(2)}`);
            return bestMatch;
        }
        
        if (bestMatch) {
            console.log(`最佳匹配距离 ${bestMatch.distance.toFixed(2)} 超过阈值 ${threshold}`);
        }
        
        return null; // 未找到匹配
    } catch (error) {
        console.error('人脸识别过程中发生错误:', error);
        return null;
    }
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