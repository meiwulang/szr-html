import { elements, domInit } from './js/core/dom.js'
import * as websocket from './js/core/websocket.js'
import * as webrtc from './js/core/webrtc.js';

import { rgbToHsv, applyAntiAliasing } from './utils/graphics.js';
import * as storage from './utils/storage.js';
import * as request from './utils/http.js';

document.addEventListener('DOMContentLoaded', function() {

    //#region 全局初始化
    domInit();
    //#endregion

    //#region 全局事件监听
    window.addEventListener('resize', function() {
        console.log("已监听到窗口大小变化，重新居中数字人canvas");
        centerCanvasInContainer();
        windowResizeHandler(elements.settingsModal, 20, 20);
    });
    //#endregion


    //#region 数字人基础板块变量定义
    let pc = null;
    let videoElement = null;
    let canvas = null;
    // let gl = null;
    let animationFrameId = null; // 新增：用于存储动画帧请求ID

    // 性能监控相关变量
    let lastFrameTime = 0;
    let frameCount = 0;
    let lastFpsUpdateTime = 0;
    let currentFps = 0;
    let frameProcessingTime = 0;
    const fpsUpdateInterval = 500; // 每500毫秒更新一次FPS显示

    // 初始化完成标记
    // let dhCanvasComplete = true;

    // 视频尺寸和比例
    let customWidth = 0;
    let customHeight = 0;
    let isRatioLocked = false;
    let videoRatioWidth = null;
    let videoRatioHeight = null;

    // WebGL相关变量
    let gl = null;          // WebGL上下文
    let program = null;     // 着色器程序
    let videoTexture = null; // 视频纹理
    let positionBuffer = null;
    let texCoordBuffer = null;
        
    // 新增：最大画布渲染分辨率限制
    let maxCanvasResolution = 16384; // 限制最大边长为16k大屏的像素

    // 视频处理参数
    let xOffset = 0;
    let yOffset = 0;
    let isFirstFrame = true;
    let bgColorRGB = null;
    let tolerance = 46; // 容差，建议 0-50 之间
    let antiAliasingStrength = 0.5; // 抗锯齿强度，建议 0.1-1.0 之间
    let useGreenScreen = false;
    let useHSV = false;
    let audioDelay = 0;

    let initialWidth = 0;
    let initialHeight = 0;

    // 视频原始比例
    let aspectRatio = null;
    let customRatioLocked = false;
    // 数字人画布比例
    let customAspectRatio = null;
    
    // 数字人对话发送逻辑
    let messageText = null;
    let messageInterrupt = null;
    let messageType = null;

    // 数字人人设文本
    let personaText;

    // 新增：centerCanvas函数需要的DOM元素引用
    let customWidthSlider = null;
    let customWidthValue = null;
    let customHeightSlider = null;
    let customHeightValue = null;
    let xOffsetSlider = null;
    let xOffsetValue = null;
    let yOffsetSlider = null;
    let YOffsetValue = null;

    // 新增：计时器变量
    let sizeCheckTimeout = null;

    // 控制 ui 的变量
    let offsetXModal, offsetYModal; // 模态框的偏移坐标
    let requestId; // ui 控制响应id

    // 数字人拖动
    let isSpacePressed = false;
    let isDragging = false;
    let isAltPressed = false;
    let isDraggingBg = false;
    let offsetX, offsetY;

    //#endregion 变量定义结束
    //#region 音乐板块变量定义
    let playlist = [];
    let currentTrackIndex = -1;
    let isPlaying = false;
    let loopCounter = 0;
    let loopTimerId = null;
    let selectedItemIndex = -1; // 新增：当前选中的项目索引
    //#endregion 变量定义结束

    //#region WebGL 相关方法 
    function initWebGL() {
        // 获取 WebGL 上下文
        gl = elements.canvas.getContext('webgl') || elements.canvas.getContext('experimental-webgl');
        if (!gl) {
            console.error('WebGL不可用，降级到Canvas 2D处理');
            return false;
        }

        // 启用透明度混合
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        
        // 创建着色器
        const vertexShader = createShader(gl, gl.VERTEX_SHADER, `
            attribute vec2 a_position;
            attribute vec2 a_texCoord;
            varying vec2 v_texCoord;
            void main() {
                gl_Position = vec4(a_position, 0, 1);
                v_texCoord = a_texCoord;
            }
        `);
        
        const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, `
            precision mediump float;
            uniform sampler2D u_image;
            uniform vec3 u_bgColor;
            uniform float u_tolerance;
            uniform float u_antiAliasing;
            varying vec2 v_texCoord;
            
            // RGB到HSV转换函数
            vec3 rgb2hsv(vec3 c) {
                vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
                vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
                vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
                
                float d = q.x - min(q.w, q.y);
                float e = 1.0e-10;
                return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
            }
            
            void main() {
                vec4 color = texture2D(u_image, v_texCoord);
                vec3 hsv = rgb2hsv(color.rgb);
                vec3 bgHsv = rgb2hsv(u_bgColor);
                
                // 归一化HSV值和容差
                float tolerance = u_tolerance;
                float antiAliasing = max(0.1, u_antiAliasing * 10.0); // 缩放抗锯齿强度
                
                // 计算当前像素与背景色在HSV空间的距离
                float hDiff = abs(hsv.x - bgHsv.x) * 360.0; // 转为0-360范围
                float sDiff = abs(hsv.y - bgHsv.y) * 100.0; // 转为0-100范围
                float vDiff = abs(hsv.z - bgHsv.z) * 100.0; // 转为0-100范围
                
                // 检查是否在背景色范围内
                bool isInCore = (hDiff <= tolerance) && (sDiff <= tolerance) && (vDiff <= tolerance);
                
                // 检查是否在边缘区域（用于抗锯齿）
                bool isInEdge = (hDiff <= tolerance + antiAliasing) && 
                                (sDiff <= tolerance + antiAliasing) && 
                                (vDiff <= tolerance + antiAliasing);
                
                if (isInCore) {
                    // 完全透明
                    gl_FragColor = vec4(color.rgb, 0.0);
                } else if (isInEdge && antiAliasing > 0.0) {
                    // 边缘区域，应用抗锯齿
                    // 计算该像素有多接近背景色
                    float edgeDist = max(max(
                        (hDiff - tolerance) / antiAliasing,
                        (sDiff - tolerance) / antiAliasing),
                        (vDiff - tolerance) / antiAliasing
                    );
                    
                    // 平滑过渡
                    float alpha = smoothstep(0.0, 1.0, edgeDist);
                    gl_FragColor = vec4(color.rgb, alpha);
                } else {
                    // 完全不透明
                    gl_FragColor = color;
                }
            }
        `);
        
        // 创建着色器程序
        program = createProgram(gl, vertexShader, fragmentShader);
        gl.useProgram(program);
        
        // 创建位置缓冲区
        positionBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
            -1.0, -1.0,
             1.0, -1.0,
            -1.0,  1.0,
             1.0,  1.0
        ]), gl.STATIC_DRAW);
        
        // 创建纹理坐标缓冲区
        texCoordBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
            0.0, 1.0,  // 左下变左上
            1.0, 1.0,  // 右下变右上
            0.0, 0.0,  // 左上变左下
            1.0, 0.0   // 右上变右下
        ]), gl.STATIC_DRAW);
        
        // 创建视频纹理
        videoTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, videoTexture);
        
        // 设置纹理参数
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        
        return true;
    }

    function createShader(gl, type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error('着色器编译错误:', gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        
        return shader;
    }
    
    function createProgram(gl, vertexShader, fragmentShader) {
        const program = gl.createProgram();
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);
        
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error('程序链接错误:', gl.getProgramInfoLog(program));
            return null;
        }
        
        return program;
    }

    //#endregion
    
    //#region 数字人基础板块方法定义
    function start() {
        // 确保先清理资源，避免多个连接实例
        if (pc && pc.connectionState !== 'closed') {
            console.log('检测到已有WebRTC连接，先关闭现有连接...');
            try {
                stop();
                // 等待连接完全关闭
                setTimeout(() => {
                    console.log('连接已关闭，重新开始连接...');
                    startConnection();
                }, 500);
                return;
            } catch (error) {
                console.error('关闭现有连接出错:', error);
                // 继续尝试建立新连接
            }
        }
        
        // 如果没有现有连接，直接开始连接
        startConnection();
    }

    async function startConnection() {
        const config = {
            sdpSemantics: 'unified-plan'
        };

        if (elements.useSTUN.checked) {
            config.iceServers = [{ urls: ['stun:stun.l.google.com:19302'] }];
        }

        pc = webrtc.createPeerConnection(config);
        // 设置为!!全局变量!!，便于其他函数访问
        window.pc = pc;

        // 创建一个隐藏的 video 元素用于接收视频流
        
        videoElement = document.createElement('video');
        videoElement.style.display = 'none';
        videoElement.crossOrigin = "anonymous"; // 处理跨域问题

        // 获取用户输入的宽度和高度
        // customWidth = parseInt(document.getElementById('width-input').value);
        // customHeight = parseInt(document.getElementById('height-input').value);

        // connect audio / video
        pc.addEventListener('track', (evt) => {
            if (evt.track.kind === 'video') {
                videoElement.srcObject = evt.streams[0];
                videoElement.addEventListener('canplaythrough', () => {
                    videoElement.play();

                    // 记录视频原始比例
                    if (videoRatioWidth === null && videoRatioHeight === null) {
                        // 设置局部变量
                        videoRatioWidth = videoElement.videoWidth;
                        videoRatioHeight = videoElement.videoHeight;

                        // 同时设置为全局变量，供HTML使用
                        videoRatioWidth = videoElement.videoWidth;
                        videoRatioHeight = videoElement.videoHeight;

                        console.log("视频原始尺寸:", videoRatioWidth, "x", videoRatioHeight);
                    }

                    // 根据锁定比例和宽度调整高度
                    if (isRatioLocked) {
                        customHeight = (customWidth / videoRatioWidth) * videoRatioHeight;
                    }

                    // 获取容器尺寸
                    const mediaDiv = elements.mediaElement;
                    const mediaDivRect = mediaDiv.getBoundingClientRect();
                    const containerWidth = mediaDivRect.width;
                    const containerHeight = mediaDivRect.height;

                    // 计算合适的canvas尺寸，确保不超出容器
                    let canvasWidth = customWidth && customWidth > 0 ? customWidth : videoElement.videoWidth;
                    let canvasHeight = customHeight && customHeight > 0 ? customHeight : videoElement.videoHeight;

                    // 获取初始宽高和初始比例给全局变量
                    initialWidth = canvasWidth;
                    initialHeight = canvasHeight;
                    customAspectRatio = canvasWidth / canvasHeight;

                    // 如果超出容器，进行缩放
                    if (canvasWidth > containerWidth * 0.9 || canvasHeight > containerHeight * 0.9) {
                        const scaleFactorW = (containerWidth * 0.9) / canvasWidth;
                        const scaleFactorH = (containerHeight * 0.9) / canvasHeight;
                        const scaleFactor = Math.min(scaleFactorW, scaleFactorH);

                        canvasWidth = Math.floor(canvasWidth * scaleFactor);
                        canvasHeight = Math.floor(canvasHeight * scaleFactor);

                        // 更新自定义尺寸，以便后续使用
                        customWidth = canvasWidth;
                        customHeight = canvasHeight;

                        // 更新滑块值
                        const customWidthSlider = document.getElementById('customWidthSlider');
                        const customWidthValue = document.getElementById('customWidthValue');
                        const customHeightSlider = document.getElementById('customHeightSlider');
                        const customHeightValue = document.getElementById('customHeightValue');

                        if (customWidthSlider && customWidthValue) {
                            customWidthSlider.value = canvasWidth;
                            customWidthValue.value = canvasWidth;
                        }

                        if (customHeightSlider && customHeightValue) {
                            customHeightSlider.value = canvasHeight;
                            customHeightValue.value = canvasHeight;
                        }
                    }

                    // 设置 canvas 尺寸
                    canvas.width = canvasWidth;
                    canvas.height = canvasHeight;

                    // 设置Canvas尺寸样式
                    canvas.style.width = canvasWidth + 'px';
                    canvas.style.height = canvasHeight + 'px';

                    // 居中Canvas
                    const centerX = (containerWidth - canvasWidth) / 2;
                    const centerY = (containerHeight - canvasHeight) / 2;
                    canvas.style.left = centerX + 'px';
                    canvas.style.top = centerY + 'px';

                    // 同步更新位置滑块
                    const xOffsetSlider = elements.xOffsetSlider;
                    const xOffsetValue = elements.xOffsetValue;
                    const yOffsetSlider = elements.yOffsetSlider;
                    const yOffsetValue = elements.yOffsetValue;

                    if (xOffsetSlider && xOffsetValue) {
                        xOffsetSlider.value = centerX;
                        xOffsetValue.value = centerX;
                    }

                    if (yOffsetSlider && yOffsetValue) {
                        yOffsetSlider.value = centerY;
                        yOffsetValue.value = centerY;
                    }

                    console.log('视频流已渲染，Canvas位置：', centerX, centerY);

                    // 在这里添加WebGL初始化代码，就在requestAnimationFrame调用之前
                    // 检查是否应该使用WebGL (从UI设置中获取)
                    if (elements.useWebGL && elements.useWebGL.checked) {
                        const webglSupported = initWebGL();
                        if (!webglSupported) {
                            console.warn('WebGL不可用，将使用Canvas 2D API进行处理');
                        } else {
                            console.log('WebGL初始化成功，将使用GPU加速处理视频');
                        }
                    } else {
                        console.log('WebGL已在设置中禁用，使用Canvas 2D API处理');
                    }

                    // 开始绘制视频帧
                    animationFrameId = requestAnimationFrame(drawFrame);
                });
            } else {
                // 处理音频流，应用延迟
                const audioStream = evt.streams[0];
                const audioElement = document.getElementById('audio');

                // 如果设置了音频延迟且大于0
                if (audioDelay > 0) {
                    console.log(`应用音频延迟: ${audioDelay}秒`);
                    // 创建音频上下文
                    const audioContext = new (window.AudioContext || window.webkitAudioContext)();

                    // 创建源节点
                    const source = audioContext.createMediaStreamSource(audioStream);

                    // 创建延迟节点
                    const delayNode = audioContext.createDelay(50); // 最大延迟时间50秒
                    delayNode.delayTime.value = audioDelay; // 延迟时间已经是秒为单位

                    // 创建目标节点
                    const destination = audioContext.createMediaStreamDestination();

                    // 连接节点
                    source.connect(delayNode);
                    delayNode.connect(destination);

                    // 将处理后的流设置为音频元素的源
                    audioElement.srcObject = destination.stream;

                    // 新增：为延迟后的音频流添加ASR处理
                    setupAudioRecognition(destination.stream);
                } else {
                    // 没有延迟，直接设置音频源
                    audioElement.srcObject = audioStream;

                    // 新增：为原始音频流添加ASR处理
                    // setupAudioRecognition(audioStream);
                }
            }
        });

        elements.startButton.style.display = 'none';

        elements.stopButton.style.display = 'inline-block';

        await negotiate();
        
        getDHPersonaText();

        websocket.connectOCServer();
    }

    async function negotiate() {
        try {
            pc.addTransceiver('video', { direction: 'recvonly' });
            pc.addTransceiver('audio', { direction: 'recvonly' });
            
            // 等待 createOfferAndSetLocalDescription 完成
            await webrtc.createOfferAndSetLocalDescription(pc);
            
            if (pc.signalingState !== "closed") {
                // 等待 exchangeDescriptions 完成
                const answer = await webrtc.exchangeDescriptions(pc, pc.localDescription, '/offer');
                elements.sessionId = answer.sessionid;
            }
        } catch (e) {
            alert(e);
        }
    }

    function stop() {

        // 取消下一个动画帧
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }

        elements.stopButton.style.display = 'none';
        // 显示 start 按钮
        elements.startButton.style.display = 'block';

        // 清空 canvas
        if (gl) {
            // 使用正确的 WebGL 清除方法
            gl.clearColor(0.0, 0.0, 0.0, 0.0); // 设置清除颜色为透明
            gl.clear(gl.COLOR_BUFFER_BIT); // 清除颜色缓冲区
        }

        // 关闭WebRTC连接
        webrtc.closeConnection(pc, elements.videoElement, elements.audioElement);

        // // 关闭WebRTC连接
        // if (pc) {
        //     // 首先关闭所有接收器
        //     if (pc.getReceivers) {
        //         pc.getReceivers().forEach(receiver => {
        //             if (receiver.track) {
        //                 receiver.track.stop();
        //             }
        //         });
        //     }
            
        //     // 关闭连接
        //     console.log('正在关闭WebRTC连接...');
        //     try {
        //         pc.close();
        //         console.log('WebRTC连接已关闭');
        //         pc = null;
        //         window.pc = null;
        //     } catch (e) {
        //         console.error('关闭WebRTC连接时出错:', e);
        //     }
        // }

        // 重置相关变量
        videoRatioWidth = null;
        videoRatioHeight = null;
        isFirstFrame = true;
        
        // 使用cleanupResources函数关闭连接和清理资源
        // 不保存会话数据，因为这是用户主动停止
        cleanupDHConnectResources({ saveSessionData: false });

        try {
            // 断开WebSocket连接
            if (typeof disconnectOCServer === 'function') {
                disconnectOCServer();
            }
        } catch (error) {
            console.error('断开WebSocket时出错:', error);
        }
        
        console.log('所有资源已清理完毕');
    }

    function drawFrame() {
        if (videoElement.paused || videoElement.ended) {
            return;
        }

        // 性能监控 - 开始计时
        const startTime = performance.now();
        
        // 计算FPS
        const now = performance.now();
        frameCount++;
        
        if (now - lastFpsUpdateTime >= fpsUpdateInterval) {
            currentFps = Math.round((frameCount * 1000) / (now - lastFpsUpdateTime));
            frameCount = 0;
            lastFpsUpdateTime = now;
            
            // 更新性能监控显示
            const performanceStats = document.getElementById('performance-stats');
            if (performanceStats) {
                performanceStats.textContent = `FPS: ${currentFps} | 处理时间: ${frameProcessingTime.toFixed(1)}ms`;
            }
        }

        // 根据锁定比例调整尺寸
        if (isRatioLocked) {
            customHeight = (customWidth / videoRatioWidth) * videoRatioHeight;
        }

        // 计算显示尺寸
        const displayWidth = customWidth && customWidth > 0 ? customWidth : videoElement.videoWidth;
        const displayHeight = customHeight && customHeight > 0 ? customHeight : videoElement.videoHeight;

        // 计算渲染尺寸（限制最大分辨率）
        let renderWidth = displayWidth;
        let renderHeight = displayHeight;
        
        // 如果任一维度超过最大分辨率，则进行等比例缩放
        if (renderWidth > maxCanvasResolution || renderHeight > maxCanvasResolution) {
            const scaleFactor = maxCanvasResolution / Math.max(renderWidth, renderHeight);
            renderWidth = Math.floor(renderWidth * scaleFactor);
            renderHeight = Math.floor(renderHeight * scaleFactor);
        }

        // 更新canvas尺寸
        const canvas = elements.canvas;
        canvas.width = renderWidth;
        canvas.height = renderHeight;
        canvas.style.width = displayWidth + 'px';
        canvas.style.height = displayHeight + 'px';
        
        // 首帧时检测背景颜色
        if (isFirstFrame) {
            // 创建临时Canvas来分析视频帧
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = canvas.width;
            tempCanvas.height = canvas.height;
            const tempCtx = tempCanvas.getContext('2d');
            
            // 在临时Canvas上绘制第一帧
            tempCtx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
            const imageData = tempCtx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;

            // 原有的颜色统计逻辑保持不变
            const colorCount = {};
            let maxCount = 0;
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                const colorKey = `${r}-${g}-${b}`;
                if (!colorCount[colorKey]) {
                    colorCount[colorKey] = 0;
                }
                colorCount[colorKey]++;
                if (colorCount[colorKey] > maxCount) {
                    maxCount = colorCount[colorKey];
                    bgColorRGB = { r, g, b };
                }
            }
            
            console.log('检测到背景色RGB:', bgColorRGB);
            isFirstFrame = false;
        }

        // 使用WebGL进行绿幕处理
        if (gl && program && bgColorRGB) {
            // 视口设置为canvas尺寸
            gl.viewport(0, 0, renderWidth, renderHeight);
            
            // 设置视频纹理
            gl.bindTexture(gl.TEXTURE_2D, videoTexture); 
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoElement);
            
            // 设置着色器变量
            const positionLocation = gl.getAttribLocation(program, "a_position");
            const texCoordLocation = gl.getAttribLocation(program, "a_texCoord");
            
            // 设置位置属性
            gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
            gl.enableVertexAttribArray(positionLocation);
            gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
            
            // 设置纹理坐标属性
            gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
            gl.enableVertexAttribArray(texCoordLocation);
            gl.vertexAttribPointer(texCoordLocation, 2, gl.FLOAT, false, 0, 0);
            
            // 设置uniform变量
            const imageLocation = gl.getUniformLocation(program, "u_image");
            const bgColorLocation = gl.getUniformLocation(program, "u_bgColor");
            const toleranceLocation = gl.getUniformLocation(program, "u_tolerance");
            const antiAliasingLocation = gl.getUniformLocation(program, "u_antiAliasing");
            
            gl.uniform1i(imageLocation, 0); // 纹理单元0
            gl.uniform3f(bgColorLocation, bgColorRGB.r/255, bgColorRGB.g/255, bgColorRGB.b/255);
            gl.uniform1f(toleranceLocation, tolerance);
            gl.uniform1f(antiAliasingLocation, antiAliasingStrength);
            
            // 绘制
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }

        // 计算处理时间
        frameProcessingTime = performance.now() - startTime;

        // 继续绘制下一帧
        animationFrameId = requestAnimationFrame(drawFrame);
    }

    // 资源清理函数，在页面卸载前执行
    function cleanupDHConnectResources(options = {}) {
        console.log('执行资源清理...');
        const { saveSessionData = false } = options;

        // 保存会话数据（如果需要）
        if (saveSessionData) { 
            try {
                const sessionData = {
                    sessionId: document.getElementById('sessionid').value,
                    timestamp: new Date().toISOString(),
                    messages: []
                };

                // 获取聊天内容
                const chatContent = document.getElementById('chat-content');
                if (chatContent) {
                    // 保存聊天记录
                    const chatItems = chatContent.querySelectorAll('.chat-item');
                    chatItems.forEach(item => {
                        const isSender = item.classList.contains('sender');
                        const messageDiv = item.querySelector('div:not(img)');
                        const message = messageDiv ? messageDiv.textContent : '';

                        sessionData.messages.push({
                            text: message,
                            isSender
                        });
                    });
                }

                // 将会话数据保存到localStorage
                localStorage.setItem('lastSessionData', JSON.stringify(sessionData));
                console.log('会话数据已保存到localStorage');
            } catch (e) {
                console.error('保存会话数据失败:', e);
            }
        }

        // 关闭WebSocket连接
        websocket.disconnectFromServer();

        // 关闭WebRTC连接
        webrtc.closeConnection(pc, elements.videoElement, elements.audioElement);

        console.log('资源清理完成');
        return true;
    }

    function clearMessageInput() {
        elements.messageInput.value = '';
    }

    // 处理消息发送逻辑
    function handleMessageSend() {
        console.log('正在处理消息发送...');
        
        // 从UI模块获取输入值
        const message = elements.messageInput.value;

        if (!message.trim()) return; // 不发送空消息
        
        if (message) {
            const interrupt = messageInterrupt;
            const type = messageType;
            const sessionId = elements.sessionId;
            
            // 添加消息到聊天窗口
            // Chat.addChatMessage(message, true, false, 'text');
            
            // 检查是否是控制音乐的命令
            // const stopMusicResult = MusicPlayer.checkAndStopMusic(message, ['暂停音乐', '音乐暂停', '关闭音乐', '音乐关闭']);
            // const playMusicResult = MusicPlayer.checkAndPlayMusic(message, ['播放音乐', '音乐继续', '继续播放']);
            
            // 如果是音乐控制命令，则不发送到对话系统
            // if (stopMusicResult || playMusicResult) {
            //     console.log('检测到音乐控制命令，仅处理音乐控制，不发送到对话系统');
            //     return;
            // }
            
            // 发送消息到后端
            sendMessageToServer(message, type, sessionId, interrupt);
        }
    }

    // 发送消息到后端
    async function sendMessageToServer(message, type, sessionId, interrupt) {
        const data = await request.httpPost('/human', {
            text: message,
            type: type,
            sessionid: sessionId,
            interrupt: interrupt
        });

        console.log('后端响应:', data);
        // 清空输入框
        clearMessageInput();

        return data; // 返回响应数据，供调用者使用
    }

    async function getConfigFromServer(sessionId) {
        const data = await request.httpPost('/get_config', {
            sessionid: sessionId,
        });

        console.log('后端响应:', data);

        // 这里其实可以处理一下data.code

        // 清空输入框
        return data.data; // 返回响应数据，供调用者使用
    }

    async function getDHPersonaText() {
        personaText = await getConfigFromServer(elements.sessionId);
        elements.configSelect.value = personaText;
    }

    // UI 工具方法
    /**
     * 添加拖动事件处理
     * @param {HTMLElement} element - 需要拖动的DOM元素主体
     * @param {HTMLElement} dragHandle - 触发拖动的把手元素(如果为null，则使用element本身)
     * @param {Object|number} offsetXVar - X偏移量变量
     * @param {Object|number} offsetYVar - Y偏移量变量
     * @param {boolean} checkBoundary - 是否检查边界
     * @param {string} draggableClass - 可拖动时添加到把手的CSS类
     * @param {string} draggingClass - 拖动时添加到把手的CSS类
     * @returns {Function} 清理函数，用于移除事件监听器
     */
    function addDraggingEventHandle(element, dragHandle, offsetXVar, offsetYVar, checkBoundary = true, draggableClass = 'draggable', draggingClass = 'dragging', isDraggableFn = () => true) {
        // 检查输入参数
        if (!element) {
            console.error("拖动处理函数缺少必要参数");
            return false;
        }
        
        // 如果没有提供拖动把手，则使用元素本身
        dragHandle = dragHandle || element;
        
        // 拖动状态标记
        let isDragging = false;
        let dragRequestId = null;
        
        // 初始应用样式
        if (draggableClass && typeof isDraggableFn === 'function' && isDraggableFn()) {
            dragHandle.classList.add(draggableClass);
        }
        
        // 重置拖动状态的辅助函数
        const resetDraggingState = function() {
            isDragging = false;
            
            // 恢复把手样式
            if (draggingClass) {
                dragHandle.classList.remove(draggingClass);
            }
            
            if (draggableClass) {
                dragHandle.classList.add(draggableClass);
            }
            
            if (dragRequestId) {
                cancelAnimationFrame(dragRequestId);
                dragRequestId = null;
            }
        };
        
        // 鼠标按下事件处理
        const handleMouseDown = function(e) {
            if (typeof isDraggableFn === 'function' && !isDraggableFn()) return;
            isDragging = true;
            
            // 添加拖动状态类到把手
            if (draggingClass) {
                if (draggableClass) dragHandle.classList.remove(draggableClass);
                dragHandle.classList.add(draggingClass);
            }
            
            // 计算鼠标点击位置与拖动把手左上角的偏移
            const rect = dragHandle.getBoundingClientRect();
            offsetXVar = e.clientX - rect.left;
            offsetYVar = e.clientY - rect.top;
            
            // 防止拖动时选择其他元素
            e.preventDefault();
        };
        
        // 鼠标移动事件处理
        const handleMouseMove = function(e) {
            if (isDragging) {
                if (!dragRequestId) {
                    dragRequestId = requestAnimationFrame(() => {
                        // 获取窗口尺寸
                        const windowWidth = window.innerWidth;
                        const windowHeight = window.innerHeight;
                        
                        // 获取元素主体尺寸（用于边界检查）
                        const elementRect = element.getBoundingClientRect();
                        const elementWidth = elementRect.width;
                        const elementHeight = elementRect.height;
                        
                        // 获取拖动把手相对于元素主体的位置差异
                        const handleRect = dragHandle.getBoundingClientRect();
                        const handleOffsetLeft = handleRect.left - elementRect.left;
                        const handleOffsetTop = handleRect.top - elementRect.top;
                        
                        // 计算新位置（考虑把手和主体的相对位置）
                        let left = e.clientX - offsetXVar - handleOffsetLeft;
                        let top = e.clientY - offsetYVar - handleOffsetTop;
                        
                        // 如果需要边界检查（针对整个元素主体）
                        if (checkBoundary) {
                            // 左边界检查
                            left = Math.max(left, 0);
                            // 右边界检查 (确保元素完全在屏幕内)
                            left = Math.min(left, windowWidth - elementWidth);
                            // 上边界检查
                            top = Math.max(top, 0);
                            // 下边界检查 (确保元素完全在屏幕内)
                            top = Math.min(top, windowHeight - elementHeight);
                        }
                        
                        // 设置元素主体位置
                        element.style.left = left + "px";
                        element.style.top = top + "px";
                        e.stopPropagation(); // 阻止事件冒泡
                        
                        dragRequestId = null;
                    });
                }
            }
        };
        
        // 鼠标释放事件处理
        const handleMouseUp = function() {
            if (isDragging) {
                resetDraggingState();
            }
        };
        
        // 触摸事件处理函数保持类似逻辑，不再重复
        const handleTouchStart = function(e) {
            if (typeof isDraggableFn === 'function' && !isDraggableFn()) return; // 阻止拖动
            if (e.touches.length === 1) {
                isDragging = true;
                
                // 添加拖动状态类到把手
                if (draggingClass) {
                    if (draggableClass) dragHandle.classList.remove(draggableClass);
                    dragHandle.classList.add(draggingClass);
                }
                
                // 计算触摸点与拖动把手左上角的偏移
                const touch = e.touches[0];
                const rect = dragHandle.getBoundingClientRect();
                offsetXVar = touch.clientX - rect.left;
                offsetYVar = touch.clientY - rect.top;
                
                // 防止触摸时的页面滚动
                e.preventDefault();
            }
        };
        
        const handleTouchMove = function(e) {
            if (isDragging && e.touches.length === 1) {
                const touch = e.touches[0];
                
                if (!dragRequestId) {
                    dragRequestId = requestAnimationFrame(() => {
                        // 获取窗口尺寸
                        const windowWidth = window.innerWidth;
                        const windowHeight = window.innerHeight;
                        
                        // 获取元素主体尺寸（用于边界检查）
                        const elementRect = element.getBoundingClientRect();
                        const elementWidth = elementRect.width;
                        const elementHeight = elementRect.height;
                        
                        // 获取拖动把手相对于元素主体的位置差异
                        const handleRect = dragHandle.getBoundingClientRect();
                        const handleOffsetLeft = handleRect.left - elementRect.left;
                        const handleOffsetTop = handleRect.top - elementRect.top;
                        
                        // 计算新位置（考虑把手和主体的相对位置）
                        let left = touch.clientX - offsetXVar - handleOffsetLeft;
                        let top = touch.clientY - offsetYVar - handleOffsetTop;
                        
                        // 如果需要边界检查（针对整个元素主体）
                        if (checkBoundary) {
                            // 左边界检查
                            left = Math.max(left, 0);
                            // 右边界检查 (确保元素完全在屏幕内)
                            left = Math.min(left, windowWidth - elementWidth);
                            // 上边界检查
                            top = Math.max(top, 0);
                            // 下边界检查 (确保元素完全在屏幕内)
                            top = Math.min(top, windowHeight - elementHeight);
                        }
                        
                        // 设置元素主体位置
                        element.style.left = left + "px";
                        element.style.top = top + "px";
                        
                        dragRequestId = null;
                    });
                }
                
                // 阻止页面滚动等默认行为
                e.preventDefault();
            }
        };
        
        const handleTouchEnd = handleMouseUp;
        
        // 绑定事件
        dragHandle.addEventListener("mousedown", handleMouseDown);
        document.addEventListener("mousemove", handleMouseMove);
        document.addEventListener("mouseup", handleMouseUp);
        dragHandle.addEventListener("touchstart", handleTouchStart);
        document.addEventListener("touchmove", handleTouchMove);
        document.addEventListener("touchend", handleTouchEnd);
        
        // 返回清理函数
        return function cleanup() {
            // 移除样式
            if (draggableClass) dragHandle.classList.remove(draggableClass);
            if (draggingClass) dragHandle.classList.remove(draggingClass);
            
            // 移除事件监听器
            dragHandle.removeEventListener("mousedown", handleMouseDown);
            document.removeEventListener("mousemove", handleMouseMove);
            document.removeEventListener("mouseup", handleMouseUp);
            dragHandle.removeEventListener("touchstart", handleTouchStart);
            document.removeEventListener("touchmove", handleTouchMove);
            document.removeEventListener("touchend", handleTouchEnd);
        };
    }

    function eventWheelHandle(e, element, scaleFactorSpeed = 0.1, isDraggable) {
        // 检查输入参数
        if (!element) {
            console.error("拖动处理函数缺少必要参数");
            return false;
        }
        
        const scaleFactor = scaleFactorSpeed; // 缩放比例/速度

        console.log('isDraggable', isDraggable);

        if (isDraggable) {
            
            // 获取当前画布位置和尺寸
            let currentWidth = parseInt(element.style.width) || initialWidth;
            let currentHeight = parseInt(element.style.height) || initialHeight;
            let currentLeft = parseInt(element.style.left) || 0;
            let currentTop = parseInt(element.style.top) || 0;
            
            // 计算画布中心点坐标（相对于父容器）
            const centerX = currentLeft + currentWidth / 2;
            const centerY = currentTop + currentHeight / 2;
            
            // 计算新尺寸
            let newWidth, newHeight;
            if (e.deltaY < 0) { // 滚轮向上滚动 - 放大
                newWidth = Math.round(currentWidth * (1 + scaleFactor));
                if (isRatioLocked) {
                    // 使用原始比例
                    newHeight = Math.round(newWidth / aspectRatio);
                } else if (customRatioLocked) {
                    // 使用自定义比例
                    newHeight = Math.round(newWidth / customAspectRatio);
                } else {
                    // 未锁定比例但仍保持当前比例进行缩放
                    const currentRatio = currentHeight > 0 ? currentWidth / currentHeight : aspectRatio;
                    newHeight = Math.round(newWidth / (isFinite(currentRatio) ? currentRatio : aspectRatio));
                }
            } else { // 滚轮向下滚动 - 缩小
                newWidth = Math.round(currentWidth * (1 - scaleFactor));
                if (isRatioLocked) {
                    // 使用原始比例
                    newHeight = Math.round(newWidth / aspectRatio);
                } else if (customRatioLocked) {
                    // 使用自定义比例
                    newHeight = Math.round(newWidth / customAspectRatio);
                } else {
                    // 未锁定比例但仍保持当前比例进行缩放
                    const currentRatio = currentHeight > 0 ? currentWidth / currentHeight : aspectRatio;
                    newHeight = Math.round(newWidth / (isFinite(currentRatio) ? currentRatio : aspectRatio));
                }
            }
            
            // 计算新的左上角坐标，以保持中心点不变
            const newLeft = Math.round(centerX - newWidth / 2);
            const newTop = Math.round(centerY - newHeight / 2);
            
            // 更新画布显示尺寸和位置
            element.style.width = newWidth + 'px';
            element.style.height = newHeight + 'px';
            element.style.left = newLeft + 'px';
            element.style.top = newTop + 'px';
            
            // 计算渲染尺寸（限制最大分辨率）
            let renderWidth = newWidth;
            let renderHeight = newHeight;
            
            // 如果任一维度超过最大分辨率，则进行等比例缩放
            if (renderWidth > maxCanvasResolution || renderHeight > maxCanvasResolution) {
                const scaleFactor = maxCanvasResolution / Math.max(renderWidth, renderHeight);
                renderWidth = Math.floor(renderWidth * scaleFactor);
                renderHeight = Math.floor(renderHeight * scaleFactor);
                console.log(`Canvas渲染分辨率已限制: ${renderWidth}x${renderHeight}，显示尺寸: ${newWidth}x${newHeight}`);
            }
            
            // 更新canvas实际绘图尺寸，但不超过最大分辨率
            element.width = renderWidth;
            element.height = renderHeight;
            
            // 新增：更新全局变量，确保drawFrame函数使用新尺寸
            customWidth = newWidth;
            customHeight = newHeight;
            
            // 更新滑块值和显示内容
            const customWidthSlider = document.getElementById('customWidthSlider');
            const customWidthValue = document.getElementById('customWidthValue');
            const customHeightSlider = document.getElementById('customHeightSlider');
            const customHeightValue = document.getElementById('customHeightValue');
            
            customWidthSlider.value = newWidth;
            customWidthValue.value = newWidth;
            customHeightSlider.value = newHeight;
            customHeightValue.value = newHeight;
            
            // 更新位置滑块
            elements.xOffsetSlider.value = newLeft;
            elements.xOffsetValue.value = newLeft;
            elements.yOffsetSlider.value = newTop;
            elements.yOffsetValue.value = newTop;
        }
    }

    // 数字人基础板块初始化方法
    function initializeDHModules() {
        initializeDHVariables();
        addSystemEventListener();
        initializeUI();
    }

    function initializeDHVariables() {
        console.log("数字人变量初始化");
        // 变量初始化逻辑
        canvas = elements.canvas;
        // gl = canvas.getContext('2d');
        videoElement = elements.videoElement;
        messageText = elements.messageInput.value;
        messageInterrupt = elements.interruptToggle.checked;
        messageType = elements.messageTypeSelect.value;
    }

    // 数字人基础板块控件事件绑定方法
    function addSystemEventListener() {
        
        // 添加点击事件使页面获得焦点
        document.addEventListener('click', function() {
            if (document.activeElement.tagName !== 'INPUT' && 
                document.activeElement.tagName !== 'TEXTAREA' &&
                document.activeElement.tagName !== 'SELECT') {
                document.body.focus();
            }
        });
        // 页面加载时设置焦点
        window.addEventListener('load', function() {
            document.body.tabIndex = -1;
            document.body.focus();
            console.log('页面已获得焦点');
        });
        document.addEventListener('keydown', function(e) {
            console.log('键盘按下事件触发:', e.code); // 添加调试信息
            if (e.code === 'Space') {
                if (isAltPressed) {
                    // 如果Alt键已经激活，则不激活空格键功能
                    return;
                }
                if (isSpacePressed) {
                    return;
                }
                isSpacePressed = true;
                console.log('空格键激活');
                elements.canvas.classList.add('draggable');
                elements.windowStatusElement.textContent = '当前模式：数字人调整 - 鼠标可拖动数字人位置和滚轮缩放';
                elements.windowStatusElement.style.color = 'var(--primary-color)';
            } 
            if (e.key === 'Alt') {
                if (isSpacePressed) {
                    // 如果空格键已经激活，则不激活Alt键功能
                    return;
                }
                if (isAltPressed) {
                    return;
                }
                isAltPressed = true; 
                console.log('Alt键激活');
                elements.windowStatusElement.textContent = '当前模式：背景调整 - 鼠标  可拖动背景位置和滚轮缩放';
                elements.windowStatusElement.style.color = 'var(--secondary-color)';
                // 阻止浏览器默认行为（如菜单显示）
                e.preventDefault();
            }
        });
        document.addEventListener('keyup', function(e) {
            console.log('键盘释放事件触发:', e.code); // 添加调试信息
            if (e.code === 'Space') {
                isSpacePressed = false;
                elements.canvas.classList.remove('draggable');
                elements.windowStatusElement.textContent = '按住「空格键」可调整数字人，按「Alt」键可调整背景';
                elements.windowStatusElement.style.color = 'var(--text-secondary)';
            }
            if (e.key === 'Alt') {
                isAltPressed = false;
                isDraggingBg = false;
                elements.windowStatusElement.textContent = '按住「空格键」可调整数字人，按「Alt」键可调整背景';
                elements.windowStatusElement.style.color = 'var(--text-secondary)';
            }
        });

        // 数字人 canvas 鼠标事件处理
        // elements.canvas.addEventListener('mousedown', function(e) {
        //     if (isSpacePressed) {
        //         isDragging = true;

        //         // 添加拖动状态类，抓手状态
        //         elements.canvas.classList.remove('draggable');
        //         elements.canvas.classList.add('dragging');

        //         // 计算鼠标点击位置与Canvas左上角的偏移
        //         const rect = elements.canvas.getBoundingClientRect();
        //         offsetX = e.clientX - rect.left;
        //         offsetY = e.clientY - rect.top;

        //         // 防止拖动时选择其他元素
        //         e.preventDefault();
        //     }
        // });

        // // 数字人 canvas 鼠标事件处理
        // document.addEventListener('mousemove', function(e) {
        //     if (isDragging) {
        //         if (!requestId) {

        //             // 添加拖动状态类，抓手状态
        //             elements.canvas.classList.add('dragging');

        //             requestId = animationFrameId = requestAnimationFrame(() => {
        //                 const mediaDiv = elements.mediaElement;
        //                 const mediaDivRect = mediaDiv.getBoundingClientRect();
        //                 const left = e.clientX - mediaDivRect.left - offsetX;
        //                 const top = e.clientY - mediaDivRect.top - offsetY;

        //                 elements.canvas.style.left = left + 'px';
        //                 elements.canvas.style.top = top + 'px';

        //                 elements.xOffsetSlider.value = left;
        //                 elements.xOffsetValue.value = left;
        //                 elements.yOffsetSlider.value = top;
        //                 elements.yOffsetValue.value = top;

        //                 requestId = null;
        //             });
        //         }
        //     }
        // });

        // // 数字人 canvas 鼠标事件处理
        // document.addEventListener('mouseup', function() {
        //     isDragging = false;
        //     // 移除拖动状态类
        //     elements.canvas.classList.remove('dragging');
        //     if (requestId) {
        //         cancelAnimationFrame(requestId);
        //         requestId = null;
        //     }
        // });

        document.addEventListener('wheel', (e) => eventWheelHandle(e, elements.canvas, 0.1, isSpacePressed));

        // 设置模态框的显示逻辑 
        elements.settingsButton.addEventListener('click', function() {
            elements.settingsModal.style.display = 'block';
        });

        // 设置模态框的关闭逻辑
        elements.closeModalButton.addEventListener('click', function() {
            elements.settingsModal.style.display = 'none';
            // modalOverlay.style.display = 'none';
        });

        // 为关闭按钮添加触摸事件支持
        elements.closeModalButton.addEventListener('touchend', function(e) {
            e.preventDefault(); // 防止触摸事件被解释为点击
            elements.settingsModal.style.display = 'none';
        });

        // 设置模态框的头的拖动逻辑f
        // elements.dragHandle.addEventListener('mousedown', function(e) {
        //     isDraggingModal = true;
            
        //     // 添加拖动状态类，抓手状态
        //     elements.settingsModal.classList.add('dragging');
        //     // 计算鼠标点击位置与面板左上角的偏移
        //     const rect = elements.settingsModal.getBoundingClientRect();
        //     offsetXModal = e.clientX - rect.left;
        //     offsetYModal = e.clientY - rect.top;
            
        //     // 防止拖动时选择其他元素
        //     e.preventDefault();
        // });
        // // 设置的拖动逻辑处理
        // document.addEventListener('mousemove', function(e) {
        //     if (isDraggingModal) {
        //         if (!requestId) {
        //             elements.settingsModal.classList.add('dragging');
        //             requestId = animationFrameId = requestAnimationFrame(() => {
        //                 // 获取窗口尺寸
        //                 const windowWidth = window.innerWidth;
        //                 const windowHeight = window.innerHeight;
                        
        //                 // 获取模态框尺寸
        //                 const modalRect = elements.settingsModal.getBoundingClientRect();
        //                 const modalWidth = modalRect.width;
        //                 const modalHeight = modalRect.height;
                        
        //                 // 计算新位置
        //                 let left = e.clientX - offsetXModal;
        //                 let top = e.clientY - offsetYModal;
                        
        //                 // 限制位置，防止移出屏幕
        //                 // 左边界检查
        //                 left = Math.max(left, 0);
        //                 // 右边界检查 (确保至少模态框的80%在屏幕内)
        //                 left = Math.min(left, windowWidth - modalWidth);
        //                 // 上边界检查
        //                 top = Math.max(top, 0);
        //                 // 下边界检查 (确保至少模态框的标题栏在屏幕内，约50px)
        //                 top = Math.min(top, windowHeight - modalHeight);

        //                 // 设置面板位置
        //                 elements.settingsModal.style.left = left + 'px';
        //                 elements.settingsModal.style.top = top + 'px';
        //                 e.stopPropagation(); // 阻止事件冒泡

        //                 requestId = null;
        //             });
        //         }
        //     }
        // });
        // document.addEventListener('mouseup', function() {
        //     isDraggingModal = false;
        //     elements.settingsModal.classList.remove('dragging');
        // });
        // // 触摸事件处理（移动设备）
        // elements.dragHandle.addEventListener('touchstart', function(e) {
        //     if (e.touches.length === 1) {
        //         isDraggingModal = true;

        //         const touch = e.touches[0];
        //         const rect = elements.settingsModal.getBoundingClientRect();
        //         offsetXModal = touch.clientX - rect.left;
        //         offsetYModal = touch.clientY - rect.top;

        //         // 阻止默认行为
        //         e.preventDefault();
        //     }
        // });
        // document.addEventListener('touchmove', function(e) {
        //     if (isDraggingModal && e.touches.length === 1) {
        //         const touch = e.touches[0];
        //         const left = touch.clientX - offsetXModal;
        //         const top = touch.clientY - offsetYModal;  // 修正为使用offsetYModal

        //         elements.settingsModal.style.left = left + 'px';
        //         elements.settingsModal.style.top = top + 'px';

        //         e.preventDefault();
        //     }
        // });
        // document.addEventListener('touchend', function() {
        //     isDraggingModal = false;
        // });
        
        // 初始化页面时设置当前活动标签页的类
        
        // 设置模态框的头的拖动封装逻辑
        addDraggingEventHandle(elements.settingsModal, elements.dragHandle, offsetXModal, offsetYModal, true, 'draggable', 'dragging');

        addDraggingEventHandle(elements.canvas, elements.canvas, 0, 0, false, 'draggable', 'dragging', () => isSpacePressed);

        elements.tabButtons.forEach(button => { 
            button.addEventListener('click', function() {
                const tabId = button.getAttribute('data-tab');
                
                // 移除所有标签页相关的类
                elements.tabButtons.forEach(btn => btn.classList.remove('active'));
                elements.tabContents.forEach(content => content.classList.remove('active'));

                // 添加active类到当前标签和内容
                button.classList.add('active');
                document.getElementById(tabId).classList.add('active');
                
                // 重置按钮透明度，待解
                // resetOpacity();
            });
        });


        // 纯 ui 逻辑部分结束
          

        // 启动按钮
        elements.startButton.addEventListener('click', start);

        // 停止按钮
        elements.stopButton.addEventListener('click', stop);
        // 连接WebSocket按钮
        elements.connectWSButton.addEventListener('click', websocket.connectOCServer);
        // 断开远控链接按钮
        elements.disconWsButton.addEventListener('click', websocket.disconnectOCServer);
        // 聊天表单提交处理
        // const echoForm = document.getElementById('echo-form');
        // const sendButton = echoForm ? echoForm.querySelector('button[type="button"]') : null;
        // 为聊天框输入人添加输入监听，将输入文本存入变量
        elements.messageInput.addEventListener('input', function(e) {
            messageText = this.value;
            // console.log("messageText: ", messageText);
        });

        elements.interruptToggle.addEventListener('change', function() {
            messageInterrupt = this.checked;

            // 消息打断切换日志打印
            if (messageInterrupt) {
                console.log("数字人对话打断已设置");
            } else {
                console.log("数字人对话打断已取消");
            }
        });

        elements.messageTypeSelect.addEventListener('change', function() {
            console.log("消息类型已切换为:", this.value);
            messageType = this.value;
        })

        elements.configSelect.addEventListener('input', function() {
            // console.log("人设控制输入：", this.value);
            personaText = this.value;
        });

        // 同时为表单和发送按钮添加事件处理
        // 保留表单提交事件处理，以便回车键可以提交
        elements.echoForm.addEventListener('submit', function(e) {
            e.preventDefault(); // 阻止默认提交行为
            handleMessageSend();
        });

        // 为发送按钮添加点击事件
        elements.sendMessageButton.addEventListener('click', function(e) {
            e.preventDefault();
            handleMessageSend();
        });

        // 添加最大分辨率滑块事件监听
        if (elements.maxResolutionSlider && elements.maxResolutionValue) {
            // 初始化显示当前值
            elements.maxResolutionValue.value = maxCanvasResolution;
            elements.maxResolutionSlider.value = maxCanvasResolution;
            
            // 添加事件监听
            elements.maxResolutionSlider.addEventListener('input', function() {
                const newValue = parseInt(this.value);
                maxCanvasResolution = newValue;
                elements.maxResolutionValue.value = newValue;
                console.log("Canvas最大分辨率已设置为:", maxCanvasResolution);
            });
            
            elements.maxResolutionValue.addEventListener('change', function() {
                const newValue = parseInt(this.value);
                if (!isNaN(newValue) && newValue > 0) {
                    maxCanvasResolution = newValue;
                    elements.maxResolutionSlider.value = newValue;
                    console.log("Canvas最大分辨率已设置为:", maxCanvasResolution);
                }
            });
        }

        // 初始化 WebGL
        elements.useWebGL.addEventListener('change', function() {
            // 如果关闭WebGL，在下一帧重新初始化绘制逻辑
            if (!this.checked && gl) {
                // 清理WebGL资源
                if (videoTexture) gl.deleteTexture(videoTexture);
                if (positionBuffer) gl.deleteBuffer(positionBuffer);
                if (texCoordBuffer) gl.deleteBuffer(texCoordBuffer);
                if (program) gl.deleteProgram(program);
                gl = null;
            } else if (this.checked && !gl && videoElement) {
                // 重新初始化WebGL
                initWebGL();
            }
        });

        // 添加对性能监控开关的事件监听
        const performanceMonitorSwitch = document.getElementById('showPerformanceStats');
        if (performanceMonitorSwitch) {
            performanceMonitorSwitch.addEventListener('change', function() {
                const performanceStats = document.getElementById('performance-stats');
                if (performanceStats) {
                    // 使用classList来添加/移除.visible类
                    if (this.checked) {
                        performanceStats.classList.add('visible');
                    } else {
                        performanceStats.classList.remove('visible');
                    }
                }
                
                // 更新开关状态显示文本
                const switchValueElement = this.parentElement.nextElementSibling;
                if (switchValueElement && switchValueElement.classList.contains('switch-value')) {
                    switchValueElement.textContent = this.checked ? '开启' : '关闭';
                }
            });
            
            // 初始化性能监控状态
            const performanceStats = document.getElementById('performance-stats');
            if (performanceStats) {
                if (performanceMonitorSwitch.checked) {
                    performanceStats.classList.add('visible');
                } else {
                    performanceStats.classList.remove('visible');
                }
            }
        }
    }

    function initializeUI() {
        // 初始化页面时设置当前活动标签页的类
        const tabId = elements.activeTabButton.getAttribute('data-tab');
        document.body.classList.add(`${tabId}-active`);
        
        // 初始化性能监控组件
        frameCount = 0;
        lastFpsUpdateTime = performance.now();
        
        // 检查性能监控开关状态
        const performanceMonitorSwitch = document.getElementById('showPerformanceStats');
        const performanceStats = document.getElementById('performance-stats');
        
        if (performanceStats && performanceMonitorSwitch) {
            // 根据开关状态设置是否显示
            if (performanceMonitorSwitch.checked) {
                performanceStats.classList.add('visible');
            } else {
                performanceStats.classList.remove('visible');
            }
        }
    }

    /**
     * 设置Canvas尺寸（根据视频比例或默认值）
     */
    function setupCanvasSize(defaultWidth = 500, defaultHeight = 900) {
        // 从elements对象获取DOM元素
        const canvas = elements.canvas;

        // 获取DOM元素引用
        const customWidthSlider = elements.customWidthSlider;
        const customWidthValue = elements.customWidthValue;
        const customHeightSlider = elements.customHeightSlider;
        const customHeightValue = elements.customHeightValue;

        // 如果canvas尺寸未设置，初始化尺寸
        if (!canvas.style.width || !canvas.style.height) {
            let width = defaultWidth, height = defaultHeight;

            // 使用视频原始比例或默认值
            if (typeof videoRatioWidth === 'number' && typeof videoRatioHeight === 'number' &&
                videoRatioWidth > 0 && videoRatioHeight > 0) {
                console.log("使用视频原始比例:", videoRatioWidth, videoRatioHeight);

                if (videoRatioHeight > 1000) {
                    const scale = 1000 / videoRatioHeight;
                    height = 1000;
                    width = Math.round(videoRatioWidth * scale);
                } else {
                    width = videoRatioWidth;
                    height = videoRatioHeight;
                }
            } else {
                console.log("使用默认尺寸:", defaultWidth, "x", defaultHeight);
            }

            // 使用计算后的宽高设置canvas
            canvas.style.width = width + 'px';
            canvas.style.height = height + 'px';

            // 更新全局变量
            customWidth = width;
            customHeight = height;

            console.log("设置canvas初始尺寸:", width, "x", height);

            // 更新控件
            if (customWidthSlider && customWidthValue) {
                customWidthSlider.value = width;
                customWidthValue.value = width;
            }

            if (customHeightSlider && customHeightValue) {
                customHeightSlider.value = height;
                customHeightValue.value = height;
            }
        }

        return { width: parseInt(canvas.style.width), height: parseInt(canvas.style.height) };
    }

    /**
     * 计算并设置Canvas居中位置
     */
    function centerCanvasInContainer() {
        // 从elements对象获取DOM元素
        const canvas = elements.canvas;
        const mediaElement = elements.mediaElement;

        // 获取DOM元素引用
        const xOffsetSlider = elements.xOffsetSlider;
        const xOffsetValue = elements.xOffsetValue;
        const yOffsetSlider = elements.yOffsetSlider;
        const yOffsetValue = elements.yOffsetValue;

        // 获取canvas当前尺寸
        const canvasWidth = parseInt(canvas.style.width);
        const canvasHeight = parseInt(canvas.style.height);

        // 获取容器尺寸和位置
        const mediaDivRect = mediaElement.getBoundingClientRect();

        // 计算居中位置
        const centerX = Math.round((mediaDivRect.width - canvasWidth) / 2);
        const centerY = Math.round((mediaDivRect.height - canvasHeight) / 2);

        
        console.log("mediaDivRect.width:",mediaDivRect.width);
        console.log("mediaDivRect.height:",mediaDivRect.height);
        
        console.log("canvasWidth:",canvasWidth);
        console.log("canvasHeight:",canvasHeight);

        console.log("centerX:",centerX);
        console.log("centerY:",centerY);
        

        // 设置canvas位置
        canvas.style.left = centerX + 'px';
        canvas.style.top = centerY + 'px';

        // 更新位置滑块
        if (xOffsetSlider && xOffsetValue) {
            xOffsetSlider.value = centerX;
            xOffsetValue.value = centerX;
        }

        if (yOffsetSlider && yOffsetValue) {
            yOffsetSlider.value = centerY;
            yOffsetValue.value = centerY;
        }

        // 更新xOffset和yOffset变量
        xOffset = centerX;
        yOffset = centerY;

        return { x: centerX, y: centerY };
    }

    /**
     * 当窗口大小改变时，确保设置需要的元素保持在视口内
     */
    function windowResizeHandler(element, baseNewLeft, baseNewTop) {
        
        // 如果模态框未显示，则不处理
        if (element.style.display === 'none') return;
        
        const modalRect = element.getBoundingClientRect();
        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;
        
        // 获取模态框的当前位置和大小
        const modalWidth = modalRect.width;
        const modalHeight = modalRect.height;
        
        // 检查模态框是否在视口外，或部分在视口外
        const isOutsideLeft = modalRect.left < 0;
        const isOutsideRight = modalRect.right > windowWidth;
        const isOutsideTop = modalRect.top < 0;
        const isOutsideBottom = modalRect.bottom > windowHeight;
        
        
        let newLeft = baseNewLeft;

        let newTop = baseNewTop;
        

        if (isOutsideLeft) {
            newLeft = baseNewLeft;
            element.style.left = newLeft + 'px';
        }

        if (isOutsideRight) {
            newLeft = windowWidth - modalWidth - baseNewLeft;
            element.style.left = newLeft + 'px';
        }

        if (isOutsideTop) {
            newTop = baseNewTop;
            element.style.top = newTop + 'px';
        }

        if (isOutsideBottom) {
            newTop = windowHeight - modalHeight - baseNewTop;
            element.style.top = newTop + 'px';
        }
        
        // 如果模态框比窗口还大，则优先显示上部和左部
        if (modalWidth > windowWidth) {
            newLeft = baseNewLeft;
            element.style.left = newLeft + 'px';
        }
        
        if (modalHeight > windowHeight) {
            newTop = baseNewTop;
            element.style.top = newTop + 'px';
        }
        
        // 计算新位置（保留原来的位置，除非超出边界）
        // let newLeft = isOutsideLeft || isOutsideRight ? 20 : modalRect.left;
        
        // let newTop = isOutsideTop || isOutsideBottom ? 20 : modalRect.top;
        
        
        // 更新模态框位置（使用left/top定位，避免与right/bottom冲突）
        // settingModal.style.left = newLeft + 'px';
        // settingModal.style.top = newTop + 'px';
        
        // 清除可能冲突的right/bottom样式
        element.style.right = 'auto';
        element.style.bottom = 'auto';
        
        console.log('调整设置模态框位置:', newLeft, newTop);
    }
    /**
     * 初始化Canvas尺寸和位置
     */
    function initializeCanvas(defaultWidth, defaultHeight) {
        setupCanvasSize(defaultWidth, defaultHeight);
        centerCanvasInContainer();
    }

    //#endregion 方法定义结束

    //#region 音乐板块方法定义
    function addDefaultMusic(path, name = null) {
        // 如果没有提供名称，从路径中提取
        if (!name) {
            const parts = path.split('/');
            name = parts[parts.length - 1];
        }
        
        console.log(`尝试添加预设音乐: ${name} (${path})`);
        
        // 检查播放列表中是否已存在该音乐
        if (addMusicItem) {
            // 创建音频元素加载音频
            const audio = new Audio(path);
            
            // 监听元数据加载完成事件
            audio.addEventListener('loadedmetadata', function() {
                // 创建音乐项
                const musicItem = {
                    name: name,
                    url: path,
                    fileInfo: {
                        name: name,
                        type: 'audio/mp3',
                        lastModified: new Date().getTime(),
                        size: 0
                    }
                };
                
                // 添加到播放列表
                addMusicItem(musicItem);
                console.log(`成功添加预设音乐: ${name}`);
            });
            
            // 处理加载错误
            audio.addEventListener('error', function() {
                console.error(`预设音乐加载失败: ${path}`);
            });
            
            // 加载音频
            audio.load();
        } else {
            console.log('音乐播放器尚未初始化，将在初始化后添加');
            // 添加一个DOMContentLoaded事件监听器
            document.addEventListener('DOMContentLoaded', function checkPlayer() {
                if (addMusicItem) {
                    addDefaultMusic(path, name);
                    document.removeEventListener('DOMContentLoaded', checkPlayer);
                }
            });
        }
        return true;
    };

    // 暴露全局添加音乐方法，供外部调用
    function addMusicItem(musicItem) {
        // 检查是否已经存在相同名称的音乐
        const exists = playlist.some(item => item.name === musicItem.name);
        if (exists) {
            console.log(`音乐 ${musicItem.name} 已存在于播放列表中`);
            return false;
        }
        
        // 添加到播放列表
        playlist.push(musicItem);
        
        // 更新播放列表显示
        updatePlaylistDisplay();
        
        // 保存播放列表到localStorage
        savePlaylistToStorage();
        
        console.log(`已添加音乐 ${musicItem.name} 到播放列表`);
        return true;
    };

    // 初始化播放器
    function initPlayer() {

        // 设置音量
        elements.musicPlayer.volume = elements.volumeSlider.value / 100;
        
        addMusicPlayModuleEventListener();
        
        // 不再从localStorage加载播放列表
        // loadPlaylistFromStorage();
        
        // 更新按钮图标
        updateButtonIcons();
        
        // 添加
        addDefaultMusicList();
    }

    // 更新按钮图标
    function updateButtonIcons() {
        // 上一曲按钮图标 - 优化居中
        elements.prevTrackBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="19 20 9 12 19 4 19 20"></polygon>
                <line x1="5" y1="19" x2="5" y2="5"></line>
            </svg>
        `;
        
        // 下一曲按钮图标 - 优化居中
        elements.nextTrackBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="5 4 15 12 5 20 5 4"></polygon>
                <line x1="19" y1="5" x2="19" y2="19"></line>
            </svg>
        `;
        
        // 初始化播放/暂停按钮状态
        updatePlayPauseButton();
    }

    // 保存播放列表到localStorage（仅保存文件名，不再保存路径以避免安全问题）
    function savePlaylistToStorage() {
        try {
            // 保存名称
            const playlistNames = playlist.map(track => track.name);
            localStorage.setItem('music_playlist_names', JSON.stringify(playlistNames));

            // 不再保存文件URL和详细信息
            // localStorage.setItem('music_playlist_info', JSON.stringify(playlistUrls));
        } catch (e) {
            console.error('保存播放列表失败:', e);
        }
    }

    // 处理文件选择
    function handleFileSelect(event) {
        const files = event.target.files;
        if (files.length === 0) return;
        
        // 不再检查是否有待恢复的播放列表项
        // 不再尝试匹配并恢复播放列表项
        // 直接添加所有文件到播放列表
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            if (file.type.startsWith('audio/')) {
                playlist.push({
                    name: file.name,
                    file: file,
                    url: URL.createObjectURL(file),
                    fileInfo: {
                        name: file.name,
                        type: file.type,
                        lastModified: file.lastModified,
                        size: file.size
                    }
                });
            }
        }
        
        // 更新播放列表显示
        updatePlaylistDisplay();
        
        // 保存播放列表到localStorage
        savePlaylistToStorage();
        
        // 重置文件输入，以便可以再次选择相同的文件
        elements.musicFileInput.value = '';
    }

    // 更新播放列表显示
    function updatePlaylistDisplay() {
        // 清空原始select元素
        elements.musicPlaylist.innerHTML = '';
        
        // 清空自定义列表元素
        elements.musicPlaylistUl.innerHTML = '';
        
        // 添加新选项
        if (playlist.length === 0) {
            // 如果播放列表为空，显示提示信息
            const emptyItem = document.createElement('li');
            emptyItem.className = 'playlist-empty-message';
            emptyItem.style.cssText = 'padding: 10px; text-align: center; color: var(--text-secondary);';
            emptyItem.textContent = '播放列表为空';
            elements.musicPlaylistUl.appendChild(emptyItem);
        } else {
            // 添加新选项到select和自定义列表
            playlist.forEach((track, index) => {
                // 添加到原始select (用于保持兼容性)
                const option = document.createElement('option');
                option.value = index;
                option.textContent = track.name;
                if (index === currentTrackIndex) {
                    option.selected = true;
                }
                // 如果没有文件URL，标记为待恢复
                if (!track.url) {
                    option.disabled = true;
                }
                elements.musicPlaylist.appendChild(option);
                
                // 添加到自定义列表
                const li = document.createElement('li');
                li.dataset.index = index;
                li.className = 'playlist-item';
                
                // 应用当前播放和选中状态的类
                if (index === currentTrackIndex) {
                    li.classList.add('playing');
                }
                
                if (index === selectedItemIndex) {
                    li.classList.add('selected');
                }
                
                // 如果没有文件URL，标记为待恢复
                if (!track.url) {
                    li.classList.add('pending-restore');
                }
                
                // 列表项目内容
                const nameSpan = document.createElement('span');
                nameSpan.className = 'track-name';
                nameSpan.textContent = track.name;
                li.appendChild(nameSpan);
                
                // 对于待恢复的文件，添加待恢复标记
                if (!track.url) {
                    const pendingIcon = document.createElement('span');
                    pendingIcon.className = 'pending-icon';
                    pendingIcon.innerHTML = `
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-left: 5px;">
                            <polyline points="23 4 23 10 17 10"></polyline>
                            <polyline points="1 20 1 14 7 14"></polyline>
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                        </svg>
                    `;
                    pendingIcon.title = "等待恢复文件";
                    li.appendChild(pendingIcon);
                    
                    // 待恢复的项目不能点击
                    li.style.opacity = "0.7";
                    li.style.cursor = "not-allowed";
                } else {
                    // 点击和触摸事件处理
                    function selectItem() {
                        // 更新选中状态
                        const prevSelected = elements.musicPlaylistUl.querySelector('.playlist-item.selected');
                        if (prevSelected) {
                            prevSelected.classList.remove('selected');
                        }
                        
                        li.classList.add('selected');
                        selectedItemIndex = index;
                        
                        // 同步更新select的选中项
                        elements.musicPlaylist.selectedIndex = index;
                    }
                    
                    // 鼠标点击事件
                    li.addEventListener('click', selectItem);
                    
                    // 移动端触摸事件增强
                    let touchStartTime = 0;
                    let touchTimeout = null;
                    
                    li.addEventListener('touchstart', function(e) {
                        touchStartTime = Date.now();
                        
                        // 300ms后视为长按，选择项目
                        touchTimeout = setTimeout(function() {
                            selectItem();
                            // 添加视觉反馈 - 使用active伪类的效果，无需设置样式
                        }, 300);
                    }, { passive: true });
                    
                    li.addEventListener('touchend', function(e) {
                        const touchDuration = Date.now() - touchStartTime;
                        
                        clearTimeout(touchTimeout);
                        
                        // 短按（小于300ms）且不是滚动操作，视为点击
                        if (touchDuration < 300) {
                            selectItem();
                        }
                        
                        // 双击播放：500ms内两次点击
                        if (li.dataset.lastTouch && Date.now() - li.dataset.lastTouch < 500) {
                            playTrack(index);
                            li.dataset.lastTouch = 0; // 重置，避免连续触发
                        } else {
                            li.dataset.lastTouch = Date.now();
                        }
                    });
                    
                    li.addEventListener('touchmove', function(e) {
                        // 如果是滚动操作，取消长按计时
                        clearTimeout(touchTimeout);
                    }, { passive: true });
                    
                    // 双击播放功能
                    li.addEventListener('dblclick', function() {
                        playTrack(index);
                    });
                }
                
                elements.musicPlaylistUl.appendChild(li);
            });
        }
    }

    // 播放指定曲目
    function playTrack(index) {
        if (index < 0 || index >= playlist.length) return;
        
        // 检查是否有URL可播放
        if (!playlist[index].url) {
            elements.nowPlayingInfo.textContent = `无法播放:「${playlist[index].name}」- 请先选择音乐文件恢复播放列表`;
            return;
        }
        
        currentTrackIndex = index;
        const track = playlist[index];
        
        // 设置音频源
        elements.musicPlayer.src = track.url;
        elements.musicPlayer.load();
        
        // 开始播放
        elements.musicPlayer.play()
            .then(() => {
                isPlaying = true;
                updatePlayPauseButton();
                elements.nowPlayingInfo.textContent = `正在播放: ${track.name}`;
                updatePlaylistDisplay();
                
                // 重置循环计数器
                loopCounter = 0;
            })
            .catch(error => {
                console.error('播放失败:', error);
                elements.nowPlayingInfo.textContent = `播放失败: ${error.message}`;
                isPlaying = false;
                updatePlayPauseButton();
            });
    }

    // 播放/暂停切换
    function togglePlayPause() {
        if (playlist.length === 0) return;
        
        if (currentTrackIndex === -1) {
            // 如果没有正在播放的曲目，从列表第一首开始
            playTrack(0);
        } else {
            if (isPlaying) {
                elements.musicPlayer.pause();
                isPlaying = false;
                updatePlayPauseButton();
            } else {
                elements.musicPlayer.play()
                    .then(() => {
                        isPlaying = true;
                        updatePlayPauseButton();
                    })
                    .catch(error => {
                        console.error('播放失败:', error);
                    });
            }
        }
    }

    // 更新播放/暂停按钮状态
    function updatePlayPauseButton() {
        if (isPlaying) {
            elements.playPauseBtn.innerHTML = `
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="6" y="4" width="4" height="16"></rect>
                    <rect x="14" y="4" width="4" height="16"></rect>
                </svg>
            `;
        } else {
            elements.playPauseBtn.innerHTML = `
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polygon points="5 3 19 12 5 21 5 3"></polygon>
                </svg>
            `;
        }
    }

    // 播放上一曲
    function playPreviousTrack() {
        if (playlist.length === 0) return;
        
        let index = currentTrackIndex - 1;
        if (index < 0) {
            index = playlist.length - 1; // 循环到最后一首
        }
        
        playTrack(index);
    }

    // 播放下一曲
    function playNextTrack() {
        if (playlist.length === 0) return;
        
        let index;
        const loopMode = elements.loopModeSelect.value;
        
        if (loopMode === 'random') {
            // 随机播放
            index = Math.floor(Math.random() * playlist.length);
        } else {
            // 顺序播放
            index = currentTrackIndex + 1;
            if (index >= playlist.length) {
                index = 0; // 循环到第一首
            }
        }
        
        playTrack(index);
    }

    // 更新进度条
    function updateProgress() {
        if (elements.musicPlayer.duration) {
            const percent = (elements.musicPlayer.currentTime / elements.musicPlayer.duration) * 100;
            elements.progressBar.style.width = percent + '%';
            elements.progressSlider.value = percent;
            
            // 更新时间显示
            elements.currentTimeDisplay.textContent = formatTime(elements.musicPlayer.currentTime);
            elements.totalTimeDisplay.textContent = formatTime(elements.musicPlayer.duration);
        }
    }

    // 格式化时间（秒 -> MM:SS）
    function formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    // 处理曲目播放结束
    function handleTrackEnd() {
        const loopMode = elements.loopModeSelect.value;
        const loopCount = parseInt(elements.loopCountInput.value);
        const loopInterval = parseInt(elements.loopIntervalInput.value);
        
        // 临时设置为非播放状态
        isPlaying = false;
        updatePlayPauseButton();
        
        // 清除可能存在的定时器
        if (loopTimerId) {
            clearTimeout(loopTimerId);
            loopTimerId = null;
        }
        
        if (loopMode === 'single') {
            // 单曲循环
            loopCounter++;
            
            // 检查是否达到循环次数限制
            if (loopCount === 0 || loopCounter < loopCount) {
                // 在间隔后重新播放
                loopTimerId = setTimeout(() => {
                    elements.musicPlayer.currentTime = 0;
                    elements.musicPlayer.play()
                        .then(() => {
                            isPlaying = true;
                            updatePlayPauseButton();
                        })
                        .catch(error => {
                            console.error('重新播放失败:', error);
                            isPlaying = false;
                            updatePlayPauseButton();
                        });
                }, loopInterval * 1000);
            } else {
                // 循环次数已达上限，播放下一曲
                playNextTrack();
            }
        } else if (loopMode === 'list' || loopMode === 'random') {
            // 列表循环或随机播放
            // 在间隔后播放下一曲
            loopTimerId = setTimeout(() => {
                playNextTrack();
            }, loopInterval * 1000);
        } else if (loopMode === 'no-loop') {
            // 不循环，但如果不是最后一首歌，仍然播放下一首
            if (currentTrackIndex < playlist.length - 1) {
                loopTimerId = setTimeout(() => {
                    playNextTrack();
                }, loopInterval * 1000);
            } else {
                isPlaying = false;
                updatePlayPauseButton();
            }
        }
    }

    function addDefaultMusicList() {
        // 添加默认背景音乐，只需一行代码
        console.log("加载默认背景音乐");
        addDefaultMusic('./static/audios/musics/bgm.mp3');
        addDefaultMusic('./static/audios/musics/bgm1.mp3');
    
        // 后续如需添加更多预设音乐，只需添加类似下面的代码：
        // addDefaultMusic('./static/music/另一首音乐.mp3');
        // addDefaultMusic('./static/music/custom.mp3', '自定义名称');
    };

    function addMusicPlayModuleEventListener() {
        // 音量控制
        elements.volumeSlider.addEventListener('input', function() {
            const volume = this.value;
            elements.musicPlayer.volume = volume / 100;
            elements.volumeValue.textContent = volume + '%';
        });
        
        // 进度条更新
        elements.musicPlayer.addEventListener('timeupdate', updateProgress);
        
        // 进度条拖动
        elements.progressSlider.addEventListener('input', function() {
            const seekTime = (elements.musicPlayer.duration * this.value) / 100;
            elements.musicPlayer.currentTime = seekTime;
        });
        
        // 播放完成事件
        elements.musicPlayer.addEventListener('ended', handleTrackEnd);
        
        // 播放/暂停按钮
        elements.playPauseBtn.addEventListener('click', togglePlayPause);
        
        // 上一曲按钮
        elements.prevTrackBtn.addEventListener('click', playPreviousTrack);
        
        // 下一曲按钮
        elements.nextTrackBtn.addEventListener('click', playNextTrack);
        
        // 文件选择事件
        elements.musicFileInput.addEventListener('change', handleFileSelect);
        
        // 播放选中按钮
        elements.playSelectedBtn.addEventListener('click', function() {
            // 如果使用新UI中的选中项
            if (selectedItemIndex !== -1) {
                playTrack(selectedItemIndex);
                return;
            }
            
            // 兼容旧逻辑：使用select的选中项
            const selectedIndex = elements.musicPlaylist.selectedIndex;
            if (selectedIndex !== -1) {
                playTrack(selectedIndex);
            }
        });
        
        // 移除选中按钮
        elements.removeSelectedBtn.addEventListener('click', function() {
            // 如果使用新UI中的选中项
            let selectedIndex = selectedItemIndex;
            
            // 如果没有通过新UI选择，则使用select的选中项
            if (selectedIndex === -1) {
                selectedIndex = elements.musicPlaylist.selectedIndex;
            }
            
            if (selectedIndex !== -1) {
                // 如果移除的是当前播放的曲目
                if (selectedIndex === currentTrackIndex) {
                    elements.musicPlayer.pause();
                    isPlaying = false;
                    updatePlayPauseButton();
                    currentTrackIndex = -1;
                } else if (selectedIndex < currentTrackIndex) {
                    // 如果移除的曲目在当前播放曲目之前，需要更新索引
                    currentTrackIndex--;
                }
                
                // 从播放列表中移除
                playlist.splice(selectedIndex, 1);
                
                // 重置选中索引
                selectedItemIndex = -1;
                
                // 更新播放列表显示
                updatePlaylistDisplay();
                
                // 保存播放列表到localStorage
                savePlaylistToStorage();
            }
        });
        
        // 清空列表按钮
        elements.clearPlaylistBtn.addEventListener('click', function() {
            playlist = [];
            currentTrackIndex = -1;
            selectedItemIndex = -1; // 重置选中索引
            elements.musicPlayer.pause();
            isPlaying = false;
            updatePlayPauseButton();
            updatePlaylistDisplay();
            elements.nowPlayingInfo.textContent = '未播放任何音乐';
            
            // 保存播放列表到localStorage
            savePlaylistToStorage();
        });
    }
    //#endregion 变量方法结束
    
    
    //#region 数字人基础板块方法调用部分
    initializeDHModules();
    initPlayer();
    
    //#endregion 事件绑定部分结束

});