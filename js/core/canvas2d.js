// utils/graphics.js 假设你已经有这个文件
import { rgbToHsv } from '../../utils/graphics.js';

// --- 模块级变量 ---
// 将这些变量放在模块作用域，避免在循环中重复创建
let c2d = null;
let lastRenderWidth = 0;
let lastRenderHeight = 0;

// 优化1: 预创建用于位移操作的离屏Canvas，避免在渲染循环中创建
const tempCanvas = document.createElement('canvas');
const tempCtx = tempCanvas.getContext('2d');


/**
 * 初始化 Canvas 2D 上下文
 * @param {HTMLCanvasElement} canvasElement 
 * @returns {CanvasRenderingContext2D|null}
 */
export function initCanvas2DContext(canvasElement) {
    c2d = canvasElement.getContext('2d', { 
        // 尝试关闭alpha通道，如果你的背景总是不透明的，可以提升一点性能。
        // 但因为你需要抠图，所以alpha必须为true。
        alpha: true 
    });
    if (!c2d) {
        console.error('Canvas 2D不可用');
        return null;
    }
    return true;
}

/**
 * 主绘制函数，用于每一帧的渲染
 * @param {HTMLVideoElement} videoElement - 视频源
 * @param {number} renderWidth - 渲染宽度
 * @param {number} renderHeight - 渲染高度
 * @param {object} bgColorRGB - {r, g, b} 背景色
 * @param {number} tolerance - 抠图容差
 * @param {number} antiAliasingStrength - 抗锯齿强度 (0-100)
 * @param {number} spill - 溢色处理强度 (未使用，但保留参数)
 * @param {number} xOffset - X轴位移
 * @param {number} yOffset - Y轴位移
 */
export function drawFrameCanvas2D(videoElement, renderWidth, renderHeight, bgColorRGB, tolerance, antiAliasingStrength, spill) {
    // console.log("正在绘制 canvas");
    if (!c2d || videoElement.paused || videoElement.ended) {
        return;
    }
    
    // 检查画布尺寸是否需要更新，避免不必要的DOM属性读写
    if (c2d.canvas.width !== renderWidth || c2d.canvas.height !== renderHeight) {
        c2d.canvas.width = renderWidth;
        c2d.canvas.height = renderHeight;
    }

    // 1. 绘制视频帧到主Canvas
    // 这是流水线的第一步，将视频帧加载到GPU
    c2d.drawImage(videoElement, 0, 0, renderWidth, renderHeight);

    // 2. 从GPU获取像素数据到CPU
    // 这是性能开销较大的操作，但对于CPU处理是必须的
    const imageData = c2d.getImageData(0, 0, renderWidth, renderHeight);
    const data = imageData.data;

    // 3. 核心处理：CPU上的逐像素抠图
    // 优化点: 预计算阈值，减少循环内的计算量
    const bgColorHSV = rgbToHsv(bgColorRGB.r, bgColorRGB.g, bgColorRGB.b);
    const hTol = tolerance;       // 色相容差
    // const sTol = tolerance + 20;  // 饱和度容差可以给得更宽一些
    // const vTol = tolerance + 30;  // 亮度容差也可以更宽

    // const hMin = Math.max(0, bgColorHSV.h - hTol);
    // const hMax = Math.min(360, bgColorHSV.h + hTol);
    // const sMin = Math.max(0, bgColorHSV.s - sTol);
    // const sMax = Math.min(100, bgColorHSV.s + sTol);
    // const vMin = Math.max(0, bgColorHSV.v - vTol);
    // const vMax = Math.min(100, bgColorHSV.v + vTol);

    const hMin = Math.max(0, bgColorHSV.h - hTol);
    const hMax = Math.min(360, bgColorHSV.h + hTol);
    const sMin = Math.max(0, bgColorHSV.s - hTol);
    const sMax = Math.min(100, bgColorHSV.s + hTol);
    const vMin = Math.max(0, bgColorHSV.v - hTol);
    const vMax = Math.min(100, bgColorHSV.v + hTol);

    for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const pixelHSV = rgbToHsv(r, g, b);

        if (
            pixelHSV.h >= hMin && pixelHSV.h <= hMax &&
            pixelHSV.s >= sMin && pixelHSV.s <= sMax &&
            pixelHSV.v >= vMin && pixelHSV.v <= vMax
        ) {
            // 设置为透明
            data[i + 3] = 0;
        }
    }

    // 4. 抗锯齿处理
    if (antiAliasingStrength > 0) {
        // 直接在imageData上操作，避免不必要的赋值
        applyOptimizedAntiAliasing(imageData, renderWidth, renderHeight, antiAliasingStrength);
    }
    
    // 5. 将处理后的像素数据写回GPU
    // 这是另一个性能开销大的操作
    c2d.putImageData(imageData, 0, 0);
}


/**
 * 优化的边缘抗锯齿处理
 * @param {ImageData} imageData - 图像数据
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @param {number} strength - 强度 (建议 0-1)
 */
function applyOptimizedAntiAliasing(imageData, width, height, strength) {
    if (strength <= 0) return;

    const data = imageData.data;
    // 优化: 直接在原始数据上操作，但需要一个副本存储原始透明度值
    const originalAlpha = new Uint8Array(data.length / 4);
    for (let i = 0; i < originalAlpha.length; i++) {
        originalAlpha[i] = data[i * 4 + 3];
    }
    
    const str = Math.min(1, strength / 100); // 将强度归一化到 0-1

    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const i = (y * width + x);
            const index = i * 4;

            // 只处理边缘像素，即一个像素本身不透明，但其周围有透明像素
            if (originalAlpha[i] > 0) {
                let transparentNeighbors = 0;
                // 检查4个直接相邻的邻居就足够了，8个有点过度计算
                if (originalAlpha[i - 1] === 0) transparentNeighbors++;         // 左
                if (originalAlpha[i + 1] === 0) transparentNeighbors++;         // 右
                if (originalAlpha[i - width] === 0) transparentNeighbors++;     // 上
                if (originalAlpha[i + width] === 0) transparentNeighbors++;     // 下

                if (transparentNeighbors > 0) {
                    // 这是一个简化的羽化/模糊算法，效果不错且性能高
                    // 邻居越透明，当前像素也变得越透明
                    // strength 越高，效果越强
                    const newAlpha = originalAlpha[i] * (1 - (transparentNeighbors / 4) * str);
                    data[index + 3] = newAlpha;
                }
            }
        }
    }
}

/**
 * 清空canvas2d
 */
export function clearCanvas2D() {
    c2d.clearRect(0, 0, c2d.canvas.width, c2d.canvas.height);
}

