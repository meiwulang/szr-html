import { elements, domInit } from './js/core/dom.js'
const els = elements;
import * as websocket from './js/core/websocket.js'
import * as webrtc from './js/core/webrtc.js';
import * as webgl from './js/core/webgl.js';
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
        windowResizeHandler(els.settingsModal);
    });
    //#endregion

    //#region 数字人基础板块变量定义
    let pc = null;
    let videoElement = null;
    let canvas = null;
    // let gl = null;
    let animationFrameId = null; // 新增：用于存储动画帧请求ID

    // 性能监控相关变量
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
        
    // 新增：最大画布渲染分辨率限制
    let maxCanvasResolution = 16384; // 限制最大边长为16k大屏的像素

    // 视频处理参数
    let xOffset = 0;
    let yOffset = 0;
    let isFirstFrame = true;
    let bgColorRGB = null;
    let tolerance = 50; // 容差，建议 0-50 之间，最佳效果在 40~50 之间
    let antiAliasingStrength = 0; // 抗锯齿强度，建议 0.1-1.0 之间，推荐关闭
    let useGreenScreen = false;
    let useHSV = false;
    // let audioDelay = 0; // 音频延迟，不成熟，取消使用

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
    // let customWidthSlider = null;
    // let customWidthValue = null;
    // let customHeightSlider = null;
    // let customHeightValue = null;
    // let xOffsetSlider = null;
    // let xOffsetValue = null;
    // let yOffsetSlider = null;
    // let YOffsetValue = null;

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

    // let lastUploadedUrl = null;
    //#endregion 变量定义结束
    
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

        if (els.useSTUN.checked) {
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
                    const mediaDiv = els.mediaElement;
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
                        updateSliderAndInput(els.customWidthSlider, els.customWidthValue, customWidth, canvasWidth);
                        updateSliderAndInput(els.customHeightSlider, els.customHeightValue, customHeight, canvasHeight);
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
                    updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, xOffset, centerX);
                    updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, yOffset, centerY);

                    console.log('视频流已渲染，Canvas位置：', centerX, centerY);

                    // 在这里添加WebGL初始化代码，就在requestAnimationFrame调用之前
                    // 定义顶点着色器源码
                    const vertexShaderSource = `
                        attribute vec2 a_position;
                        attribute vec2 a_texCoord;
                        varying vec2 v_texCoord;
                        void main() {
                            gl_Position = vec4(a_position, 0, 1);
                            v_texCoord = a_texCoord;
                        }
                    `;

                    // 定义片段着色器源码
                    const fragmentShaderSource = `
                        precision highp float;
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
                                // float alpha = smoothstep(0.0, 1.0, edgeDist);
                                // gl_FragColor = vec4(color.rgb, alpha);
                            } else {
                                // 完全不透明
                                gl_FragColor = color;
                            }
                        }
                    `;

                    // 检查是否应该使用WebGL (从UI设置中获取)
                    const webglSupported = webgl.initWebGLContext(els.canvas, vertexShaderSource, fragmentShaderSource, true);
                    if (!webglSupported) {
                        console.warn('WebGL不可用，将使用Canvas 2D API进行处理');
                } else {
                        console.log('WebGL初始化成功，');
                    }

                    // 开始绘制视频帧
                    animationFrameId = requestAnimationFrame(drawFrame);
                });
            } else if (evt.track.kind === 'audio') {
                // 处理音频流，应用延迟
                const audioStream = evt.streams[0];
                const audioElement = document.getElementById('audio');
                    // 没有延迟，直接设置音频源
                    audioElement.srcObject = audioStream;
            }
        });

        els.startButton.style.display = 'none';

        els.stopButton.style.display = 'inline-block';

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
                els.sessionId = answer.sessionid;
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

        els.stopButton.style.display = 'none';
        // 显示 start 按钮
        els.startButton.style.display = 'block';

        // 清空 canvas
        if (webgl.gl) {
            // 使用正确的 WebGL 清除方法
            webgl.gl.clearColor(0.0, 0.0, 0.0, 0.0); // 设置清除颜色为透明
            webgl.gl.clear(webgl.gl.COLOR_BUFFER_BIT); // 清除颜色缓冲区
        }

        // 关闭WebRTC连接
        webrtc.closeConnection(pc, els.videoElement, els.audioElement);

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
                performanceStats.textContent = `FPS: ${currentFps} | 帧处理时间: ${frameProcessingTime.toFixed(1)}ms`;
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
        const canvas = els.canvas;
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
        webgl.webglDrawFrame(videoElement, renderWidth, renderHeight, bgColorRGB, tolerance, antiAliasingStrength);

        // 计算帧处理时间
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
        webrtc.closeConnection(pc, els.videoElement, els.audioElement);

        console.log('资源清理完成');
        return true;
    }

    function clearMessageInput() {
        els.messageInput.value = '';
    }

    // 处理消息发送逻辑
    function handleMessageSend() {
        console.log('正在处理消息发送...');
        
        // 从UI模块获取输入值
        const message = els.messageInput.value;

        if (!message.trim()) return; // 不发送空消息
        
        if (message) {
            const interrupt = messageInterrupt;
            const type = messageType;
            const sessionId = els.sessionId;
            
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
            sendChatMessageToServer(message, type, sessionId, interrupt);
        }
    }

    // 发送消息到后端
    async function sendChatMessageToServer(message, type, sessionId, interrupt) {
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
        personaText = await getConfigFromServer(els.sessionId);
        els.configSelect.value = personaText;
    }



    // 背景模块
    /**
     * 设置背景媒体 - 支持视频、GIF和图片，简化版本
     * @param {string} type - 媒体类型: 'video', 'gif', 'image'
     * @param {string} src - 媒体源URL
     * @param {boolean} [loop=true] - 是否循环播放(仅视频)
     * @param {boolean} [muted=true] - 是否静音(仅视频)
     * @param {boolean} [autoplay=true] - 是否自动播放(仅视频)
     * @param {string} [position='cover'] - 背景定位方式: 'cover', 'contain', 'fill'
     * @param {boolean} [fadeIn=true] - 是否使用淡入效果
     * @param {number} [fadeTime=500] - 淡入时间(毫秒)
     * @param {Function} [callback=null] - 加载完成回调函数
     */
    function setBackgroundMedia(type, src, loop = true, muted = true, autoplay = true, position = 'fill', fadeIn = true, fadeTime = 500, callback = null) {
        // 移除所有活动类
        els.backgroundVideo.classList.remove('active');
        els.backgroundGif.classList.remove('active');
        els.backgroundImage.classList.remove('active');

        // 清空内容
        els.backgroundVideo.style.opacity = '';
        els.backgroundGif.style.opacity = '';
        els.backgroundImage.style.opacity = '';
        // 然后移除
        els.backgroundVideo.style.transition = '';
        els.backgroundGif.style.transition = '';
        els.backgroundImage.style.transition = '';
        
        // 清空内容
        els.backgroundVideo.innerHTML = '';
        els.backgroundGif.innerHTML = '';
        els.backgroundImage.innerHTML = '';
        
        // 确定目标元素
        let targetElement;
        
        switch (type.toLowerCase()) {
            case 'video':
                targetElement = els.backgroundVideo;
                break;
            case 'gif':
                targetElement = els.backgroundGif;
                break;
            case 'image':
                targetElement = els.backgroundImage;
                break;
            default:
                console.error('不支持的背景类型:', type);
                if (typeof callback === 'function') {
                    callback({
                        success: false,
                        error: `不支持的背景类型: ${type}`
                    });
                }
                return null;
        }
        
        // 创建媒体元素
        let mediaElement;
        
        switch (type.toLowerCase()) {
            case 'video':
                // 创建视频元素
                mediaElement = document.createElement('video');
                mediaElement.src = src;
                mediaElement.loop = loop;
                mediaElement.muted = muted;
                mediaElement.autoplay = autoplay;
                mediaElement.style.objectFit = position;
                mediaElement.style.width = '100%';
                mediaElement.style.height = '100%';
                
                // 设置加载事件
                mediaElement.addEventListener('loadeddata', function() {
                    finishLoading();
                });
                
                mediaElement.addEventListener('error', function(e) {
                    handleError(e);
                });
                break;
                
            case 'gif':
            case 'image':
                // 创建图片元素
                mediaElement = document.createElement('img');
                mediaElement.src = src;
                mediaElement.style.objectFit = position;
                mediaElement.style.width = '100%';
                mediaElement.style.height = '100%';
                
                // 设置加载事件
                mediaElement.onload = function() {
                    finishLoading();
                };
                
                mediaElement.onerror = function(e) {
                    handleError(e);
                };
                break;
        }
        
        // 添加元素到目标容器
        targetElement.appendChild(mediaElement);
        
        // 如果需要淡入效果，先设置为透明
        if (fadeIn) {
            // 然后延迟设置为透明
            targetElement.style.opacity = '0';
            targetElement.style.transition = `opacity ${fadeTime}ms ease`;
        }
        
        // 标记为活动状态
        targetElement.classList.add('active');
        
        // 处理加载完成
        function finishLoading() {
            if (fadeIn) {
                // 使用requestAnimationFrame确保浏览器有机会应用初始样式
                requestAnimationFrame(() => {
                    // 然后在下一帧应用新样式
                    requestAnimationFrame(() => {
                        targetElement.style.opacity = '1';
                    });
                });
            }
            
            // 初始化背景交互控制
            initBackgroundInteraction(targetElement, mediaElement);
            
            // 回调
            if (typeof callback === 'function') {
                callback({
                    success: true,
                    type: type.toLowerCase(),
                    element: mediaElement
                });
            }
        }
        
        // 处理错误
        function handleError(e) {
            console.error(`${type}背景加载失败:`, e);
            if (typeof callback === 'function') {
                callback({
                    success: false,
                    type: type.toLowerCase(),
                    error: e
                });
            }
        }
        
        // 返回媒体元素供外部使用
        return mediaElement;
    }

    /**
     * 清除所有背景
     * @param {boolean} [animate=true] - 是否使用淡出动画
     * @param {number} [fadeTime=500] - 淡出时间(毫秒)
     */
    function clearAllBackgrounds(animate = true, fadeTime = 500) {
        const elements = [els.backgroundVideo, els.backgroundGif, els.backgroundImage];
        
        elements.forEach(el => {
            if (animate) {
                el.style.transition = `opacity ${fadeTime}ms ease`;
                el.style.opacity = '0';
                
                setTimeout(() => {
                    el.innerHTML = '';
                    el.classList.remove('active');
                    el.style.opacity = '';
                }, fadeTime);
            } else {
                el.style.opacity = '0';
                el.innerHTML = '';
                el.classList.remove('active');
                el.style.opacity = '';
            }
        });
    }

    /**
     * 初始化背景交互控制
     * @param {HTMLElement} container - 背景容器元素
     * @param {HTMLElement} mediaElement - 媒体元素(视频或图片)
     */
    function initBackgroundInteraction(container, mediaElement) {
        // 设置媒体元素的默认样式
        mediaElement.style.transformOrigin = 'center center';
        
        // 记录初始尺寸和位置，用于重置
        const initialState = {
            scale: 1,
            offsetX: 0,
            offsetY: 0
        };
        
        // 给容器添加拖动功能，只在Alt键按下时激活
        addDraggingEventHandle(
            container,             // 拖动元素
            container,             // 拖动把手(用容器本身)
            0,                     // offsetX
            0,                     // offsetY
            false,                 // 不检查边界
            'bg-draggable',        // 可拖动时添加的类
            'bg-dragging',         // 拖动时添加的类
            () => isAltPressed,    // 只在Alt键按下时允许拖动
            els.bgXOffsetSlider,   // X轴滑块
            els.bgYOffsetSlider,   // Y轴滑块
            els.bgXOffsetValue,    // X轴输入框
            els.bgYOffsetValue     // Y轴输入框
        );
        
        // 添加滚轮事件用于缩放
        container.addEventListener('wheel', function(e) {
            // 只有在Alt键按下时才处理滚轮事件
            if (isAltPressed) {
                e.preventDefault();
                
                // 获取当前缩放比例
                const currentScale = parseFloat(mediaElement.style.transform?.match(/scale\(([^)]+)\)/) ? 
                                    parseFloat(mediaElement.style.transform.match(/scale\(([^)]+)\)/)[1]) : 1);
                
                // 计算新的缩放比例
                let newScale;
                const scaleFactor = 0.1; // 缩放速度
                
                if (e.deltaY < 0) { // 放大
                    newScale = currentScale * (1 + scaleFactor);
                } else { // 缩小
                    newScale = currentScale * (1 - scaleFactor);
                }
                
                // 限制缩放范围
                newScale = Math.max(0.5, Math.min(3, newScale));
                
                // 应用新的缩放比例
                mediaElement.style.transform = `scale(${newScale})`;
                
                // 更新全局变量和UI控件
                if (els.bgScaleSlider && els.bgScaleValue) {
                    // 将比例转换为百分比显示
                    const scalePercent = Math.round(newScale * 100);
                    updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, null, scalePercent);
                }
            }
        });
        
        // 添加键盘事件监听，用于微调位置
        document.addEventListener('keydown', function(e) {
            // 只有在Alt键按下且背景容器获得焦点时处理方向键
            if (isAltPressed && document.activeElement === container) {
                const step = 10; // 每次移动的像素数
                let offsetX = parseInt(mediaElement.style.marginLeft || '0');
                let offsetY = parseInt(mediaElement.style.marginTop || '0');
                
                switch (e.key) {
                    case 'ArrowLeft':
                        offsetX -= step;
                        break;
                    case 'ArrowRight':
                        offsetX += step;
                        break;
                    case 'ArrowUp':
                        offsetY -= step;
                        break;
                    case 'ArrowDown':
                        offsetY += step;
                        break;
                    case 'r': // 重置位置和缩放
                        offsetX = initialState.offsetX;
                        offsetY = initialState.offsetY;
                        mediaElement.style.transform = `scale(${initialState.scale})`;
                        if (els.bgScaleSlider && els.bgScaleValue) {
                            updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, null, 100);
                        }
                        break;
                    default:
                        return; // 不处理其他按键
                }
                
                // 应用新位置
                mediaElement.style.marginLeft = `${offsetX}px`;
                mediaElement.style.marginTop = `${offsetY}px`;
                
                // 更新UI控件
                if (els.bgXOffsetSlider && els.bgXOffsetValue) {
                    updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, null, offsetX);
                }
                if (els.bgYOffsetSlider && els.bgYOffsetValue) {
                    updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, null, offsetY);
                }
                
                e.preventDefault();
            }
        });
        
        // 添加"宽度铺满"按钮事件
        if (els.bgFitWidth) {
            els.bgFitWidth.addEventListener('click', function() {
                const containerWidth = els.backgroundContainer.offsetWidth;
                const mediaWidth = mediaElement.naturalWidth || mediaElement.videoWidth;
                if (mediaWidth) {
                    const scale = containerWidth / mediaWidth;
                    mediaElement.style.transform = `scale(${scale})`;
                    
                    // 更新滑块
                    if (els.bgScaleSlider && els.bgScaleValue) {
                        updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, null, Math.round(scale * 100));
                    }
                    
                    // 居中
                    mediaElement.style.marginLeft = '0';
                    mediaElement.style.marginTop = '0';
                    if (els.bgXOffsetSlider && els.bgXOffsetValue) {
                        updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, null, 0);
                    }
                    if (els.bgYOffsetSlider && els.bgYOffsetValue) {
                        updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, null, 0);
                    }
                }
            });
        }
        
        // 添加"高度铺满"按钮事件
        if (els.bgFitHeight) {
            els.bgFitHeight.addEventListener('click', function() {
                const containerHeight = els.backgroundContainer.offsetHeight;
                const mediaHeight = mediaElement.naturalHeight || mediaElement.videoHeight;
                if (mediaHeight) {
                    const scale = containerHeight / mediaHeight;
                    mediaElement.style.transform = `scale(${scale})`;
                    
                    // 更新滑块
                    if (els.bgScaleSlider && els.bgScaleValue) {
                        updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, null, Math.round(scale * 100));
                    }
                    
                    // 居中
                    mediaElement.style.marginLeft = '0';
                    mediaElement.style.marginTop = '0';
                    if (els.bgXOffsetSlider && els.bgXOffsetValue) {
                        updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, null, 0);
                    }
                    if (els.bgYOffsetSlider && els.bgYOffsetValue) {
                        updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, null, 0);
                    }
                }
            });
        }
        
        // 将背景缩放滑块与媒体元素关联
        if (els.bgScaleSlider) {
            els.bgScaleSlider.addEventListener('input', function() {
                const scale = parseInt(this.value) / 100;
                mediaElement.style.transform = `scale(${scale})`;
                
                // 更新输入框
                if (els.bgScaleValue) {
                    els.bgScaleValue.value = this.value;
                }
            });
        }
        
        // 将背景X偏移滑块与媒体元素关联
        if (els.bgXOffsetSlider) {
            els.bgXOffsetSlider.addEventListener('input', function() {
                mediaElement.style.marginLeft = `${this.value}px`;
                
                // 更新输入框
                if (els.bgXOffsetValue) {
                    els.bgXOffsetValue.value = this.value;
                }
            });
        }
        
        // 将背景Y偏移滑块与媒体元素关联
        if (els.bgYOffsetSlider) {
            els.bgYOffsetSlider.addEventListener('input', function() {
                mediaElement.style.marginTop = `${this.value}px`;
                
                // 更新输入框
                if (els.bgYOffsetValue) {
                    els.bgYOffsetValue.value = this.value;
                }
            });
        }
        
        // 初始化UI控件状态
        if (els.bgScaleSlider && els.bgScaleValue) {
            updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, null, 100);
        }
        if (els.bgXOffsetSlider && els.bgXOffsetValue) {
            updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, null, 0);
        }
        if (els.bgYOffsetSlider && els.bgYOffsetValue) {
            updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, null, 0);
        }
    }

    /**
     * 背景文件上传处理
     * @param {Event} event - 文件选择事件
     */
    function handleBackgroundUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        const fileType = file.type;
        const url = URL.createObjectURL(file);
        
        if (fileType.startsWith('video/')) {
            // 在回调中释放URL
            setBackgroundMedia('video', url, true, true, true, 'cover', true, 500, function(result) {
                if (result.success) {
                    // 媒体已加载，安全释放URL
                    URL.revokeObjectURL(url);
                }
            });
        } else if (fileType === 'image/gif') {
            setBackgroundMedia('gif', url, true, true, true, 'cover', true, 500, function(result) {
                if (result.success) {
                    URL.revokeObjectURL(url);
                }
            });
        } else if (fileType.startsWith('image/')) {
            setBackgroundMedia('image', url, true, true, true, 'cover', true, 500, function(result) {
                if (result.success) {
                    URL.revokeObjectURL(url);
                }
            });
        } else {
            alert('不支持的文件类型。请上传图片或视频文件。');
            URL.revokeObjectURL(url);
        }
        
        // 重置文件输入，确保下次选择同一文件时触发change事件
        event.target.value = '';
    }



    //#region UI 工具方法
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
    function addDraggingEventHandle(element, dragHandle, offsetXVar, offsetYVar, checkBoundary = true, draggableClass = 'draggable', draggingClass = 'dragging', isDraggableFn = () => true, xOffsetSliderEl = null, yOffsetSliderEl = null, xOffsetInputEl = null, yOffsetInputEl = null) {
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

                        // 更新滑块元素值和输入框值
                        updateSliderAndInput(xOffsetSliderEl, xOffsetInputEl, xOffset, left);
                        updateSliderAndInput(yOffsetSliderEl, yOffsetInputEl, yOffset, top);
                        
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
                        
                        // 更新滑块元素值和输入框值
                        updateSliderAndInput(xOffsetSliderEl, xOffsetInputEl, xOffset, left);
                        updateSliderAndInput(yOffsetSliderEl, yOffsetInputEl, yOffset, top);
                        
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

    function eventDHWheelHandle(e, element, scaleFactorSpeed = 0.1, isDraggable) {
        // 检查输入参数
        if (!element) {
            console.error("处理函数缺少必要参数");
            return false;
        }
        
        // 缩放比例/速度
        const scaleFactor = scaleFactorSpeed;

        console.log('isDraggable', isDraggable);

        if (isDraggable) {
            // 获取当前画布位置和尺寸
            let currentWidth = parseInt(element.style.width) || initialWidth;
            let currentHeight = parseInt(element.style.height) || initialHeight;
            
            // 计算新尺寸
            let newWidth, newHeight;
            if (e.deltaY < 0) { // 滚轮向上滚动 - 放大
                newWidth = Math.round(currentWidth * (1 + scaleFactor));
            } else { // 滚轮向下滚动 - 缩小
                newWidth = Math.round(currentWidth * (1 - scaleFactor));
            }
            
            // 计算高度 - 根据比例锁定状态
            if (isRatioLocked && aspectRatio) {
                    // 使用原始比例
                    newHeight = Math.round(newWidth / aspectRatio);
            } else if (customRatioLocked && customAspectRatio) {
                    // 使用自定义比例
                    newHeight = Math.round(newWidth / customAspectRatio);
                } else {
                    // 未锁定比例但仍保持当前比例进行缩放
                const currentRatio = currentHeight > 0 ? currentWidth / currentHeight : (aspectRatio || 16/9);
                newHeight = Math.round(newWidth / (isFinite(currentRatio) ? currentRatio : (aspectRatio || 16/9)));
            }
            
            // 使用 setupCanvasSize 方法来设置新尺寸，并保持中心点不变
            setupCanvasSize(
                newWidth,            // 新宽度
                newHeight,           // 新高度
                true,                // 强制更新
                false,               // 不使用视频比例计算
                true,                // 限制最大尺寸
                maxCanvasResolution, // 最大高度限制
                'center',            // 锚点: 中心点
                null                 // 不使用额外动画，依靠滚轮事件自然产生的动画效果
            );
        }
    }

    // 滑块及其输入数据更新逻辑通用处理
    function updateSliderAndInput(slider, input, variable, value) {
        if (slider) {
        slider.value = value;
        }
        if (input) {
        input.value = value;
        }
        if (variable) {
            variable = value;
        }
    }

    //#endregion

    // 数字人基础板块初始化方法
    function initializeDHModules() {
        initializeDHVariables();
        addSystemEventListener();
        initializeUI();
    }

    function initializeDHVariables() {
        console.log("数字人变量初始化");
        // 变量初始化逻辑
        canvas = els.canvas;
        // gl = canvas.getContext('2d');
        videoElement = els.videoElement;
        messageText = els.messageInput.value;
        messageInterrupt = els.interruptToggle.checked;
        messageType = els.messageTypeSelect.value;
    }



    // 数字人基础板块控件事件绑定方法
    function addSystemEventListener() {
        
        // 数字人控制面板标签页切换
        els.tabButtons.forEach(button => { 
            button.addEventListener('click', function() {
                const tabId = button.getAttribute('data-tab');
                
                // 移除所有标签页相关的类
                els.tabButtons.forEach(btn => btn.classList.remove('active'));
                els.tabContents.forEach(content => content.classList.remove('active'));

                // 添加active类到当前标签和内容
                button.classList.add('active');
                document.getElementById(tabId).classList.add('active');
                
                // 重置按钮透明度，待解
                // resetOpacity();
            });
        });

        
        els.messageInput.addEventListener('input', function(e) {
            messageText = this.value;
            // console.log("messageText: ", messageText);
        });

        els.interruptToggle.addEventListener('change', function() {
            messageInterrupt = this.checked;

            // 消息打断切换日志打印
            if (messageInterrupt) {
                console.log("数字人对话打断已设置");
            } else {
                console.log("数字人对话打断已取消");
            }
        });

        els.messageTypeSelect.addEventListener('change', function() {
            console.log("消息类型已切换为:", this.value);
            messageType = this.value;
        })

        els.configSelect.addEventListener('input', function() {
            // console.log("人设控制输入：", this.value);
            personaText = this.value;
        });

        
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
                els.canvas.classList.add('draggable');
                els.windowStatusElement.textContent = '当前模式：数字人调整 - 鼠标可拖动数字人位置和滚轮缩放';
                els.windowStatusElement.style.color = 'var(--primary-color)';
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
                els.windowStatusElement.textContent = '当前模式：背景调整 - 鼠标  可拖动背景位置和滚轮缩放';
                els.windowStatusElement.style.color = 'var(--secondary-color)';
                // 阻止浏览器默认行为（如菜单显示）
                e.preventDefault();
            }
        });
        document.addEventListener('keyup', function(e) {
            console.log('键盘释放事件触发:', e.code); // 添加调试信息
            if (e.code === 'Space') {
                isSpacePressed = false;
                els.canvas.classList.remove('draggable');
                els.windowStatusElement.textContent = '按住「空格键」可调整数字人，按「Alt」键可调整背景';
                els.windowStatusElement.style.color = 'var(--text-secondary)';
            }
            if (e.key === 'Alt') {
                isAltPressed = false;
                isDraggingBg = false;
                els.windowStatusElement.textContent = '按住「空格键」可调整数字人，按「Alt」键可调整背景';
                els.windowStatusElement.style.color = 'var(--text-secondary)';
            }
        });

        // 设置模态框的显示逻辑 
        els.settingsButton.addEventListener('click', function() {
            els.settingsModal.style.display = 'block';    
            // 模态框显示后立即检查并调整位置，确保在视口内
            setTimeout(() => windowResizeHandler(els.settingsModal), 0);
        });

        // 设置模态框的关闭逻辑
        els.closeModalButton.addEventListener('click', function() {
            els.settingsModal.style.display = 'none';
            // modalOverlay.style.display = 'none';
        });

        // 为关闭按钮添加触摸事件支持
        els.closeModalButton.addEventListener('touchend', function(e) {
            e.preventDefault(); // 防止触摸事件被解释为点击
            els.settingsModal.style.display = 'none';
        });
        
        // 设置模态框的头的拖动封装逻辑
        addDraggingEventHandle(els.settingsModal, els.dragHandle, offsetXModal, offsetYModal, true, 'draggable', 'dragging');

        addDraggingEventHandle(els.canvas, els.canvas, 0, 0, false, 'draggable', 'dragging', () => isSpacePressed, els.xOffsetSlider, els.yOffsetSlider, els.xOffsetValue, els.yOffsetValue);
        
        // 添加滚轮事件监听，并拿到清除方法
        const clearWheelEvent = document.addEventListener('wheel', (e) => eventDHWheelHandle(e, els.canvas, 0.1, isSpacePressed));

        // 添加对性能监控开关的事件监听
        els.showPerformanceStats.addEventListener('change', function() {
            // 使用classList来添加/移除.visible类
            if (this.checked) {
                els.performanceStats.classList.add('visible');
            } else {
                els.performanceStats.classList.remove('visible');
            }
            
            // 更新开关状态显示文本
            const switchValueElement = this.parentElement.nextElementSibling;
            if (switchValueElement && switchValueElement.classList.contains('switch-value')) {
                switchValueElement.textContent = this.checked ? '开启' : '关闭';
            }
        });

        // 添加最大分辨率滑块事件监听
        // els.maxResolutionSlider.addEventListener('input', function() {
        //     const newValue = parseInt(this.value);
        //     maxCanvasResolution = newValue;
        //     els.maxResolutionValue.value = newValue;
        //     console.log("Canvas最大分辨率已设置为:", maxCanvasResolution);
        // });
        
        // els.maxResolutionValue.addEventListener('change', function() {
        //     const newValue = parseInt(this.value);
        //     if (!isNaN(newValue) && newValue > 0) {
        //         maxCanvasResolution = newValue;
        //         els.maxResolutionSlider.value = newValue;
        //         console.log("Canvas最大分辨率已设置为:", maxCanvasResolution);
        //     }
        // });

        els.positionLeftBottom.addEventListener('click', function() {
            // 显式传入动画速度0.1，这样会执行动画过渡
            // setupCanvasSize(400, 720, true, true, true, 1000, 'center', 0.1);
            positionAndResizeDigitalHuman('left-bottom', 500, 900, 0, 0, 0.1);
        });
        els.positionCenterMiddle.addEventListener('click', function() {
            positionDigitalHuman('center', 0, 0, 0.1);
        });
        els.positionCenterBottom.addEventListener('click', function() {
            positionDigitalHuman('bottom', 0, 0, 0.1);
        });
        els.positionRightBottom.addEventListener('click', function() {
            positionDigitalHuman('right-bottom', 0, 0, 0.1);
        });


        // 初始化背景上传按钮
        els.backgroundUpload.addEventListener('change', handleBackgroundUpload);

        // 初始化预设背景项目点击事件
        els.bgPresetItems.forEach(item => {
            item.addEventListener('click', function() {
                const type = this.dataset.type;
                const src = this.dataset.src;
                const position = this.dataset.position;
                console.log("预设背景项目点击事件触发", type, src, position);
                if (type && src) {
                    // 确保明确地传递position参数
                    if (position) {
                        setBackgroundMedia(type, src, true, true, true, position, true, 500);
                    } else {
                        setBackgroundMedia(type, src, true, true, true, 'cover', true, 500);
                    }
                }
            });
        });
        // 纯 ui 逻辑部分结束
          

        // 启动按钮
        els.startButton.addEventListener('click', start);
        // 停止按钮
        els.stopButton.addEventListener('click', stop);
        // 连接WebSocket按钮
        els.connectWSButton.addEventListener('click', websocket.connectOCServer);
        // 断开远控链接按钮
        els.disconWsButton.addEventListener('click', websocket.disconnectOCServer);
        // 聊天表单提交处理
        // const echoForm = document.getElementById('echo-form');
        // const sendButton = echoForm ? echoForm.querySelector('button[type="button"]') : null;
        // 为聊天框输入人添加输入监听，将输入文本存入变量

        // 同时为表单和发送按钮添加事件处理
        // 保留表单提交事件处理，以便回车键可以提交
        els.echoForm.addEventListener('submit', function(e) {
            e.preventDefault(); // 阻止默认提交行为
            handleMessageSend();
        });

        // 为发送按钮添加点击事件
        els.sendMessageButton.addEventListener('click', function(e) {
            e.preventDefault();
            handleMessageSend();
        });

    }

    function initializeUI() {
        // 初始化页面时设置当前活动标签页的类
        const tabId = els.activeTabButton.getAttribute('data-tab');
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
        // 添加最大分辨率滑块事件监听
        if (els.maxResolutionSlider && els.maxResolutionValue) {
            // 初始化显示当前值
            els.maxResolutionValue.value = maxCanvasResolution;
            els.maxResolutionSlider.value = maxCanvasResolution;
        }

        // 初始化性能监控状态
        if (els.showPerformanceStats.checked) {
            els.performanceStats.classList.add('visible');
        } else {
            els.performanceStats.classList.remove('visible');
        }
    }

    /**
     * 设置Canvas尺寸 - 通用方法，支持平滑动画
     * @param {number} [width] - 要设置的宽度，如不指定则使用默认值或视频比例计算
     * @param {number} [height] - 要设置的高度，如不指定则使用默认值或视频比例计算
     * @param {boolean} [forceUpdate=false] - 是否强制更新尺寸，忽略未设置检查
     * @param {boolean} [useVideoRatio=true] - 是否使用视频比例计算尺寸
     * @param {boolean} [limitMaxSize=false] - 是否限制最大尺寸
     * @param {number} [maxHeight=maxCanvasResolution] - 最大高度限制
     * @param {string} [anchorPoint='center'] - 尺寸变化时的锚点：'center'(中心点), 'top-left'(左上), 'top-right'(右上), 'bottom-left'(左下), 'bottom-right'(右下)
     * @param {number|null} [animationSpeed=null] - 动画速度，每帧尺寸变化的百分比。null或0表示不使用动画（立即变化），如需使用动画请指定大于0的值，如0.1表示每帧变化10%
     * @param {Function} [callback=null] - 动画完成后的回调函数
     * @returns {Object} 设置后的尺寸信息
     */
    function setupCanvasSize(width, height, forceUpdate = false, useVideoRatio = true, limitMaxSize = false, maxHeight = maxCanvasResolution, anchorPoint = 'center', animationSpeed = null, callback = null) {
        // 从els对象获取DOM元素
        const canvas = els.canvas;
        
        // 默认宽高值
        const defaultWidth = 500;
        const defaultHeight = 900;
        
        // 判断是否需要更新尺寸
        const needsUpdate = forceUpdate || 
                            !canvas.style.width || 
                            !canvas.style.height || 
                            (width !== undefined && height !== undefined);
        
        if (needsUpdate) {
            // 获取当前尺寸和位置，用于计算锚点偏移
            const currentWidth = canvas.style.width ? parseInt(canvas.style.width) : 0;
            const currentHeight = canvas.style.height ? parseInt(canvas.style.height) : 0;
            const currentLeft = canvas.style.left ? parseInt(canvas.style.left) : 0;
            const currentTop = canvas.style.top ? parseInt(canvas.style.top) : 0;
            
            let finalWidth, finalHeight;
            
            // 1. 根据传入参数确定初始尺寸
            if (typeof width === 'number' && width > 0 && typeof height === 'number' && height > 0) {
                // 直接使用传入的尺寸
                finalWidth = width;
                finalHeight = height;
                console.log("使用指定尺寸:", finalWidth, "x", finalHeight);
            } 
            // 2. 使用当前尺寸（如果已存在且未指定新尺寸）
            else if (canvas.style.width && canvas.style.height && !forceUpdate) {
                finalWidth = parseInt(canvas.style.width);
                finalHeight = parseInt(canvas.style.height);
                console.log("保持当前尺寸:", finalWidth, "x", finalHeight);
            }
            // 3. 否则考虑使用视频比例
            else if (useVideoRatio && typeof videoRatioWidth === 'number' && typeof videoRatioHeight === 'number' &&
                videoRatioWidth > 0 && videoRatioHeight > 0) {
                
                // 使用视频比例
                finalWidth = videoRatioWidth;
                finalHeight = videoRatioHeight;
                console.log("使用视频原始比例:", finalWidth, "x", finalHeight);
                
                // 限制最大尺寸
                if (limitMaxSize && finalHeight > maxHeight) {
                    const scale = maxHeight / finalHeight;
                    finalHeight = maxHeight;
                    finalWidth = Math.round(finalWidth * scale);
                    console.log("高度超限，等比例缩放到:", finalWidth, "x", finalHeight);
                }
            } 
            // 4. 最后使用默认尺寸
            else {
                finalWidth = defaultWidth;
                finalHeight = defaultHeight;
                console.log("使用默认尺寸:", finalWidth, "x", finalHeight);
            }
            
            // 应用比例锁定（如果启用）
            if (isRatioLocked && videoRatioWidth && videoRatioHeight) {
                // 根据宽度计算正确的高度比例
                finalHeight = (finalWidth / videoRatioWidth) * videoRatioHeight;
                console.log("应用比例锁定，调整高度为:", finalHeight);
            }
            
            // 检查自定义比例锁定
            if (customRatioLocked && customAspectRatio) {
                // 根据宽度计算正确的高度比例
                finalHeight = finalWidth / customAspectRatio;
                console.log("应用自定义比例锁定，调整高度为:", finalHeight);
            }
            
            // 计算尺寸变化量
            const widthDiff = finalWidth - currentWidth;
            const heightDiff = finalHeight - currentHeight;
            
            // 根据锚点计算目标位置
            let targetLeft = currentLeft;
            let targetTop = currentTop;
            
            if (currentWidth > 0 && currentHeight > 0) { // 确保有当前尺寸才计算偏移
                switch (anchorPoint) {
                    case 'top-left':
                        // 左上角固定，不需要调整位置
                        break;
                        
                    case 'top-right':
                        // 右上角固定，向左移动宽度差
                        targetLeft = currentLeft - widthDiff;
                        break;
                        
                    case 'bottom-left':
                        // 左下角固定，向上移动高度差
                        targetTop = currentTop - heightDiff;
                        break;
                        
                    case 'bottom-right':
                        // 右下角固定，向左上移动宽度差和高度差
                        targetLeft = currentLeft - widthDiff;
                        targetTop = currentTop - heightDiff;
                        break;
                        
                    case 'center':
                    default:
                        // 中心点固定，向左上移动宽度差和高度差的一半
                        targetLeft = currentLeft - (widthDiff / 2);
                        targetTop = currentTop - (heightDiff / 2);
                        break;
                }
            }
            
            // 计算渲染尺寸，考虑最大分辨率限制
            let finalRenderWidth = finalWidth;
            let finalRenderHeight = finalHeight;
            
            if (finalRenderWidth > maxCanvasResolution || finalRenderHeight > maxCanvasResolution) {
                const scaleFactor = maxCanvasResolution / Math.max(finalRenderWidth, finalRenderHeight);
                finalRenderWidth = Math.floor(finalRenderWidth * scaleFactor);
                finalRenderHeight = Math.floor(finalRenderHeight * scaleFactor);
                console.log(`最终渲染分辨率已限制: ${finalRenderWidth}x${finalRenderHeight}，显示尺寸: ${finalWidth}x${finalHeight}`);
            }
            
            // 判断是否使用动画 - 与positionDigitalHuman保持一致
            // 当变化非常小或明确指定不使用动画时，直接应用变化
            if ((Math.abs(widthDiff) < 2 && Math.abs(heightDiff) < 2) || animationSpeed === 0 || animationSpeed === null) {
                // 直接应用最终尺寸和位置
                applyCanvasSize(finalWidth, finalHeight, targetLeft, targetTop);
                
                // 触发回调
                if (typeof callback === 'function') {
                    callback({
                        width: finalWidth,
                        height: finalHeight,
                        left: targetLeft,
                        top: targetTop,
                        renderWidth: finalRenderWidth,
                        renderHeight: finalRenderHeight
                    });
                }
                
                // 返回最终尺寸和位置信息
                return {
                    width: finalWidth,
                    height: finalHeight,
                    left: targetLeft,
                    top: targetTop,
                    renderWidth: finalRenderWidth,
                    renderHeight: finalRenderHeight
                };
            }
            
            // 避免多个动画同时运行
            if (window._sizeAnimationId) {
                cancelAnimationFrame(window._sizeAnimationId);
                window._sizeAnimationId = null;
            }
            
            // 动画相关变量
            let lastTimestamp = null;
            let animCurrentWidth = currentWidth;
            let animCurrentHeight = currentHeight;
            let animCurrentLeft = currentLeft;
            let animCurrentTop = currentTop;
            let animCurrentRenderWidth = canvas.width;
            let animCurrentRenderHeight = canvas.height;
            
            // 动画函数
            function animateSize(timestamp) {
                if (!lastTimestamp) {
                    lastTimestamp = timestamp;
                }
                
                // 计算从上一帧到现在的时间差
                const elapsed = timestamp - lastTimestamp;
                lastTimestamp = timestamp;
                
                // 基于60fps调整动画速度
                const frameAdjustment = elapsed / 16.67;
                const speed = Math.min(0.3, animationSpeed * frameAdjustment); // 限制最大速度，防止跳变
                
                // 计算本帧的尺寸和位置（线性插值）
                let completed = true; // 判断是否所有属性都已达到目标值
                
                // 宽度动画
                const widthRemaining = finalWidth - animCurrentWidth;
                if (Math.abs(widthRemaining) > 0.5) {
                    animCurrentWidth += widthRemaining * speed;
                    completed = false;
                } else {
                    animCurrentWidth = finalWidth;
                }
                
                // 高度动画
                const heightRemaining = finalHeight - animCurrentHeight;
                if (Math.abs(heightRemaining) > 0.5) {
                    animCurrentHeight += heightRemaining * speed;
                    completed = false;
                } else {
                    animCurrentHeight = finalHeight;
                }
                
                // 左侧位置动画
                const leftRemaining = targetLeft - animCurrentLeft;
                if (Math.abs(leftRemaining) > 0.5) {
                    animCurrentLeft += leftRemaining * speed;
                    completed = false;
                } else {
                    animCurrentLeft = targetLeft;
                }
                
                // 顶部位置动画
                const topRemaining = targetTop - animCurrentTop;
                if (Math.abs(topRemaining) > 0.5) {
                    animCurrentTop += topRemaining * speed;
                    completed = false;
                } else {
                    animCurrentTop = targetTop;
                }
                
                // 渲染宽度动画
                const renderWidthRemaining = finalRenderWidth - animCurrentRenderWidth;
                if (Math.abs(renderWidthRemaining) > 0.5) {
                    animCurrentRenderWidth += renderWidthRemaining * speed;
                    completed = false;
                } else {
                    animCurrentRenderWidth = finalRenderWidth;
                }
                
                // 渲染高度动画
                const renderHeightRemaining = finalRenderHeight - animCurrentRenderHeight;
                if (Math.abs(renderHeightRemaining) > 0.5) {
                    animCurrentRenderHeight += renderHeightRemaining * speed;
                    completed = false;
                } else {
                    animCurrentRenderHeight = finalRenderHeight;
                }
                
                // 应用当前帧的尺寸和位置
                applyCanvasSize(
                    Math.round(animCurrentWidth), 
                    Math.round(animCurrentHeight), 
                    Math.round(animCurrentLeft), 
                    Math.round(animCurrentTop)
                );
                
                // 如果动画完成，则清理并触发回调
                if (completed) {
                    window._sizeAnimationId = null;
                    
                    // 确保最终值精确匹配目标值
                    applyCanvasSize(finalWidth, finalHeight, targetLeft, targetTop);

                    // 新增：动画完成后最终设置渲染尺寸
                    finalizeCanvasSize(finalWidth, finalHeight, finalRenderWidth, finalRenderHeight);
                    
                    // 触发回调
                    if (typeof callback === 'function') {
                        callback({
                            width: finalWidth,
                            height: finalHeight,
                            left: targetLeft,
                            top: targetTop,
                            renderWidth: finalRenderWidth,
                            renderHeight: finalRenderHeight
                        });
                    }
                    
                    return;
                }
                
                // 继续下一帧动画
                window._sizeAnimationId = requestAnimationFrame(animateSize);
            }
            
            // 助手函数：应用Canvas尺寸和位置并更新UI
            function applyCanvasSize(width, height, left, top) {
                // 设置显示尺寸
                canvas.style.width = width + 'px';
                canvas.style.height = height + 'px';
                // 设置位置
                canvas.style.left = left + 'px';
                canvas.style.top = top + 'px';
                
                // 设置实际渲染尺寸
                // canvas.width = renderWidth;
                // canvas.height = renderHeight;

                // 更新全局变量
                customWidth = width;
                customHeight = height;
                xOffset = left;
                yOffset = top;
                
                // 更新UI控件
                updateSliderAndInput(els.customWidthSlider, els.customWidthValue, customWidth, width);
                updateSliderAndInput(els.customHeightSlider, els.customHeightValue, customHeight, height);
                updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, xOffset, left);
                updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, yOffset, top);
            }

            // 只在动画完成时一次性设置渲染尺寸
            function finalizeCanvasSize(renderWidth, renderHeight) {
                // 只在真正需要改变渲染尺寸时执行
                if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
                    canvas.width = renderWidth;
                    canvas.height = renderHeight;
                }
            }
            
            // 启动动画
            window._sizeAnimationId = requestAnimationFrame(animateSize);
            
            // 返回最终目标尺寸和位置信息（动画中的实际值会逐渐接近这些值）
            return {
                width: finalWidth,
                height: finalHeight,
                left: targetLeft,
                top: targetTop,
                renderWidth: finalRenderWidth,
                renderHeight: finalRenderHeight,
                animated: true
            };
        } else {
            console.log("无需更新Canvas尺寸");
            
            // 返回当前尺寸和位置
            return { 
                width: parseInt(canvas.style.width), 
                height: parseInt(canvas.style.height),
                left: parseInt(canvas.style.left),
                top: parseInt(canvas.style.top),
                renderWidth: canvas.width,
                renderHeight: canvas.height,
                animated: false
            };
        }
    }

    /**
     * 定位数字人Canvas，支持平滑动画
     * @param {string} positionMode - 定位模式: 'left-bottom'(左下), 'right-bottom'(右下), 'center'(居中), 'bottom'(底部居中)
     * @param {number} [marginX=0] - X轴边距(像素)
     * @param {number} [marginY=0] - Y轴边距(像素)
     * @param {number|null} [animationSpeed=null] - 动画速度，每帧位置变化的百分比。null或0表示不使用动画（立即移动），如需使用动画请指定大于0的值，如0.1表示每帧变化10%，数值越大移动越快
     * @param {Function} [callback=null] - 动画完成后的回调函数
     * @returns {Object} 目标位置信息
     */
    function positionDigitalHuman(positionMode = 'center', marginX = 0, marginY = 0, animationSpeed = null, callback = null) {
        // 从els对象获取DOM元素
        const canvas = els.canvas;
        const mediaElement = els.mediaElement;
        
        // 检查canvas是否已有尺寸
        if (!canvas.style.width || !canvas.style.height) {
            console.error("Canvas尺寸未设置，无法定位");
            return null;
        }
        
        // 获取canvas当前尺寸
        const canvasWidth = parseInt(canvas.style.width);
        const canvasHeight = parseInt(canvas.style.height);
        
        // 获取容器尺寸
        const containerRect = mediaElement.getBoundingClientRect();
        const containerWidth = containerRect.width;
        const containerHeight = containerRect.height;
        
        // 计算目标位置
        let targetLeft, targetTop;
        
        switch (positionMode) {
            case 'left-bottom':
                // 左下角定位 - canvas的左下角与容器左下角对齐(考虑边距)
                targetLeft = marginX;
                targetTop = containerHeight - canvasHeight - marginY;
                console.log("左下角定位:", targetLeft, targetTop);
                break;
                
            case 'right-bottom':
                // 右下角定位 - canvas的右下角与容器右下角对齐(考虑边距)
                targetLeft = containerWidth - canvasWidth - marginX;
                targetTop = containerHeight - canvasHeight - marginY;
                console.log("右下角定位:", targetLeft, targetTop);
                break;
                
            case 'bottom':
                // 底部居中 - canvas底边居中对齐容器底边(考虑边距)
                targetLeft = (containerWidth - canvasWidth) / 2;
                targetTop = containerHeight - canvasHeight - marginY;
                console.log("底部居中定位:", targetLeft, targetTop);
                break;
                
            case 'center':
            default:
                // 完全居中 - canvas中心与容器中心对齐
                targetLeft = (containerWidth - canvasWidth) / 2;
                targetTop = (containerHeight - canvasHeight) / 2;
                console.log("中心定位:", targetLeft, targetTop);
                break;
        }
        
        // 确保位置为整数，避免模糊
        targetLeft = Math.round(targetLeft);
        targetTop = Math.round(targetTop);
        
        // 确保不超出容器边界检查，这会导致数字人超出容器是的定位错乱
        // targetLeft = Math.max(0, Math.min(targetLeft, containerWidth - canvasWidth));
        // targetTop = Math.max(0, Math.min(targetTop, containerHeight - canvasHeight));
        
        // 获取当前位置
        const currentLeft = parseInt(canvas.style.left) || 0;
        const currentTop = parseInt(canvas.style.top) || 0;
        
        // 计算移动距离
        const deltaX = targetLeft - currentLeft;
        const deltaY = targetTop - currentTop;
        
        // 如果没有距离需要移动，或指定不使用动画，则直接设置位置
        if ((deltaX === 0 && deltaY === 0) || animationSpeed === 0 || animationSpeed === null) {
            applyPosition(targetLeft, targetTop);
            
            if (typeof callback === 'function') {
                callback({
                    left: targetLeft,
                    top: targetTop,
                    mode: positionMode
                });
            }
            
            return {
                left: targetLeft,
                top: targetTop,
                mode: positionMode,
                animated: false
            };
        }
        
        // 避免多个动画同时运行
        if (window._positionAnimationId) {
            cancelAnimationFrame(window._positionAnimationId);
            window._positionAnimationId = null;
        }
        
        // 动画相关变量
        let lastTimestamp = null;
        let animCurrentLeft = currentLeft;
        let animCurrentTop = currentTop;
        
        // 动画函数 - 使用比例变化方式，与setupCanvasSize保持一致
        function animate(timestamp) {
            if (!lastTimestamp) {
                lastTimestamp = timestamp;
            }
            
            // 计算从上一帧到现在的时间差
            const elapsed = timestamp - lastTimestamp;
            lastTimestamp = timestamp;
            
            // 基于60fps调整动画速度
            const frameAdjustment = elapsed / 16.67; // 60fps下一帧约16.67ms
            const speed = Math.min(0.3, animationSpeed * frameAdjustment); // 限制最大速度，防止跳变
            
            // 计算本帧的位置（线性插值）
            let completed = true; // 判断是否所有属性都已达到目标值
            
            // 水平位置动画
            const leftRemaining = targetLeft - animCurrentLeft;
            if (Math.abs(leftRemaining) > 0.5) { // 设置阈值，避免无限接近
                animCurrentLeft += leftRemaining * speed;
                completed = false;
            } else {
                animCurrentLeft = targetLeft;
            }
            
            // 垂直位置动画
            const topRemaining = targetTop - animCurrentTop;
            if (Math.abs(topRemaining) > 0.5) {
                animCurrentTop += topRemaining * speed;
                completed = false;
            } else {
                animCurrentTop = targetTop;
            }
            
            // 应用当前帧的位置
            applyPosition(Math.round(animCurrentLeft), Math.round(animCurrentTop));
            
            // 如果动画完成，则清理并触发回调
            if (completed) {
                window._positionAnimationId = null;
                
                // 确保最终值精确匹配目标值
                applyPosition(targetLeft, targetTop);
                
                // 触发回调
                if (typeof callback === 'function') {
                    callback({
                        left: targetLeft,
                        top: targetTop,
                        mode: positionMode
                    });
                }
                
                return;
            }
            
            // 继续下一帧动画
            window._positionAnimationId = requestAnimationFrame(animate);
        }
        
        // 助手函数：应用位置并更新UI
        function applyPosition(left, top) {
            // 设置新位置
            canvas.style.left = left + 'px';
            canvas.style.top = top + 'px';
            
            // 更新全局位置变量
            xOffset = left;
            yOffset = top;
            
            // 更新UI控件
            updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, xOffset, left);
            updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, yOffset, top);
        }
        
        // 启动动画
        window._positionAnimationId = requestAnimationFrame(animate);
        
        // 返回目标位置信息
        return {
            left: targetLeft,
            top: targetTop,
            mode: positionMode,
            animated: true
        };
    }

    /**
     * 一键调整数字人位置和大小，同时执行动画
     * @param {string} positionMode - 定位模式: 'left-bottom', 'right-bottom', 'center', 'bottom'
     * @param {number} width - 目标宽度
     * @param {number} height - 目标高度(如果为null，会根据当前比例自动计算)
     * @param {number} [marginX=0] - X轴边距(像素)
     * @param {number} [marginY=0] - Y轴边距(像素)
     * @param {number|null} [animationSpeed=0.1] - 动画速度，null或0表示瞬间变化
     * @param {Function} [callback=null] - 动画完成后的回调函数
     * @returns {Object} 包含位置和尺寸信息的对象
     */
    function positionAndResizeDigitalHuman(positionMode, width, height = null, marginX = 0, marginY = 0, animationSpeed = 0.1, callback = null) {
        // 检查参数
        if (!positionMode || !width) {
            console.error("缺少必要参数");
            return null;
        }
        
        // 从els对象获取DOM元素
        const canvas = els.canvas;
        const mediaElement = els.mediaElement;
        
        // 获取canvas当前尺寸和位置
        const currentWidth = parseInt(canvas.style.width) || initialWidth;
        const currentHeight = parseInt(canvas.style.height) || initialHeight;
        const currentLeft = parseInt(canvas.style.left) || 0;
        const currentTop = parseInt(canvas.style.top) || 0;
        
        // 计算目标高度（如果未指定）
        let targetHeight = height;
        if (targetHeight === null) {
            // 使用当前比例计算高度
            const currentRatio = currentHeight / currentWidth;
            targetHeight = Math.round(width * currentRatio);
        }
        
        // 获取容器尺寸
        const containerRect = mediaElement.getBoundingClientRect();
        const containerWidth = containerRect.width;
        const containerHeight = containerRect.height;
        
        // 计算目标位置
        let targetLeft, targetTop;
        
        switch (positionMode) {
            case 'left-bottom':
                // 左下角定位 - canvas的左下角与容器左下角对齐(考虑边距)
                targetLeft = marginX;
                targetTop = containerHeight - targetHeight - marginY;
                console.log("左下角定位:", targetLeft, targetTop);
                break;
                
            case 'right-bottom':
                // 右下角定位 - canvas的右下角与容器右下角对齐(考虑边距)
                targetLeft = containerWidth - width - marginX;
                targetTop = containerHeight - targetHeight - marginY;
                console.log("右下角定位:", targetLeft, targetTop);
                break;
                
            case 'bottom':
                // 底部居中 - canvas底边居中对齐容器底边(考虑边距)
                targetLeft = (containerWidth - width) / 2;
                targetTop = containerHeight - targetHeight - marginY;
                console.log("底部居中定位:", targetLeft, targetTop);
                break;
                
            case 'center':
            default:
                // 完全居中 - canvas中心与容器中心对齐
                targetLeft = (containerWidth - width) / 2;
                targetTop = (containerHeight - targetHeight) / 2;
                console.log("中心定位:", targetLeft, targetTop);
                break;
        }
        
        // 确保位置为整数，避免模糊
        targetLeft = Math.round(targetLeft);
        targetTop = Math.round(targetTop);
        
        // 计算渲染尺寸（考虑最大分辨率限制）
        let renderWidth = width;
        let renderHeight = targetHeight;
        
        if (renderWidth > maxCanvasResolution || renderHeight > maxCanvasResolution) {
            const scaleFactor = maxCanvasResolution / Math.max(renderWidth, renderHeight);
            renderWidth = Math.floor(renderWidth * scaleFactor);
            renderHeight = Math.floor(renderHeight * scaleFactor);
        }
        
        // 检查变化幅度
        const sizeChangeTooSmall = Math.abs(width - currentWidth) < 2 && Math.abs(targetHeight - currentHeight) < 2;
        const positionChangeTooSmall = Math.abs(targetLeft - currentLeft) < 2 && Math.abs(targetTop - currentTop) < 2;
        
        // 如果变化很小或明确指定不使用动画，则直接应用
        if ((sizeChangeTooSmall && positionChangeTooSmall) || animationSpeed === 0 || animationSpeed === null) {
            // 应用尺寸和位置
            canvas.style.width = width + 'px';
            canvas.style.height = targetHeight + 'px';
            canvas.style.left = targetLeft + 'px';
            canvas.style.top = targetTop + 'px';
            
            // 更新全局变量
            customWidth = width;
            customHeight = targetHeight;
            xOffset = targetLeft;
            yOffset = targetTop;
            
            // 更新UI控件
            updateSliderAndInput(els.customWidthSlider, els.customWidthValue, customWidth, width);
            updateSliderAndInput(els.customHeightSlider, els.customHeightValue, customHeight, targetHeight);
            updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, xOffset, targetLeft);
            updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, yOffset, targetTop);
            
            // 设置实际渲染尺寸
            if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
                canvas.width = renderWidth;
                canvas.height = renderHeight;
            }
            
            // 触发回调
            if (typeof callback === 'function') {
                callback({
                    width: width,
                    height: targetHeight,
                    left: targetLeft,
                    top: targetTop,
                    renderWidth: renderWidth,
                    renderHeight: renderHeight,
                    mode: positionMode,
                    previousWidth: currentWidth,
                    previousHeight: currentHeight,
                    previousLeft: currentLeft,
                    previousTop: currentTop
                });
            }
            
            return {
                width: width,
                height: targetHeight,
                left: targetLeft,
                top: targetTop,
                renderWidth: renderWidth,
                renderHeight: renderHeight,
                mode: positionMode,
                previousWidth: currentWidth,
                previousHeight: currentHeight,
                previousLeft: currentLeft,
                previousTop: currentTop,
                animated: false
            };
        }
        
        // 避免多个动画同时运行
        if (window._combinedAnimationId) {
            cancelAnimationFrame(window._combinedAnimationId);
            window._combinedAnimationId = null;
        }
        
        // 动画相关变量
        let lastTimestamp = null;
        let animCurrentWidth = currentWidth;
        let animCurrentHeight = currentHeight;
        let animCurrentLeft = currentLeft;
        let animCurrentTop = currentTop;
        
        // 动画函数
        function animateCombined(timestamp) {
            if (!lastTimestamp) {
                lastTimestamp = timestamp;
            }
            
            // 计算从上一帧到现在的时间差
            const elapsed = timestamp - lastTimestamp;
            lastTimestamp = timestamp;
            
            // 基于60fps调整动画速度
            const frameAdjustment = elapsed / 16.67; // 60fps下一帧约16.67ms
            const speed = Math.min(0.3, animationSpeed * frameAdjustment); // 限制最大速度，防止跳变
            
            // 计算本帧的尺寸和位置（线性插值）
            let completed = true; // 判断是否所有属性都已达到目标值
            
            // 宽度动画
            const widthRemaining = width - animCurrentWidth;
            if (Math.abs(widthRemaining) > 0.5) {
                animCurrentWidth += widthRemaining * speed;
                completed = false;
            } else {
                animCurrentWidth = width;
            }
            
            // 高度动画
            const heightRemaining = targetHeight - animCurrentHeight;
            if (Math.abs(heightRemaining) > 0.5) {
                animCurrentHeight += heightRemaining * speed;
                completed = false;
            } else {
                animCurrentHeight = targetHeight;
            }
            
            // 左侧位置动画
            const leftRemaining = targetLeft - animCurrentLeft;
            if (Math.abs(leftRemaining) > 0.5) {
                animCurrentLeft += leftRemaining * speed;
                completed = false;
            } else {
                animCurrentLeft = targetLeft;
            }
            
            // 顶部位置动画
            const topRemaining = targetTop - animCurrentTop;
            if (Math.abs(topRemaining) > 0.5) {
                animCurrentTop += topRemaining * speed;
                completed = false;
            } else {
                animCurrentTop = targetTop;
            }
            
            // 应用当前帧的尺寸和位置
            canvas.style.width = Math.round(animCurrentWidth) + 'px';
            canvas.style.height = Math.round(animCurrentHeight) + 'px';
            canvas.style.left = Math.round(animCurrentLeft) + 'px';
            canvas.style.top = Math.round(animCurrentTop) + 'px';
            
            // 更新全局变量
            customWidth = Math.round(animCurrentWidth);
            customHeight = Math.round(animCurrentHeight);
            xOffset = Math.round(animCurrentLeft);
            yOffset = Math.round(animCurrentTop);
            
            // 更新UI控件
            updateSliderAndInput(els.customWidthSlider, els.customWidthValue, customWidth, customWidth);
            updateSliderAndInput(els.customHeightSlider, els.customHeightValue, customHeight, customHeight);
            updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, xOffset, xOffset);
            updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, yOffset, yOffset);
            
            // 如果动画完成，则清理并触发回调
            if (completed) {
                window._combinedAnimationId = null;
                
                // 确保最终值精确匹配目标值
                canvas.style.width = width + 'px';
                canvas.style.height = targetHeight + 'px';
                canvas.style.left = targetLeft + 'px';
                canvas.style.top = targetTop + 'px';
                
                // 更新全局变量
                customWidth = width;
                customHeight = targetHeight;
                xOffset = targetLeft;
                yOffset = targetTop;
                
                // 更新UI控件（确保最终值准确）
                updateSliderAndInput(els.customWidthSlider, els.customWidthValue, customWidth, width);
                updateSliderAndInput(els.customHeightSlider, els.customHeightValue, customHeight, targetHeight);
                updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, xOffset, targetLeft);
                updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, yOffset, targetTop);
                
                // 最后设置实际渲染尺寸
                if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
                    canvas.width = renderWidth;
                    canvas.height = renderHeight;
                }
                
                // 触发回调
                if (typeof callback === 'function') {
                    callback({
                        width: width,
                        height: targetHeight,
                        left: targetLeft,
                        top: targetTop,
                        renderWidth: renderWidth,
                        renderHeight: renderHeight,
                        mode: positionMode,
                        previousWidth: currentWidth,
                        previousHeight: currentHeight,
                        previousLeft: currentLeft,
                        previousTop: currentTop
                    });
                }
                
                return;
            }
            
            // 继续下一帧动画
            window._combinedAnimationId = requestAnimationFrame(animateCombined);
        }
        
        // 启动动画
        window._combinedAnimationId = requestAnimationFrame(animateCombined);
        
        // 返回目标信息（动画中的实际值会逐渐接近这些值）
        return {
            width: width,
            height: targetHeight,
            left: targetLeft,
            top: targetTop,
            renderWidth: renderWidth,
            renderHeight: renderHeight,
            mode: positionMode,
            previousWidth: currentWidth,
            previousHeight: currentHeight,
            previousLeft: currentLeft,
            previousTop: currentTop,
            animated: true
        };
    }

    /**
     * 计算并设置Canvas居中位置
     */
    function centerCanvasInContainer() {
        // 从els对象获取DOM元素
        const canvas = els.canvas;
        const mediaElement = els.mediaElement;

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
        updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, xOffset, centerX);
        updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, yOffset, centerY);


        // 更新xOffset和yOffset变量
        xOffset = centerX;
        yOffset = centerY;

        return { x: centerX, y: centerY };
    }

    /**
     * 当窗口大小改变时，确保设置面板保持在视口内
     * @param {HTMLElement} element - 需要调整位置的元素
     * @param {number} margin - 边距，确保元素不会完全贴边
     */
    function windowResizeHandler(element, margin = 20) {
        // 如果模态框未显示，则不处理
        if (element.style.display === 'none') return;
        
        // 获取窗口尺寸
        const windowWidth = window.innerWidth;
        const windowHeight = window.innerHeight;
        
        // 获取元素的当前位置和大小
        const rect = element.getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;
        
        // 计算当前元素的左侧和顶部位置
        // 注意：使用getBoundingClientRect获取的位置，而不是style.left
        let left = rect.left;
        let top = rect.top;
        
        // 保存原始位置，用于判断是否需要调整
        const originalLeft = left;
        const originalTop = top;
        
        // 检查并调整左右位置，确保在可视区域内
        if (left < margin) {
            // 左侧超出视口，调整到左侧margin位置
            left = margin;
        } else if (left + width > windowWidth - margin) {
            // 右侧超出视口，调整到右侧margin位置
            left = windowWidth - width - margin;
        }
        
        // 检查并调整上下位置，确保在可视区域内
        if (top < margin) {
            // 顶部超出视口，调整到顶部margin位置
            top = margin;
        } else if (top + height > windowHeight - margin) {
            // 底部超出视口，调整到底部margin位置
            top = windowHeight - height - margin;
        }
        
        // 如果元素比窗口还大，则优先显示上部和左部
        if (width > windowWidth - margin * 2) {
            left = margin;
        }
        
        if (height > windowHeight - margin * 2) {
            top = margin;
        }
        
        // 只有当位置需要变化时才更新样式
        if (left !== originalLeft || top !== originalTop) {
            console.log(`调整设置面板位置: ${originalLeft},${originalTop} -> ${left},${top}`);
            
            // 更新元素位置（使用绝对定位，确保不受其他因素影响）
            element.style.left = left + 'px';
            element.style.top = top + 'px';
        
        // 清除可能冲突的right/bottom样式
        element.style.right = 'auto';
        element.style.bottom = 'auto';
        }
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
        els.musicPlayer.volume = els.volumeSlider.value / 100;
        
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
        els.prevTrackBtn.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polygon points="19 20 9 12 19 4 19 20"></polygon>
                <line x1="5" y1="19" x2="5" y2="5"></line>
            </svg>
        `;
        
        // 下一曲按钮图标 - 优化居中
        els.nextTrackBtn.innerHTML = `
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
        els.musicFileInput.value = '';
    }

    // 更新播放列表显示
    function updatePlaylistDisplay() {
        // 清空原始select元素
        els.musicPlaylist.innerHTML = '';
        
        // 清空自定义列表元素
        els.musicPlaylistUl.innerHTML = '';
        
        // 添加新选项
        if (playlist.length === 0) {
            // 如果播放列表为空，显示提示信息
            const emptyItem = document.createElement('li');
            emptyItem.className = 'playlist-empty-message';
            emptyItem.style.cssText = 'padding: 10px; text-align: center; color: var(--text-secondary);';
            emptyItem.textContent = '播放列表为空';
            els.musicPlaylistUl.appendChild(emptyItem);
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
                els.musicPlaylist.appendChild(option);
                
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
                        const prevSelected = els.musicPlaylistUl.querySelector('.playlist-item.selected');
                        if (prevSelected) {
                            prevSelected.classList.remove('selected');
                        }
                        
                        li.classList.add('selected');
                        selectedItemIndex = index;
                        
                        // 同步更新select的选中项
                        els.musicPlaylist.selectedIndex = index;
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
                
                els.musicPlaylistUl.appendChild(li);
            });
        }
    }

    // 播放指定曲目
    function playTrack(index) {
        if (index < 0 || index >= playlist.length) return;
        
        // 检查是否有URL可播放
        if (!playlist[index].url) {
            els.nowPlayingInfo.textContent = `无法播放:「${playlist[index].name}」- 请先选择音乐文件恢复播放列表`;
            return;
        }
        
        currentTrackIndex = index;
        const track = playlist[index];
        
        // 设置音频源
        els.musicPlayer.src = track.url;
        els.musicPlayer.load();
        
        // 开始播放
        els.musicPlayer.play()
            .then(() => {
                isPlaying = true;
                updatePlayPauseButton();
                els.nowPlayingInfo.textContent = `正在播放: ${track.name}`;
                updatePlaylistDisplay();
                
                // 重置循环计数器
                loopCounter = 0;
            })
            .catch(error => {
                console.error('播放失败:', error);
                els.nowPlayingInfo.textContent = `播放失败: ${error.message}`;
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
                els.musicPlayer.pause();
                isPlaying = false;
                updatePlayPauseButton();
            } else {
                els.musicPlayer.play()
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
            els.playPauseBtn.innerHTML = `
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="6" y="4" width="4" height="16"></rect>
                    <rect x="14" y="4" width="4" height="16"></rect>
                </svg>
            `;
        } else {
            els.playPauseBtn.innerHTML = `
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
        const loopMode = els.loopModeSelect.value;
        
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
        if (els.musicPlayer.duration) {
            const percent = (els.musicPlayer.currentTime / els.musicPlayer.duration) * 100;
            els.progressBar.style.width = percent + '%';
            els.progressSlider.value = percent;
            
            // 更新时间显示
            els.currentTimeDisplay.textContent = formatTime(els.musicPlayer.currentTime);
            els.totalTimeDisplay.textContent = formatTime(els.musicPlayer.duration);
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
        const loopMode = els.loopModeSelect.value;
        const loopCount = parseInt(els.loopCountInput.value);
        const loopInterval = parseInt(els.loopIntervalInput.value);
        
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
                    els.musicPlayer.currentTime = 0;
                    els.musicPlayer.play()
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
        els.volumeSlider.addEventListener('input', function() {
            const volume = this.value;
            els.musicPlayer.volume = volume / 100;
            els.volumeValue.textContent = volume + '%';
        });
        
        // 进度条更新
        els.musicPlayer.addEventListener('timeupdate', updateProgress);
        
        // 进度条拖动
        els.progressSlider.addEventListener('input', function() {
            const seekTime = (els.musicPlayer.duration * this.value) / 100;
            els.musicPlayer.currentTime = seekTime;
        });
        
        // 播放完成事件
        els.musicPlayer.addEventListener('ended', handleTrackEnd);
        
        // 播放/暂停按钮
        els.playPauseBtn.addEventListener('click', togglePlayPause);
        
        // 上一曲按钮
        els.prevTrackBtn.addEventListener('click', playPreviousTrack);
        
        // 下一曲按钮
        els.nextTrackBtn.addEventListener('click', playNextTrack);
        
        // 文件选择事件
        els.musicFileInput.addEventListener('change', handleFileSelect);
        
        // 播放选中按钮
        els.playSelectedBtn.addEventListener('click', function() {
            // 如果使用新UI中的选中项
            if (selectedItemIndex !== -1) {
                playTrack(selectedItemIndex);
                return;
            }
            
            // 兼容旧逻辑：使用select的选中项
            const selectedIndex = els.musicPlaylist.selectedIndex;
            if (selectedIndex !== -1) {
                playTrack(selectedIndex);
            }
        });
        
        // 移除选中按钮
        els.removeSelectedBtn.addEventListener('click', function() {
            // 如果使用新UI中的选中项
            let selectedIndex = selectedItemIndex;
            
            // 如果没有通过新UI选择，则使用select的选中项
            if (selectedIndex === -1) {
                selectedIndex = els.musicPlaylist.selectedIndex;
            }
            
            if (selectedIndex !== -1) {
                // 如果移除的是当前播放的曲目
                if (selectedIndex === currentTrackIndex) {
                    els.musicPlayer.pause();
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
        els.clearPlaylistBtn.addEventListener('click', function() {
            playlist = [];
            currentTrackIndex = -1;
            selectedItemIndex = -1; // 重置选中索引
            els.musicPlayer.pause();
            isPlaying = false;
            updatePlayPauseButton();
            updatePlaylistDisplay();
            els.nowPlayingInfo.textContent = '未播放任何音乐';
            
            // 保存播放列表到localStorage
            savePlaylistToStorage();
        });
    }
    //#endregion 变量方法结束
    
    
    //#region 数字人基础板块方法调用部分
    initializeDHModules();
    initPlayer();
    
    //#endregion 事件绑定部分结束

    //#region 测试部分待移除代码
    // start();
    //#endregion
});