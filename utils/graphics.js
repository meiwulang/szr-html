
/**
 * RGB 转 HSV 函数
 * @param {number} r - 红色通道值
 * @param {number} g - 绿色通道值
 * @param {number} b - 蓝色通道值
 * @returns {Object} 包含HSV值的对象
 */
export function rgbToHsv(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, v = max;

    const d = max - min;
    s = max === 0 ? 0 : d / max;

    if (max === min) {
        h = 0; // achromatic
    } else {
        switch (max) {
            case r:
                h = (g - b) / d + (g < b ? 6 : 0);
                break;
            case g:
                h = (b - r) / d + 2;
                break;
            case b:
                h = (r - g) / d + 4;
                break;
        }
        h /= 6;
    }

    return { h: h * 360, s: s * 100, v: v * 100 };
}

/**
 * 将十六进制颜色值转换为RGB值
 * @param {string} hex - 十六进制颜色值可带#号，也可不带
 * @returns {Object} 包含RGB值的对象
 */
export function hexToRgb(hex) {
    // 参数校验
    if (!hex) {
        return { r: 0, g: 0, b: 0 };
    }

    // 如果hex不是字符串，则转换为字符串
    if (typeof hex !== 'string') {
        hex = hex.toString();
    }

    // 如果hex长度不是7，则返回默认值
    if (hex.length !== 7) {
        return { r: 0, g: 0, b: 0 };
    }

    // 去除十六进制颜色值开头的#号（如果有的话）
    hex = hex.replace('#', '');

    if (hex.length === 3) {
        // 如果是缩写形式（如#abc），扩展为完整形式（如#aabbcc）
        hex = hex.split('').map(char => char + char).join('');
    }

    // 解析出红色通道的值
    const r = parseInt(hex.substring(0, 2), 16);
    // 解析出绿色通道的值
    const g = parseInt(hex.substring(2, 4), 16);
    // 解析出蓝色通道的值
    const b = parseInt(hex.substring(4, 6), 16);

    // 返回对象格式而不是字符串格式
    return { r, g, b };
}

/**
 * 将RGB值转换为十六进制颜色值
 * @param {number} r - 红色通道值
 * @param {number} g - 绿色通道值
 * @param {number} b - 蓝色通道值
 * @returns {string} 十六进制颜色值
 */
export function rgbToHex(r, g, b) {
    // 参数校验
    if (!r || !g || !b) {
        return '#000000';
    }

    // 如果r、g、b不是数字，则转换为数字
    r = parseInt(r);
    g = parseInt(g);
    b = parseInt(b);

    // 如果r、g、b不在0-255之间，则转换为0-255
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));

    // 将RGB值转换为十六进制颜色值
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * 应用抗锯齿
 * @param {ImageData} imageData - 图像数据
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @param {number} strength - 抗锯齿强度 (0-100)
 * @returns {ImageData} 处理后的图像数据
 */
export function applyAntiAliasing(imageData, width, height, strength) {
    if (strength <= 0) return imageData; // 如果强度为0，不做任何处理

    const data = imageData.data;
    const tempData = new Uint8ClampedArray(data); // 创建副本避免处理过程中的干扰

    // 边缘检测和平滑化
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const index = (y * width + x) * 4;
            if (data[index + 3] > 0) { // 只处理不完全透明的像素
                // 检查周围像素
                let transparentNeighbors = 0;
                let totalAlpha = 0;
                let countNeighbors = 0;

                const neighbors = [
                    [-1, -1], [-1, 0], [-1, 1],
                    [0, -1],           [0, 1],
                    [1, -1],  [1, 0],  [1, 1]
                ];

                for (const [dx, dy] of neighbors) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                        const neighborIndex = (ny * width + nx) * 4;
                        countNeighbors++;

                        if (data[neighborIndex + 3] === 0) {
                            transparentNeighbors++;
                        } else {
                            totalAlpha += data[neighborIndex + 3];
                        }
                    }
                }

                // 边缘像素处理 - 使用加权平均法平滑边缘
                if (transparentNeighbors > 0) {
                    // 计算新的透明度 - 结合当前透明度和邻居平均透明度
                    const avgAlpha = countNeighbors > 0 ? totalAlpha / (countNeighbors - transparentNeighbors) : 0;
                    const currentAlpha = data[index + 3];

                    // 根据透明邻居数量和抗锯齿强度调整当前像素的透明度
                    // 强度越高，边缘越平滑但可能更模糊
                    const blendFactor = (transparentNeighbors / 8) * (strength / 30);
                    const newAlpha = Math.max(0, currentAlpha * (1 - blendFactor));

                    tempData[index + 3] = newAlpha;
                }
            }
        }
    }

    // 将处理后的数据复制回原始数组
    for (let i = 0; i < data.length; i++) {
        data[i] = tempData[i];
    }

    return imageData;
}

/**
 * 检测图像中的主要颜色
 * @param {CanvasRenderingContext2D} ctx - 画布上下文
 * @param {number} width - 画布宽度
 * @param {number} height - 画布高度
 * @param {number} sampleRate - 采样率 (1 = 每个像素, 2 = 每隔1个像素, 等)
 * @returns {Object} 主要颜色的RGB值
 */
export function detectDominantColor(ctx, width, height, sampleRate = 10) {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    
    // 使用量化的颜色桶 (将相近颜色归为一组)
    const colorBuckets = {};
    const quantizationLevel = 8; // 颜色精度 (值越小，量化越粗)
    
    let maxCount = 0;
    let dominantColor = { r: 0, g: 0, b: 0 };
    
    // 采样像素而不是处理每个像素
    for (let i = 0; i < data.length; i += 4 * sampleRate) {
        // 量化RGB值
        const r = Math.floor(data[i] / quantizationLevel) * quantizationLevel;
        const g = Math.floor(data[i + 1] / quantizationLevel) * quantizationLevel;
        const b = Math.floor(data[i + 2] / quantizationLevel) * quantizationLevel;
        
        const colorKey = `${r}-${g}-${b}`;
        
        if (!colorBuckets[colorKey]) {
            colorBuckets[colorKey] = {
                count: 0,
                r, g, b
            };
        }
        
        colorBuckets[colorKey].count++;
        
        if (colorBuckets[colorKey].count > maxCount) {
            maxCount = colorBuckets[colorKey].count;
            dominantColor = { r, g, b };
        }
    }
    
    return dominantColor;
}