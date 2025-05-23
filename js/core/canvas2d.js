// 2D 画布模块
import { elements } from './dom.js';

// 抠图绿幕
export function cutoutGreenScreen(imageData, width, height) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(imageData, 0, 0);
}

