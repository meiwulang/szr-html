

export async function onLoadFaceApiModel(MODEL_URL) {   
    try {
        // 设置模型加载路径，使用jsDelivr CDN加速
        const MODEL_URL = './vendors/face-api/moduls/';
        
        // 加载人脸检测模型（只加载最基础的模型即可）
        await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        console.log('人脸检测模型加载成功');
        
        // 将faceapi对象绑定到window，方便全局访问
        window.faceApiLoaded = true;
    } catch (error) {
        console.error('人脸检测模型加载失败:', error);
    }
}