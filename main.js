import { elements, domInit } from './js/core/dom.js'
const els = elements;
import WebSocketManager, { 
    createConnection,
    CONNECTION_STATES 
} from './utils/websocket.js';
import * as webrtc from './js/core/webrtc.js';
import * as webgl from './js/core/webgl.js';
import * as storage from './utils/storage.js';
import * as request from './utils/http.js';
import { detectDominantColor, rgbToHex, hexToRgb } from './utils/graphics.js';

// 定义连接类型常量
const CONNECTION_TYPES = {
    DIGITAL_HUMAN: 'dh',
    REMOTE_CONTROL: 'oc',
    SPEECH_RECOGNITION: 'asr'
};

// 存储WebSocket连接实例
let ocConnection = null;
let dhConnection = null;
let asrConnection = null;

// 全局拖动状态变量
window.isDragging = false;
window.activeDragInstanceId = null;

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

    //#region 系统基础板块变量定义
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
    let dhSize = {
        width: 0,
        height: 0
    };
    let isRatioLocked = false;
    let videoRatioWidth = null;
    let videoRatioHeight = null;
        
    // 新增：最大画布渲染分辨率限制
    let maxCanvasResolution = 16384; // 限制最大边长为16k大屏的像素

    // 视频处理参数
    let dhOffset = {
        x: 0,
        y: 0
    };
    let isFirstFrame = true;
    let bgColorRGB = null;
    let tolerance = 50; // 容差，建议 0-50 之间，最佳效果在 40~50 之间
    let antiAliasingStrength = 0; // 抗锯齿强度，建议 0.1-1.0 之间，推荐关闭
    let useGreenScreen = false;
    let inputBgColorHex = false;
    let dhPreviousSizeAndPosition = {
        previousWidth: 0,
        previousHeight: 0,
        previousLeft: 0,
        previousTop: 0
    };

    // let audioDelay = 0; // 音频延迟，不成熟，取消使用

    let initialWidth = 0;
    let initialHeight = 0;

    // 视频原始比例
    let aspectRatio = null;
    let customRatioLocked = false;
    // 数字人画布比例
    let customAspectRatio = null;
    let currentAspectRatio = null;
    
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
    let settingsModalOffset = {
        x: 0,
        y: 0
    }; // 模态框的偏移坐标
    let requestId; // ui 控制响应id

    // 数字人拖动
    let isSpacePressed = false;
    let isDragging = false;
    let isAltPressed = false;
    let isDraggingBg = false;
    let offsetX, offsetY;

    // 背景缩放相关变量
    let originalWidth = 0;
    let originalHeight = 0;
    let currentScale = 1;
    let scaleFactor = 0.1;
    let bgScale = null;
    let bgOffset = {
        x: null,
        y: null
    };
    let bgWidth = null;
    let bgHeight = null;
    let bgFit = "cover";

    // 系统 ui 元素
    let useBehindUi = false;
    let useBehindUiTime = 0;
    let uiHideTimer = null;

    // 人脸识别框相关变量
    let faceDetectionContainer = null;

    // 无人直播相关变量
    let nbLivePath = null;

    // 对话框相关变量
    let chatModalResetStyle = null;
    let chatModalOpacity = 0.95;
    let containerOpacity = 0.95;
    let messageOpacity = 0.95;
    // 存储原始RGB颜色值
    let originalModalRGB = '255, 255, 255';
    let originalHeaderRGB = '74, 144, 226';
    let originalContainerRGB = '255, 255, 255';
    let originalSystemMessageRGB = '240, 240, 240';
    let originalUserMessageRGB = '74, 144, 226';
    let chatModalOffset = {
        x: 0,
        y: 0
    };
    let chatModalSize = {
        width: 0,
        height: 0
    };

    let fontSize = 0;

    // element 元素打包
    let dhOffsetElements = {
        xOffsetSlider: els.xOffsetSlider,
        xOffsetValue: els.xOffsetValue,
        yOffsetSlider: els.yOffsetSlider,
        yOffsetValue: els.yOffsetValue
    };

    let dhSizeElements = {
        widthSlider: els.customWidthSlider,
        widthValue: els.customWidthValue,
        heightSlider: els.customHeightSlider,
        heightValue: els.customHeightValue
    };

    let dhOffsetAndSizeElements = {
        ...dhOffsetElements,
        ...dhSizeElements
    };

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

                        // 获取视频原始比例
                        aspectRatio = videoRatioWidth / videoRatioHeight;
                        customAspectRatio = aspectRatio;

                        console.log("视频原始尺寸:", videoRatioWidth, "x", videoRatioHeight);
                    }

                    // 根据锁定比例和宽度调整高度
                    if (isRatioLocked) {
                        dhSize.height = (dhSize.width / videoRatioWidth) * videoRatioHeight;
                    }

                    // 获取容器尺寸
                    const mediaDiv = els.mediaElement;
                    const mediaDivRect = mediaDiv.getBoundingClientRect();
                    const containerWidth = mediaDivRect.width;
                    const containerHeight = mediaDivRect.height;

                    // 计算合适的canvas尺寸，确保不超出容器
                    let canvasWidth = dhSize.width && dhSize.width > 0 ? dhSize.width : videoElement.videoWidth;
                    let canvasHeight = dhSize.height && dhSize.height > 0 ? dhSize.height : videoElement.videoHeight;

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
                        dhSize.width = canvasWidth;
                        dhSize.height = canvasHeight;

                        // 更新滑块值
                        dhSize.width = updateSliderAndInput(els.customWidthSlider, els.customWidthValue, canvasWidth);
                        dhSize.height = updateSliderAndInput(els.customHeightSlider, els.customHeightValue, canvasHeight);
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
                    dhOffset.x = updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, centerX);
                    dhOffset.y = updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, centerY);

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

        // 连接OC服务器
        try {
            await connectOCServer();
        } catch (error) {
            console.error('连接OC服务器失败:', error);
            showToast('连接OC服务器失败: ' + error.message, 'error');
        }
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

        try {
            disconnectAllConnections();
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
        if (isRatioLocked && customAspectRatio) {
            // 使用自定义比例而不是原始视频比例
            dhSize.height = Math.round(dhSize.width / customAspectRatio);
        }

        // 计算显示尺寸
        const displayWidth = dhSize.width && dhSize.width > 0 ? dhSize.width : videoElement.videoWidth;
        const displayHeight = dhSize.height && dhSize.height > 0 ? dhSize.height : videoElement.videoHeight;

        // 计算渲染尺寸（限制最大分辨率）
        let renderWidth = displayWidth;
        let renderHeight = displayHeight;
        
        // 如果任一维度超过最大分辨率，则进行等比例缩放
        if (renderWidth > maxCanvasResolution || renderHeight > maxCanvasResolution) {
            const scaleFactor = maxCanvasResolution / Math.max(renderWidth, renderHeight);
            renderWidth = Math.floor(renderWidth * scaleFactor);
            renderHeight = Math.floor(renderHeight * scaleFactor);
        }

        // 获取canvas元素
        const canvas = els.canvas;
        
        // 检查尺寸是否需要更新
        const sizeChanged = canvas.width !== renderWidth || 
                           canvas.height !== renderHeight || 
                           canvas.style.width !== displayWidth + 'px' || 
                           canvas.style.height !== displayHeight + 'px';

        // const offsetChanged = canvas.style.left !== dhOffset.x + 'px' || 
        //                      canvas.style.top !== dhOffset.y + 'px';
        
        // 更新渲染尺寸和显示尺寸
        if (sizeChanged) {
            // 获取当前位置，用于保持中心点不变
            const currentLeft = canvas.style.left ? parseInt(canvas.style.left) : 0;
            const currentTop = canvas.style.top ? parseInt(canvas.style.top) : 0;
            const currentWidth = canvas.style.width ? parseInt(canvas.style.width) : displayWidth;
            const currentHeight = canvas.style.height ? parseInt(canvas.style.height) : displayHeight;
            
            // 计算中心点偏移
            const widthDiff = displayWidth - currentWidth;
            const heightDiff = displayHeight - currentHeight;
            const newLeft = currentLeft - (widthDiff / 2);
            const newTop = currentTop - (heightDiff / 2);
            
            // 直接设置渲染尺寸
        canvas.width = renderWidth;
        canvas.height = renderHeight;
            
            // 更新显示尺寸
        canvas.style.width = displayWidth + 'px';
        canvas.style.height = displayHeight + 'px';
            
            // 保持中心点不变
            canvas.style.left = Math.round(newLeft) + 'px';
            canvas.style.top = Math.round(newTop) + 'px';
            
            // 更新全局变量
            // customWidth = displayWidth;
            // customHeight = displayHeight;
            // dhOffset.x = Math.round(newLeft);
            // dhOffset.y = Math.round(newTop);
            
            // 更新UI控件
            
            dhSize.width = updateSliderAndInput(els.customWidthSlider, els.customWidthValue, dhSize.width);
            dhSize.height = updateSliderAndInput(els.customHeightSlider, els.customHeightValue, dhSize.height);
            dhOffset.x = updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, Math.round(newLeft));
            dhOffset.y = updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, Math.round(newTop));
            
            console.log('Canvas尺寸已更新:', displayWidth, 'x', displayHeight, '位置:', dhOffset.x, ',', dhOffset.y);
        }

        // if (offsetChanged) {
        //     canvas.style.left = dhOffset.x + 'px';
        //     canvas.style.top = dhOffset.y + 'px';
        //     console.log('位置已更新:', dhOffset.x, ',', dhOffset.y);
        // }

        // setupCanvasSize(renderWidth, renderHeight, true, true, maxCanvasResolution, 'center', null);
        
        // 首帧时检测背景颜色
        if (isFirstFrame) {
            // 创建临时Canvas来分析视频帧
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = renderWidth;
            tempCanvas.height = renderHeight;
            const tempCtx = tempCanvas.getContext('2d');
            
            // 在临时Canvas上绘制第一帧
            tempCtx.drawImage(videoElement, 0, 0, renderWidth, renderHeight);
            
            // 使用优化的背景颜色检测方法
            bgColorRGB = detectDominantColor(tempCtx, renderWidth, renderHeight);
            inputBgColorHex = rgbToHex(bgColorRGB.r, bgColorRGB.g, bgColorRGB.b);
            isFirstFrame = false;
        } else {
            // 每帧都更新背景颜色，确保实时反映用户的颜色选择
            bgColorRGB = hexToRgb(inputBgColorHex);
        }

        // 使用WebGL进行绿幕处理
        webgl.webglDrawFrame(videoElement, renderWidth, renderHeight, bgColorRGB, tolerance, antiAliasingStrength);

        // 计算帧处理时间
        frameProcessingTime = performance.now() - startTime;

        // 继续绘制下一帧
        animationFrameId = requestAnimationFrame(drawFrame);
    }

    async function connectDigitalHuman() {
        if (!els.sessionId) {
            console.error('缺少sessionId,无法创建数字人连接');
            return;
        }
    
        try {
            if (!dhConnection) {
                dhConnection = createConnection(CONNECTION_TYPES.DIGITAL_HUMAN, {
                    debug: true,
                    onConnected: (data) => {
                        console.log('数字人连接成功:', data);
                    },
                    onDisconnected: (data) => {
                        console.log('数字人连接断开:', data);
                    },
                    onError: (error) => {
                        console.error('数字人连接错误:', error);
                    },
                    onMessage: (data) => {
                        console.log('收到数字人消息:', data);
                    }
                });
            }
    
            const url = `${window.wsProtocol}://${window.host}/ws_ai?sessionid=${els.sessionId}`;
            await dhConnection.connect(url);
        } catch (error) {
            console.error('创建数字人连接失败:', error);
            throw error;
        }
    }

    // 创建远程控制WebSocket连接
    async function connectOCServer() {
        try {
            if (!ocConnection) {
                ocConnection = createConnection(CONNECTION_TYPES.REMOTE_CONTROL, {
                    debug: true,
                    onConnecting: (data) => {
                        console.log('远程控制连接中:', data);
                        updateOCStatusHTML('<span style="color: #2ec4b6;">正在连接远程控制服务器...</span>');
                    },
                    onConnected: (data) => {
                        console.log('远程控制连接成功:', data);
                        updateOCStatusHTML('<span style="color: green;">远程控制连接成功...</span>');
                    },
                    onDisconnected: (data) => {
                        console.log('远程控制连接断开:', data);
                        updateOCStatusHTML('<span style="color: red;">远程控制连接断开...</span>');
                    },
                    onError: (error) => {
                        console.error('远程控制连接错误:', error);
                        updateOCStatusHTML('<span style="color: red;">远程控制连接错误...</span>');
                    },
                    onMessage: (data) => {
                        console.log('收到远程控制消息:', data);
                        updateOCStatusHTML(`<span style="color: blue;">收到远控消息: ${data.data.message}</span>`);
                    }
                });
            }

            const url = `${window.wsProtocol}://${window.ocHost}/ws/client`;
            await ocConnection.connect(url);
    } catch (error) {
        console.error('创建远程控制连接失败:', error);
        updateOCStatusHTML('<span style="color: red;">创建远程控制连接失败...</span>');
            throw error;
        }
    }

    // 创建ASR WebSocket连接
    async function connectASRServer() {
        try {
            if (!asrConnection) {
                asrConnection = createConnection(CONNECTION_TYPES.SPEECH_RECOGNITION, {
                    debug: true,
                    onConnecting: (data) => {
                        console.log('ASR连接中:', data);
                        updateASRStatusHTML('<span style="color: #2ec4b6;">正在连接ASR服务器...</span>');
                    },
                    onConnected: (data) => {
                        console.log('ASR连接成功:', data);
                        updateASRStatusHTML('<span style="color: green;">ASR连接成功...</span>');
                    },
                    onDisconnected: (data) => {
                        console.log('ASR连接断开:', data);
                        updateASRStatusHTML('<span style="color: red;">ASR连接断开...</span>');
                    },
                    onError: (error) => {
                        console.error('ASR连接错误:', error);
                        updateASRStatusHTML('<span style="color: red;">ASR连接错误...</span>');
                    },
                    onMessage: (data) => {
                        console.log('收到ASR消息:', data);
                        updateASRStatusHTML('<span style="color: blue;">收到ASR消息...</span>');
                    }
                });
            }

            const url = `wss://${window.asrHost}/ws/client`;
            await asrConnection.connect(url);
        } catch (error) {
            console.error('创建ASR连接失败:', error);
            updateASRStatusHTML('<span style="color: red;">创建ASR连接失败...</span>');
            throw error;
        }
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

    function clearNbLivePath() {
        els.nbLivePathInput.value = '';
    }


    // 处理消息发送逻辑
    async function handleMessageSend() {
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
            const res = await sendChatMessageToServer(message, type, sessionId, interrupt);

            if (res.code === 0) {
                // 清空输入框
                clearMessageInput();
            }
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

    async function submitNbLivePath() {
        if (!nbLivePath) {
            showToast('请输入文件夹路径!', 'error');
            return;
        }
        const res = await submitNbPathSubmitToServer(nbLivePath);
        if (res.code === 0) {
            showToast('提交成功!');
            clearNbLivePath();
        } else {
            showToast('提交失败: ' + res.message, 'error');
        }
    }

    async function submitNbPathSubmitToServer(path) {
        // const path = els.nbLivePath.value;
        const data = await request.httpPost('/nblivepath', {
            sessionid: els.sessionId,
            path: path
        });

        console.log('后端响应:', data);

        return data;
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
        
        els.forEach(el => {
            if (animate) {
                el.style.transition = `opacity ${fadeTime}ms ease`;
                el.style.opacity = '0';
                
                setTimeout(() => {
                    el.innerHTML = '';
                    el.classList.remove('active');
                    el.style.opacity = '';
                    el.style.transform = '';
                    el.style.transition = '';
                }, fadeTime);
            } else {
                el.style.opacity = '0';
                el.innerHTML = '';
                el.classList.remove('active');
                el.style.opacity = '';
                el.style.transform = '';
                el.style.transition = '';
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

        // mediaElement.style.position = "absolute";
        // mediaElement.style.zIndex = "1";
        // mediaElement.style.pointerEvents = "auto";
        
        // 给容器添加拖动功能，只在Alt键按下时激活
        // addDraggingEventHandle(
        //     mediaElement,             // 拖动元素
        //     mediaElement,             // 拖动把手(用容器本身)
        //     bgOffset,                     // offsetX
        //     false,                 // 不检查边界
        //     'draggable',        // 可拖动时添加的类
        //     'dragging',         // 拖动时添加的类
        //     () => isAltPressed,    // 只在Alt键按下时允许拖动
        //     null,
        //     els.bgXOffsetSlider,   // X轴滑块
        //     els.bgYOffsetSlider,   // Y轴滑块
        //     els.bgXOffsetValue,    // X轴输入框
        //     els.bgYOffsetValue,    // Y轴输入框
        //     true
        // );

        document.addEventListener('mousedown', function(e) {
            if (isAltPressed) {
                // 记录初始鼠标位置和元素位置
                const startX = e.clientX;
                const startY = e.clientY;
                const startMarginLeft = parseInt(mediaElement.style.marginLeft || '0');
                const startMarginTop = parseInt(mediaElement.style.marginTop || '0');
                
                // 获取元素和窗口尺寸
                const elementRect = mediaElement.getBoundingClientRect();
                const elementWidth = elementRect.width;
                const elementHeight = elementRect.height;
                const windowWidth = window.innerWidth;
                const windowHeight = window.innerHeight;
                
                // 定义吸附阈值（距离边缘多少像素时触发吸附）
                const snapThreshold = 10;
                
                const handleMouseMove = function(e) {
                    // 计算偏移量
                    const deltaX = e.clientX - startX;
                    const deltaY = e.clientY - startY;
                    
                    // 计算新位置
                    let newMarginLeft = startMarginLeft + deltaX;
                    let newMarginTop = startMarginTop + deltaY;
                    
                    // 计算元素四边的位置
                    const leftEdge = newMarginLeft;
                    const rightEdge = leftEdge + elementWidth;
                    const topEdge = newMarginTop;
                    const bottomEdge = topEdge + elementHeight;
                    
                    // 检查是否靠近窗口边缘并应用吸附效果
                    
                    // 左边缘吸附
                    if (Math.abs(leftEdge) < snapThreshold) {
                        newMarginLeft = 0;
                    }
                    
                    // 右边缘吸附
                    if (Math.abs(rightEdge - windowWidth) < snapThreshold) {
                        newMarginLeft = windowWidth - elementWidth;
                    }
                    
                    // 上边缘吸附
                    if (Math.abs(topEdge) < snapThreshold) {
                        newMarginTop = 0;
                    }
                    
                    // 下边缘吸附
                    if (Math.abs(bottomEdge - windowHeight) < snapThreshold) {
                        newMarginTop = windowHeight - elementHeight;
                    }
                    
                    // 水平居中吸附
                    const horizontalCenter = windowWidth / 2 - elementWidth / 2;
                    if (Math.abs(newMarginLeft - horizontalCenter) < snapThreshold) {
                        newMarginLeft = horizontalCenter;
                    }
                    
                    // 垂直居中吸附
                    const verticalCenter = windowHeight / 2 - elementHeight / 2;
                    if (Math.abs(newMarginTop - verticalCenter) < snapThreshold) {
                        newMarginTop = verticalCenter;
                    }
                    
                    // 应用新位置
                    mediaElement.style.marginLeft = `${newMarginLeft}px`;
                    mediaElement.style.marginTop = `${newMarginTop}px`;
                    
                    // 更新UI控件
                    updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, newMarginLeft);
                    updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, newMarginTop);
                };
                
                const handleMouseUp = function() {
                    document.removeEventListener('mousemove', handleMouseMove);
                    document.removeEventListener('mouseup', handleMouseUp);
                };
                
                document.addEventListener('mousemove', handleMouseMove);
                document.addEventListener('mouseup', handleMouseUp);
                e.preventDefault();
            }
        });
        
        // 添加滚轮事件用于缩放
        document.addEventListener('wheel', function(e) {
            // 只有在Alt键按下时才处理滚轮事件
            if (isAltPressed) {
                e.preventDefault();
                // 触发背景缩放事件
                console.log('触发背景缩放事件');
                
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
                    bgScale = updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, scalePercent);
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
                            bgScale = updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, 100);
                        }
                        break;
                    default:
                        return; // 不处理其他按键
                }
                
                // 应用新位置
                mediaElement.style.marginLeft = `${offsetX}px`;
                mediaElement.style.marginTop = `${offsetY}px`;
                
                // 更新UI控件
                bgOffset.x = updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, offsetX);
                bgOffset.y = updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, offsetY);
                
                e.preventDefault();
            }
        });
        
        // 初始化UI控件状态
        bgScale = updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, 100);

        bgOffset.x = updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, 0);

        bgOffset.y = updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, 0);

        // 添加"宽度铺满"按钮事件
        els.bgFitWidth.addEventListener('click', function() {
            // 先将背景缩放比例重置同时缩放mediaElement 
            const fitType = 'cover';
            bgFit = fitType;
            bgFitHandle(mediaElement, fitType)
        });
        
        // 添加"高度铺满"按钮事件
        els.bgFitHeight.addEventListener('click', function() {
            // 先将背景缩放比例重置同时缩放mediaElement
            const fitType = 'contain';
            bgFit = fitType;
            bgFitHandle(mediaElement, fitType)
        });
        
        // 添加"高度铺满"按钮事件
        els.bgFitFill.addEventListener('click', function() {
            // 先将背景缩放比例重置同时缩放mediaElement
            const fitType = 'fill';
            bgFit = fitType;
            bgFitHandle(mediaElement, fitType)
        });
        
        // 将背景缩放滑块与媒体元素关联
        els.bgScaleSlider.addEventListener('input', function() {
            bgScale = parseInt(this.value);
            mediaElement.style.transform = `scale(${bgScale / 100})`;
            
            // 更新输入框
            bgScale = updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, this.value);
        });
        
        // 将背景X偏移滑块与媒体元素关联
        els.bgXOffsetSlider.addEventListener('input', function() {
            mediaElement.style.marginLeft = `${this.value}px`;
            
            // 更新输入框
            bgOffset.x = updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, this.value);
        });
        
        // 将背景Y偏移滑块与媒体元素关联
        els.bgYOffsetSlider.addEventListener('input', function() {
            mediaElement.style.marginTop = `${this.value}px`;
            
            // 更新输入框
            bgOffset.y = updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, this.value);
        });
        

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
     * @param {Object|number} offsets - 偏移量对象，包含x和y属性
     * @param {boolean} checkBoundary - 是否检查边界
     * @param {string} draggableClass - 可拖动时添加到把手的CSS类
     * @param {string} draggingClass - 拖动时添加到把手的CSS类
     * @param {Function} isDraggableFn - 判断是否可拖动的函数
     * @param {HTMLElement} changeOffsetElement.xOffsetSlider - X轴偏移滑块元素
     * @param {HTMLElement} changeOffsetElement.yOffsetSlider - Y轴偏移滑块元素
     * @param {HTMLElement} changeOffsetElement.xOffsetInput - X轴偏移输入框元素
     * @param {HTMLElement} changeOffsetElement.yOffsetInput - Y轴偏移输入框元素
     * @returns {Function} 清理函数，用于移除事件监听器
     */
    function addDraggingEventHandle(element, dragHandle, offsets, checkBoundary = true, draggableClass = 'draggable', draggingClass = 'dragging', isDraggableFn = () => true, changeOffsetElement) {
        // 检查输入参数
        if (!element) {
            console.error("拖动处理函数缺少必要参数");
            return false;
        }
        
        // 如果没有提供拖动把手，则使用元素本身
        dragHandle = dragHandle || element;
        
        // 确保offsets是一个有效的对象
        if (!offsets || typeof offsets !== 'object') {
            offsets = { x: 0, y: 0 };
        }
        
        // 为每个拖动实例分配唯一ID
        const dragInstanceId = Date.now() + Math.random().toString(36).substr(2, 5);
        
        // 拖动状态标记
        let dragRequestId = null;
        let originalTransition = '';
        
        // 初始应用样式
        if (draggableClass && typeof isDraggableFn === 'function' && isDraggableFn()) {
            dragHandle.classList.add(draggableClass);
        }
        
        // 重置拖动状态的辅助函数
        const resetDraggingState = function() {
            // 只有当当前拖动实例是活动的才重置
            if (window.activeDragInstanceId === dragInstanceId) {
                window.isDragging = false;
                window.activeDragInstanceId = null;
            
            // 恢复把手样式
            if (draggingClass) {
                dragHandle.classList.remove(draggingClass);
            }
            
            if (draggableClass) {
                dragHandle.classList.add(draggableClass);
            }
                
                // 恢复原始 transition
                element.style.transition = originalTransition;
            
            if (dragRequestId) {
                cancelAnimationFrame(dragRequestId);
                dragRequestId = null;
                }
            }
        };
        
        // 鼠标按下事件处理
        const handleMouseDown = function(e) {
            if (typeof isDraggableFn === 'function' && !isDraggableFn()) return;
            
            // 设置全局拖动状态和当前活动拖动实例
            window.isDragging = true;
            window.activeDragInstanceId = dragInstanceId;
            
            // 保存并禁用 transition
            originalTransition = element.style.transition;
            element.style.transition = 'none';
            
            // 添加拖动状态类到把手
            if (draggingClass) {
                if (draggableClass) dragHandle.classList.remove(draggableClass);
                dragHandle.classList.add(draggingClass);
            }
            
            // 获取元素当前位置
            const elementRect = element.getBoundingClientRect();
            
            // 计算鼠标点击位置与元素当前位置的差值
            offsets.x = e.clientX - elementRect.left;
            offsets.y = e.clientY - elementRect.top;
            
            // 防止拖动时选择其他元素
            e.preventDefault();
        };
        
        const handleMouseMove = function(e) {
            if (window.isDragging && window.activeDragInstanceId === dragInstanceId) {
                if (!dragRequestId) {
                    dragRequestId = requestAnimationFrame(() => {
                        // 直接计算新位置，不需要额外的偏移计算
                        let left = e.clientX - offsets.x;
                        let top = e.clientY - offsets.y;
                        
                        // 如果需要边界检查
                        if (checkBoundary) {
                            const windowWidth = window.innerWidth;
                            const windowHeight = window.innerHeight;
                            const elementRect = element.getBoundingClientRect();
                            
                            // 边界检查
                            left = Math.max(0, Math.min(left, windowWidth - elementRect.width));
                            top = Math.max(0, Math.min(top, windowHeight - elementRect.height));
                        }
                        
                        // 设置新位置
                        element.style.left = `${left}px`;
                        element.style.top = `${top}px`;
                        
                        // 更新滑块元素值和输入框值
                        if (changeOffsetElement) {
                            updateSliderAndInput(changeOffsetElement.xOffsetSlider, changeOffsetElement.xOffsetInput, left);
                            updateSliderAndInput(changeOffsetElement.yOffsetSlider, changeOffsetElement.yOffsetInput, top);
                        }
                        
                        dragRequestId = null;
                    });
                }
            }
        };
        
        // 鼠标释放事件处理
        const handleMouseUp = function() {
            if (window.isDragging && window.activeDragInstanceId === dragInstanceId) {
                resetDraggingState();
            }
        };
        
        // 触摸事件处理函数保持类似逻辑，不再重复
        const handleTouchStart = function(e) {
            // if (typeof isDraggableFn === 'function' && !isDraggableFn()) return; // 阻止拖动
            if (e.touches.length === 1) {
                // 设置全局拖动状态和当前活动拖动实例
                window.isDragging = true;
                window.activeDragInstanceId = dragInstanceId;
                
                originalTransition = element.style.transition;
                element.style.transition = 'none';

                // 添加拖动状态类到把手
                if (draggingClass) {
                    if (draggableClass) dragHandle.classList.remove(draggableClass);
                    dragHandle.classList.add(draggingClass);
                }
                
                // 计算触摸点与拖动把手左上角的偏移
                const touch = e.touches[0];
                const rect = dragHandle.getBoundingClientRect();
                
                // 对于使用left/top的元素，直接计算点击位置相对于元素左上角的偏移
                offsets.x = touch.clientX - rect.left;
                offsets.y = touch.clientY - rect.top;
                
                // 防止触摸时的页面滚动
                e.preventDefault();
            }
        };
        
        const handleTouchMove = function(e) {
            // 只有当前拖动实例是活动的才处理移动
            if (window.isDragging && window.activeDragInstanceId === dragInstanceId && e.touches.length === 1) {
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
                        let left = touch.clientX - offsets.x - handleOffsetLeft;
                        let top = touch.clientY - offsets.y - handleOffsetTop;
                        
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
                        
                        // 使用left/top来定位
                        element.style.left = `${left}px`;
                        element.style.top = `${top}px`;
                        
                        // 更新滑块元素值和输入框值
                        if (changeOffsetElement) {
                            updateSliderAndInput(changeOffsetElement.xOffsetSlider, changeOffsetElement.xOffsetInput, left);
                            updateSliderAndInput(changeOffsetElement.yOffsetSlider, changeOffsetElement.yOffsetInput, top);
                        }
                        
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

    // 添加拖动事件处理
    /**
     * @param element: 需要添加拖动事件的元素
     * @param offsets: 偏移量
     * @param size: 尺寸
     * @param isResize: 是否需要缩放
     * @param changeOffsetElement: 需要更新偏移量的元素
     */
    function addResizeEventHandle(element, offsets, size, isResize = () => true, changeOffsetElement, handleSize = 20,  disableElementsWhileResizing = []) {
        const isResizeFn = typeof isResize === 'function' ? isResize : () => isResize;
    
        if (!element || !offsets || !size) {
            console.error("缺少必要参数");
            return false;
        }
    
        // 定义8个方向的拖动手柄
        const directions = [
            'n', 's', 'e', 'w',  // 上下左右
            'nw', 'ne', 'sw', 'se'  // 四个角
        ];
    
        // 创建拖动手柄的样式
        const handleStyle = {
            position: 'absolute',
            width: `${handleSize}px`,
            height: `${handleSize}px`,
            backgroundColor: 'transparent',
            zIndex: 1000
        };
    
        // 定义每个方向手柄的特定样式
        const directionStyles = {
            n: { 
                top: `-${handleSize/2}px`, 
                left: '50%', 
                transform: 'translateX(-50%)', 
                cursor: 'n-resize', 
                height: `${handleSize}px`, 
                width: '100%' 
            },
            s: { 
                bottom: `-${handleSize/2}px`, 
                left: '50%', 
                transform: 'translateX(-50%)', 
                cursor: 's-resize', 
                height: `${handleSize}px`, 
                width: '100%' 
            },
            e: { 
                right: `-${handleSize/2}px`, 
                top: '50%', 
                transform: 'translateY(-50%)', 
                cursor: 'e-resize', 
                width: `${handleSize}px`, 
                height: '100%' 
            },
            w: { 
                left: `-${handleSize/2}px`, 
                top: '50%', 
                transform: 'translateY(-50%)', 
                cursor: 'w-resize', 
                width: `${handleSize}px`, 
                height: '100%' 
            },
            nw: { 
                top: `-${handleSize/2}px`, 
                left: `-${handleSize/2}px`, 
                cursor: 'nw-resize',
                width: `${handleSize}px`,
                height: `${handleSize}px`
            },
            ne: { 
                top: `-${handleSize/2}px`, 
                right: `-${handleSize/2}px`, 
                cursor: 'ne-resize',
                width: `${handleSize}px`,
                height: `${handleSize}px`
            },
            sw: { 
                bottom: `-${handleSize/2}px`, 
                left: `-${handleSize/2}px`, 
                cursor: 'sw-resize',
                width: `${handleSize}px`,
                height: `${handleSize}px`
            },
            se: { 
                bottom: `-${handleSize/2}px`, 
                right: `-${handleSize/2}px`, 
                cursor: 'se-resize',
                width: `${handleSize}px`,
                height: `${handleSize}px`
            }
        };
    
        // 创建并添加拖动手柄
        const handles = {};
        directions.forEach(dir => {
            const handle = document.createElement('div');
            Object.assign(handle.style, handleStyle, directionStyles[dir]);
            handle.className = `resize-handle resize-handle-${dir}`;
            element.appendChild(handle);
            handles[dir] = handle;
        });
    
        // 最小尺寸限制
        const minWidth = 305;
        const minHeight = 240;
    
        // 拖动状态
        let isDragging = false;
        let currentHandle = null;
        let startX = 0;
        let startY = 0;
        let startWidth = 0;
        let startHeight = 0;
        let startLeft = 0;
        let startTop = 0;
        let originalTransition = '';
    
        // 修改禁用/启用事件的辅助函数
        function disableElements() {
            if (!Array.isArray(disableElementsWhileResizing)) {
                return;
            }
            
            disableElementsWhileResizing.forEach(el => {
                if (el && el instanceof HTMLElement) {
                    // 保存原始样式
                    el._originalStyles = {
                        pointerEvents: el.style.pointerEvents,
                        userSelect: el.style.userSelect,
                        cursor: el.style.cursor
                    };
                    
                    // 应用禁用样式
                    el.style.pointerEvents = 'none';
                    el.style.userSelect = 'none';
                    el.style.cursor = 'not-allowed';
                }
            });
        }

        function enableElements() {
            if (!Array.isArray(disableElementsWhileResizing)) {
                return;
            }
            
            disableElementsWhileResizing.forEach(el => {
                if (el && el instanceof HTMLElement && el._originalStyles) {
                    // 恢复原始样式
                    el.style.pointerEvents = el._originalStyles.pointerEvents;
                    el.style.userSelect = el._originalStyles.userSelect;
                    el.style.cursor = el._originalStyles.cursor;
                    
                    // 清除临时存储的数据
                    delete el._originalStyles;
                }
            });
        }


        // 处理鼠标按下事件
        function handleMouseDown(e, direction) {
            if (!isResizeFn()) return;
            
            e.preventDefault();
            e.stopPropagation();
        
            isDragging = true;
            currentHandle = direction;
        
            // 保存并禁用 transition
            originalTransition = element.style.transition;
            element.style.transition = 'none';
    
            // 禁用指定元素的事件
            disableElements();
        
            // 记录初始状态
            startX = e.clientX;
            startY = e.clientY;
            const rect = element.getBoundingClientRect();
            startWidth = rect.width;
            startHeight = rect.height;
            startLeft = rect.left;
            startTop = rect.top;
        
            // 添加临时事件监听器
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        }
    
        // 处理鼠标移动事件
        function handleMouseMove(e) {
            if (!isDragging) return;

            e.preventDefault();
            // 在请求动画帧之前保存当前手柄的方向
            const handleDirection = currentHandle;
            if (!handleDirection) return;

            requestAnimationFrame(() => {
                // 如果在动画帧执行前已经停止拖动，则不执行更新
                if (!isDragging) return;

                const dx = e.clientX - startX;
                const dy = e.clientY - startY;
                
                let newWidth = startWidth;
                let newHeight = startHeight;
                let newLeft = startLeft;
                let newTop = startTop;

                // 使用保存的handleDirection而不是currentHandle
                if (handleDirection.includes('e')) {
                    newWidth = Math.max(minWidth, startWidth + dx);
                }
                if (handleDirection.includes('w')) {
                    newWidth = Math.max(minWidth, startWidth - dx);
                    if (newWidth !== startWidth - dx) {
                        newLeft = startLeft + (startWidth - newWidth);
                    } else {
                        newLeft = startLeft + dx;
                    }
                }
                if (handleDirection.includes('s')) {
                    newHeight = Math.max(minHeight, startHeight + dy);
                }
                if (handleDirection.includes('n')) {
                    newHeight = Math.max(minHeight, startHeight - dy);
                    if (newHeight !== startHeight - dy) {
                        newTop = startTop + (startHeight - newHeight);
                    } else {
                        newTop = startTop + dy;
                    }
                }

                // 更新元素尺寸和位置
                element.style.width = `${newWidth}px`;
                element.style.height = `${newHeight}px`;
                element.style.left = `${newLeft}px`;
                element.style.top = `${newTop}px`;

                // 更新offsets和size对象
                if (offsets) {
                    offsets.x = newLeft;
                    offsets.y = newTop;
                }
                if (size) {
                    size.width = newWidth;
                    size.height = newHeight;
                }

                // 更新关联的控制元素
                if (changeOffsetElement) {
                    if (changeOffsetElement.xOffsetSlider && changeOffsetElement.xOffsetInput) {
                        updateSliderAndInput(changeOffsetElement.xOffsetSlider, changeOffsetElement.xOffsetInput, newLeft);
                    }
                    if (changeOffsetElement.yOffsetSlider && changeOffsetElement.yOffsetInput) {
                        updateSliderAndInput(changeOffsetElement.yOffsetSlider, changeOffsetElement.yOffsetInput, newTop);
                    }
                    if (changeOffsetElement.widthSlider && changeOffsetElement.widthInput) {
                        updateSliderAndInput(changeOffsetElement.widthSlider, changeOffsetElement.widthInput, newWidth);
                    }
                    if (changeOffsetElement.heightSlider && changeOffsetElement.heightInput) {
                        updateSliderAndInput(changeOffsetElement.heightSlider, changeOffsetElement.heightInput, newHeight);
                    }
                }
            });
        }
    
        // 处理鼠标松开事件
        function handleMouseUp() {
            if (isDragging) {
                // 恢复原始 transition
                element.style.transition = originalTransition;
                
                // 重新启用指定元素的事件
                enableElements();
                
                isDragging = false;
                currentHandle = null;
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
            }
        }
    
        // 为每个手柄添加事件监听器
        Object.entries(handles).forEach(([direction, handle]) => {
            handle.addEventListener('mousedown', (e) => handleMouseDown(e, direction));
        });
    
        // 返回清理函数
        return function cleanup() {
            // 移除所有手柄
            Object.values(handles).forEach(handle => {
                handle.removeEventListener('mousedown', handleMouseDown);
                element.removeChild(handle);
            });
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

        // 如果正在拖动中，不执行缩放操作，防止位置计算错误
        if (window.isDragging) {
            return false;
        }

        if (isDraggable) {
            // 获取当前画布位置和尺寸
            let currentWidth = parseInt(element.style.width) || initialWidth;
            let currentHeight = parseInt(element.style.height) || initialHeight;
            
            // 计算新尺寸
            let newWidth, newHeight;
            if (e.deltaY < 0) { // 放大 - 滚轮向上或触摸扩大
                newWidth = Math.round(currentWidth * (1 + scaleFactor));
            } else { // 缩小 - 滚轮向下或触摸收缩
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
            
            // 使用setupCanvasSize方法来设置新尺寸，并保持中心点不变
            setupCanvasSize(
                newWidth,            // 新宽度
                newHeight,           // 新高度
                true,               // 强制更新
                true,               // 限制最大尺寸
                maxCanvasResolution, // 最大高度限制
                'center',           // 锚点: 中心点
                null                // 不使用额外动画
            );
        }
    }

    function bgFitHandle(mediaElement, fitType = 'cover') {
        // 先将背景缩放比例重置同时缩放mediaElement 
        bgScale = updateSliderAndInput(els.bgScaleSlider, els.bgScaleValue, 100);
        bgOffset.x = updateSliderAndInput(els.bgXOffsetSlider, els.bgXOffsetValue, 0);
        bgOffset.y = updateSliderAndInput(els.bgYOffsetSlider, els.bgYOffsetValue, 0);
        mediaElement.style.marginLeft = bgOffset.x;
        mediaElement.style.marginTop = bgOffset.y;
        mediaElement.style.transform = `scale(${bgScale / 100})`;
        mediaElement.style.objectFit = fitType;
    }

    // 滑块及其输入数据更新逻辑通用处理
    function updateSliderAndInput(slider, input, value) {

        if (value !== null) {
        if (slider) {
            slider.value = value;
        }
        if (input) {
            input.value = value;
            }
        }

        return value;
    }

    // 隐藏UI元素的函数
    function hideUIElements() {
        if (useBehindUi) {
            els.uiElements.forEach(element => {
                if (element) {
                    element.classList.add('ui-hidden');
                }
            });
        }
    }
    // 显示UI元素的函数
    function showUIElements() {
        els.uiElements.forEach(element => {
            if (element) {
                element.classList.remove('ui-hidden');
            }
        });
        
        // 重置计时器
        if (uiHideTimer) {
            clearTimeout(uiHideTimer);
            uiHideTimer = null;
        }
        
        // 如果启用了自动隐藏，设置新的计时器
        if (useBehindUi) {
            uiHideTimer = setTimeout(hideUIElements, useBehindUiTime);
        }
    }
    // 显示提示弹窗
    function showToast(message, type = 'success', duration = 3000) {
        els.toastMessage.textContent = message;
        
        // 根据类型设置不同的背景色
        if (type === 'error') {
            els.successToast.style.backgroundColor = '#f44336';
        } else if (type === 'info') {
            els.successToast.style.backgroundColor = '#2196F3';
        } else if (type === 'warning') {
            els.successToast.style.backgroundColor = '#ff9800';
        } else {
            els.successToast.style.backgroundColor = '#4caf50';
        }
        
        // 显示弹窗
        els.successToast.style.display = 'block';
        
        // 动画显示
        setTimeout(() => {
            els.successToast.style.opacity = 1;
        }, 10);
        
        // 指定时间后消失
        setTimeout(() => {
            els.successToast.style.opacity = 0;
            
            // 等待淡出动画完成后隐藏
            setTimeout(() => {
                els.successToast.style.display = 'none';
            }, 300);
        }, duration);
    }

    // 更新OC状态HTML
    function updateOCStatusHTML(html) {
        els.statusElement.innerHTML = html;
    }

    // 更新ASR状态HTML
    function updateASRStatusHTML(html) {
        els.asrStatusElement.innerHTML = html;
    }

    // 应用主题，待整理
    // 注意这里直接用onclick事件绑定，而不是addEventListener
    function applyTheme(theme) {
        const opacity = els.modalOpacitySlider.value;
        let systemBg, systemColor, userBg, userColor;
        
        let aiAvatarSvg;
        let aiAvatars;

        switch(theme) {
            case 'light':
                els.chatModal.style.backgroundColor = `rgba(255, 255, 255, ${opacity})`;
                els.chatModalheader.style.backgroundColor = `rgba(74, 144, 226, ${opacity})`;
                els.chatModalheader.style.color = '#fff';
                els.chatContainer.style.color = '#333';
                systemBg = 'rgba(240, 240, 240, 0.9)';
                systemColor = '#333';
                userBg = 'rgba(74, 144, 226, 0.9)';
                userColor = '#fff';
                break;
            case 'dark':
                els.chatModal.style.backgroundColor = `rgba(33, 37, 41, ${opacity})`;
                els.chatModalheader.style.backgroundColor = `rgba(13, 17, 21, ${opacity})`;
                els.chatModalheader.style.color = '#fff';
                els.chatContainer.style.color = '#fff';
                systemBg = 'rgba(52, 58, 64, 0.9)';
                systemColor = '#fff';
                userBg = 'rgba(74, 144, 226, 0.9)';
                userColor = '#fff';
                break;
            case 'blue':
                els.chatModal.style.backgroundColor = `rgba(224, 247, 250, ${opacity})`;
                els.chatModalheader.style.backgroundColor = `rgba(74, 144, 226, ${opacity})`;
                els.chatModalheader.style.color = '#fff';
                els.chatContainer.style.color = '#333';
                systemBg = 'rgba(240, 248, 255, 0.9)';
                systemColor = '#333';
                userBg = 'rgba(74, 144, 226, 0.9)';
                userColor = '#fff';
                // 创建新的 SVG URL，使用当前主题颜色
                aiAvatarSvg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='20' fill='rgba(74, 144, 226, 0.9)'/%3E%3Ctext x='20' y='26' text-anchor='middle' fill='white' font-size='16' font-weight='bold'%3EAI%3C/text%3E%3C/svg%3E`;

                // 更新所有 AI 头像
                aiAvatars = document.querySelectorAll('.chat-item:not(.user) .avatar');
                aiAvatars.forEach(avatar => {
                    avatar.src = aiAvatarSvg;
                });
                break;
            case 'green':
                els.chatModal.style.backgroundColor = `rgba(232, 245, 233, ${opacity})`;
                els.chatModalheader.style.backgroundColor = `rgba(76, 175, 80, ${opacity})`;
                els.chatModalheader.style.color = '#fff';
                els.chatContainer.style.color = '#333';
                systemBg = 'rgba(240, 248, 240, 0.9)';
                systemColor = '#333';
                userBg = 'rgba(76, 175, 80, 0.9)';
                userColor = '#fff';
                // 创建新的 SVG URL，使用当前主题颜色
                aiAvatarSvg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='20' fill='rgba(76, 175, 80, 0.9)'/%3E%3Ctext x='20' y='26' text-anchor='middle' fill='white' font-size='16' font-weight='bold'%3EAI%3C/text%3E%3C/svg%3E`;

                // 更新所有 AI 头像
                aiAvatars = document.querySelectorAll('.chat-item:not(.user) .avatar');
                aiAvatars.forEach(avatar => {
                    avatar.src = aiAvatarSvg;
                });
                break;
            case 'reset':
                els.chatModal.style.cssText = '';
                els.chatModal.className = 'chat-modal';
                els.chatModal.style.position = 'absolute';
                els.chatModal.style.left = '80px';
                els.chatModal.style.top = '80px';
                // 保持显示对话框
                els.chatModal.style.display = 'flex';
                els.chatModalheader.style.cssText = '';
                els.chatContainer.style.color = '';
                systemBg = 'rgba(240, 240, 240, 0.9)';
                systemColor = '#333';
                userBg = 'rgba(74, 144, 226, 0.9)';
                userColor = '#fff';
                // 让 chatModal 显示
                // 创建新的 SVG URL，使用当前主题颜色
                aiAvatarSvg = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='20' fill='rgba(74, 144, 226, 0.9)'/%3E%3Ctext x='20' y='26' text-anchor='middle' fill='white' font-size='16' font-weight='bold'%3EAI%3C/text%3E%3C/svg%3E`;

                // 更新所有 AI 头像
                aiAvatars = document.querySelectorAll('.chat-item:not(.user) .avatar');
                aiAvatars.forEach(avatar => {
                    avatar.src = aiAvatarSvg;
                });

                chatModalOpacity = updateSliderAndInput(els.chatModalOpacitySlider, els.chatModalOpacityValue, 1);
                break;
        }

        // 更新所有现有消息的样式
        const systemMessages = document.querySelectorAll('.chat-item:not(.user) .chat-message');
        const userMessages = document.querySelectorAll('.chat-item.user .chat-message');
        
        systemMessages.forEach(msg => {
            msg.style.backgroundColor = systemBg;
            msg.style.color = systemColor;
        });
        
        userMessages.forEach(msg => {
            msg.style.backgroundColor = userBg;
            msg.style.color = userColor;
        });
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
        useBehindUi = els.uiAutoHideSwitch.checked;
        useBehindUiTime = parseInt(els.uiAutoHideDelay.value);
        chatModalResetStyle = els.chatModal.style.cssText;
    }


    // 数字人基础板块控件事件绑定方法
    function addSystemEventListener() {
        
        // 监听鼠标移动事件，显示UI并重置计时器
        document.addEventListener('mousemove', function() {
            showUIElements();
        });
        // 监听触摸事件，显示UI并重置计时器
        document.addEventListener('touchstart', function() {
            showUIElements();
        });
        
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
        addDraggingEventHandle(els.settingsModal, els.dragHandle, settingsModalOffset, true, 'draggable', 'dragging');

        addDraggingEventHandle(els.canvas, els.canvas, dhOffset, false, 'draggable', 'dragging', () => isSpacePressed, dhOffsetElements);
        
        addDraggingEventHandle(els.chatModal, els.chatModalHeader, chatModalOffset, true, 'draggable', 'dragging');
        
        addResizeEventHandle(els.chatModal, chatModalOffset, chatModalSize, true, null, 20, [els.chatModalHeader]);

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

        els.xOffsetSlider.addEventListener('input', function() {
            els.canvas.style.left = this.value + 'px';
            dhOffset.x = updateSliderAndInput(this, els.xOffsetValue, this.value);

        });
        els.xOffsetValue.addEventListener('input', function() {
            els.canvas.style.left = this.value + 'px';
            dhOffset.x = updateSliderAndInput(els.xOffsetSlider, this, this.value);
        });


        els.yOffsetSlider.addEventListener('input', function() {
            els.canvas.style.top = this.value + 'px';
            dhOffset.y = updateSliderAndInput(this, els.yOffsetValue, this.value);
        });
        els.yOffsetValue.addEventListener('input', function() {
            els.canvas.style.top = this.value + 'px';
            dhOffset.y = updateSliderAndInput(els.yOffsetSlider, this, this.value);
        });


        els.positionLeftBottom.addEventListener('click', function() {
            // 显式传入动画速度0.1，这样会执行动画过渡
            // setupCanvasSize(400, 720, true, true, true, 1000, 'center', 0.1);
            // positionAndResizeDigitalHuman('left-top', 500, 900, 0, 0, 0.1);
            // 通过 positionAndResizeElement 返回值获取动画前的位置
            dhPreviousSizeAndPosition = positionAndResizeElement(els.canvas, 'left-bottom', dhOffset, dhSize, dhOffsetAndSizeElements, 0, 0, 0.1, null, 1, 1);
            console.log("动画前的位置：", dhPreviousSizeAndPosition);
            // 获取动画后的位置
        });
        els.positionCenterMiddle.addEventListener('click', function() {
            // positionModeElement(els.canvas, dhOffset, dhOffsetElements, 'center', 0, 0, 0.1);
            const targetOffset = {
                x: dhPreviousSizeAndPosition.previousLeft,
                y: dhPreviousSizeAndPosition.previousTop,
            };
            const targetSize = {
                width: dhPreviousSizeAndPosition.previousWidth,
                height: dhPreviousSizeAndPosition.previousHeight,
            };
            dhPreviousSizeAndPosition = positionAndResizeElement(els.canvas, null, dhOffset, dhSize, dhOffsetAndSizeElements, 0, 0, 0.1, null, targetSize.width, targetSize.height, targetOffset.x, targetOffset.y);
        });
        els.positionCenterBottom.addEventListener('click', function() {
            const precisionPosition = positionModeElement(els.canvas, dhOffset, dhOffsetElements, 'center-bottom', 0, 0, 0.1);
            dhPreviousSizeAndPosition = {
                previousWidth: precisionPosition.width,
                previousHeight: precisionPosition.height,
                previousLeft: precisionPosition.previousLeft,
                previousTop: precisionPosition.previousTop,
            }
        });
        els.positionRightBottom.addEventListener('click', function() {
            positionModeElement(els.canvas, dhOffset, dhOffsetElements, 'right-bottom', 0, 0, 0.1);
            dhPreviousSizeAndPosition = {
                previousWidth: precisionPosition.width,
                previousHeight: precisionPosition.height,
                previousLeft: precisionPosition.previousLeft,
                previousTop: precisionPosition.previousTop,
            }
        });


        els.bgColorPicker.addEventListener('input', function() {
            inputBgColorHex = this.value;
            bgColorRGB = hexToRgb(inputBgColorHex);
            els.bgColorValue.value = this.value;
        });
        els.bgColorValue.addEventListener('input', function() {
            inputBgColorHex = this.value;
            bgColorRGB = hexToRgb(inputBgColorHex);
            els.bgColorPicker.value = this.value;
        });


        els.toleranceSlider.addEventListener('input', function() {
            tolerance = updateSliderAndInput(this, els.toleranceValue, this.value);
        });
        els.toleranceValue.addEventListener('input', function() {
            tolerance = updateSliderAndInput(els.toleranceSlider, this, this.value);
        });


        els.antialiasingSlider.addEventListener('input', function() {
            antiAliasingStrength = updateSliderAndInput(this, els.antialiasingValue, this.value);
        });
        els.antialiasingValue.addEventListener('input', function() {
            antiAliasingStrength = updateSliderAndInput(els.antialiasingSlider, this, this.value);
        });


        els.originRatioLockCheckbox.addEventListener('change', function() {
            isRatioLocked = this.checked;
            if (isRatioLocked) {
                // 取消ratioLockCheckbox的开关
                els.ratioLockCheckbox.checked = false;
                customAspectRatio = aspectRatio;
                const oldHeight = dhSize.height;
                dhSize.height = Math.round(dhSize.width / customAspectRatio);
                
                // 更新UI控件
                updateSliderAndInput(els.customHeightSlider, els.customHeightValue, dhSize.height);
                
                // 使用setupCanvasSize更新尺寸，保持中心点不变，添加轻微动画效果
                if (oldHeight !== dhSize.height) {
                    setupCanvasSize(
                        dhSize.width,  // 确保是数字
                        dhSize.height, // 确保是数字
                        true,                   // 强制更新
                        true,                   // 限制最大尺寸
                        maxCanvasResolution,    // 最大高度限制
                        'center',               // 锚点: 中心点
                        null                    // 轻微动画效果
                    );
                }
            }
        });

        els.ratioLockCheckbox.addEventListener('change', function() {
            isRatioLocked = this.checked;
            if (isRatioLocked) {
                els.originRatioLockCheckbox.checked = false;
                console.log("锁定比例");
                console.log("customWidth", dhSize.width);
                console.log("customHeight", dhSize.height);
                customAspectRatio = dhSize.width / dhSize.height;
                
                // 立即应用当前比例
                updateSliderAndInput(els.customHeightSlider, els.customHeightValue, dhSize.height);
            }
        });
         
        els.customWidthSlider.addEventListener('input', function() {
            // const oldWidth = customWidth;
            dhSize.width = updateSliderAndInput(this, els.customWidthValue, this.value);
            if (isRatioLocked) {
                dhSize.height = Math.round(dhSize.width / customAspectRatio);
                updateSliderAndInput(els.customHeightSlider, els.customHeightValue, dhSize.height);
            }
            // 使用setupCanvasSize更新尺寸，保持中心点不变，添加轻微动画效果
            setupCanvasSize(dhSize.width, dhSize.height, true, true, maxCanvasResolution, 'center', null);
        });

        els.customWidthValue.addEventListener('input', function() {
            // const oldWidth = customWidth;
            dhSize.width = updateSliderAndInput(els.customWidthSlider, this, this.value);
            if (isRatioLocked) {
                dhSize.height = Math.round(dhSize.width / customAspectRatio);
                updateSliderAndInput(els.customHeightSlider, els.customHeightValue, dhSize.height);
            }
            // 使用setupCanvasSize更新尺寸，保持中心点不变，添加轻微动画效果
            setupCanvasSize(dhSize.width, dhSize.height, true, true, maxCanvasResolution, 'center', null);
        });

        els.customHeightSlider.addEventListener('input', function() {
            // const oldHeight = customHeight;
            dhSize.height = updateSliderAndInput(this, els.customHeightValue, this.value);
            if (isRatioLocked) {
                dhSize.width = Math.round(dhSize.height * customAspectRatio);
                updateSliderAndInput(els.customWidthSlider, els.customWidthValue, dhSize.width);
            }
            // 使用setupCanvasSize更新尺寸，保持中心点不变，添加轻微动画效果
            setupCanvasSize(dhSize.width, dhSize.height, true, true, maxCanvasResolution, 'center', null);
        });

        els.customHeightValue.addEventListener('input', function() {
            // const oldHeight = customHeight;
            dhSize.height = updateSliderAndInput(els.customHeightSlider, this, this.value);
            if (isRatioLocked) {
                dhSize.width = Math.round(dhSize.height * customAspectRatio);
                updateSliderAndInput(els.customWidthSlider, els.customWidthValue, dhSize.width);
            }
            // 使用setupCanvasSize更新尺寸，保持中心点不变，添加轻微动画效果
            setupCanvasSize(dhSize.width, dhSize.height, true, true, maxCanvasResolution, 'center', null);
        });

        // UI 隐藏功能绑定
        els.uiAutoHideSwitch.addEventListener('change', function() {
            useBehindUi = this.checked;
            console.log("useBehindUi", useBehindUi);
            
            // 立即应用新设置
            if (window.uiAutoHideController) {
                if (useBehindUi) {
                    // 如果启用自动隐藏，先显示UI，然后启动新的计时器
                    showUIElements();
                } else {
                    // 如果禁用自动隐藏，确保UI是可见的
                    showUIElements();
                }
            }
        });

        els.uiAutoHideDelay.addEventListener('input', function() {
            useBehindUiTime = updateSliderAndInput(this, els.uiAutoHideDelayValue, this.value);
            if (useBehindUi) {
                showUIElements();
            }
        });

        els.uiAutoHideDelayValue.addEventListener('input', function() {
            useBehindUiTime = updateSliderAndInput(els.uiAutoHideDelay, this, this.value);
            if (useBehindUi) {
                showUIElements();
            }
        });

        // 初始化背景上传按钮
        els.backgroundUpload.addEventListener('change', handleBackgroundUpload);

        // 初始化预设背景项目点击事件
        els.bgPresetItems.forEach(item => {
            item.addEventListener('click', function() {
                const type = this.dataset.type;
                const src = this.dataset.src;
                const position = bgFit ? bgFit : this.dataset.position;
                console.log("预设背景项目点击事件触发", type, src, position);
                if (type && src) {
                    // 确保明确地传递 position 参数
                    if (position) {
                        setBackgroundMedia(type, src, true, true, true, position, true, 500);
                    } else {
                        setBackgroundMedia(type, src, true, true, true, 'cover', true, 500);
                    }
                }
            });
        });

        els.showChatModalButton.addEventListener('click', function() {
            if (els.chatModal.classList.contains('show')) {
                els.chatModal.classList.remove('show');
            } else {
                els.chatModal.classList.add('show');
            }
        });

        els.chatImages.forEach((image) => {
            image.addEventListener('click', (event) => {
              const imageSrc = event.target.src;
              els.imagePreview.src = imageSrc;
              els.imagePreviewModal.style.display = 'flex';
            });
          });
          
          // 点击遮罩层关闭预览
        els.imagePreviewModal.addEventListener('click', () => {
            els.imagePreviewModal.style.display = 'none';
        });
        // 纯 ui 逻辑部分结束
          

        // 启动按钮
        els.startButton.addEventListener('click', start);
        // 停止按钮
        els.stopButton.addEventListener('click', stop);
        // 连接WebSocket按钮
        els.connectWSButton.addEventListener('click', async () => {
            try {
                await connectOCServer();
                showToast('OC服务器连接成功');
            } catch (error) {
                console.error('连接OC服务器失败:', error);
                showToast('连接OC服务器失败: ' + error.message, 'error');
            }
        });

        // 断开远控链接按钮
        els.disconWsButton.addEventListener('click', () => {
            if (ocConnection) {
                ocConnection.disconnect('用户手动断开连接');
                ocConnection = null;
                showToast('已断开OC服务器连接');
            } else {
                showToast('未连接到OC服务器');
            }
        });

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

        // 无人直播路径提交按钮
        els.submitNbPath.addEventListener('click', function(e) {
            e.preventDefault();
            submitNbLivePath();
        });

        // 无人直播路径输入框
        els.nbLivePathInput.addEventListener('input', function() {
            nbLivePath = this.value;
        });


        // 主题控制
        els.themeButtonsBtns.forEach(btn => {
            btn.addEventListener('click', function() {
                applyTheme(this.dataset.theme);
            });
        });
        
         // 字号控制
        els.fontSizeSlider.addEventListener('input', function() {
            fontSize = updateSliderAndInput(this, els.fontSizeValue, this.value);
            els.chatModal.style.fontSize = fontSize + 'px';
            
            // 根据字号调整容器大小
            const scale = fontSize / 14;
            const newWidth = Math.max(350, 400 * scale);
            // 让最大高度等于屏幕减去40px
            const newHeight = Math.max(500, 600 * scale);
            els.chatModal.style.width = newWidth + 'px';
            els.chatModal.style.height = newHeight + 'px';
        });

        els.fontSizeValue.addEventListener('input', function() {
            fontSize = updateSliderAndInput(els.fontSizeSlider, this, this.value);
            els.chatModal.style.fontSize = fontSize + 'px';
            
            // 根据字号调整容器大小
            const scale = fontSize / 14;
            const newWidth = Math.max(350, 400 * scale);
            // 让最大高度等于屏幕减去40px
            const newHeight = Math.max(500, 600 * scale);
            els.chatModal.style.width = newWidth + 'px';
            els.chatModal.style.height = newHeight + 'px';
        });


        // 字体控制
        els.fontFamilySelect.addEventListener('change', function() {
            els.chatModal.style.fontFamily = this.value;
        });

        let clearChatModalDraggingEventHandle = null;
        
        els.hideHeaderCheckbox.addEventListener('change', function() {
            if (this.checked) {
                els.chatModalheader.style.display = 'none';
                clearChatModalDraggingEventHandle = addDraggingEventHandle(els.chatModal, els.chatModal, chatModalOffset, true, 'draggable', 'dragging');
            } else {
                els.chatModalheader.style.display = 'block';
                clearChatModalDraggingEventHandle();
            }
        });

        // 透明度控制
        els.modalOpacitySlider.addEventListener('input', function() {
            chatModalOpacity = updateSliderAndInput(this, els.modalOpacityValue, this.value);
            
            // 更新对话框背景透明度，使用保存的RGB值
            els.chatModal.style.backgroundColor = `rgba(${originalModalRGB}, ${chatModalOpacity})`;
            els.chatModalheader.style.backgroundColor = `rgba(${originalHeaderRGB}, ${chatModalOpacity})`;

            // 同步更新容器透明度控件
            containerOpacity = chatModalOpacity;
            updateSliderAndInput(els.containerOpacitySlider, els.containerOpacityValue, chatModalOpacity);
            
            // 更新容器背景透明度，使用保存的RGB值
            els.chatContainer.style.color = `rgba(${originalContainerRGB}, ${containerOpacity})`;
        });
        
        els.modalOpacityValue.addEventListener('input', function() {
            chatModalOpacity = updateSliderAndInput(els.modalOpacitySlider, this, this.value);
            
            // 更新对话框背景透明度，使用保存的RGB值
            els.chatModal.style.backgroundColor = `rgba(${originalModalRGB}, ${chatModalOpacity})`;
            els.chatModalheader.style.backgroundColor = `rgba(${originalHeaderRGB}, ${chatModalOpacity})`;

            // 同步更新容器透明度控件
            containerOpacity = chatModalOpacity;
            updateSliderAndInput(els.containerOpacitySlider, els.containerOpacityValue, chatModalOpacity);
            
            // 更新容器背景透明度，使用保存的RGB值
            els.chatContainer.style.color = `rgba(${originalContainerRGB}, ${containerOpacity})`;
        });
        
        // els.containerOpacitySlider.addEventListener('input', function() {
        //     containerOpacity = updateSliderAndInput(this, els.containerOpacityValue, this.value);
            
        //     // 更新容器背景透明度，使用保存的RGB值
        //     els.chatContainer.style.color = `rgba(${originalContainerRGB}, ${containerOpacity})`;

        //     // 同步更新对话框透明度控件
        //     chatModalOpacity = containerOpacity;
            
        //     // 更新对话框背景透明度，使用保存的RGB值
        //     els.chatModal.style.backgroundColor = `rgba(${originalModalRGB}, ${chatModalOpacity})`;
        //     els.chatModalheader.style.backgroundColor = `rgba(${originalHeaderRGB}, ${chatModalOpacity})`;
        // });
        
        // els.containerOpacityValue.addEventListener('input', function() {
        //     containerOpacity = updateSliderAndInput(els.containerOpacitySlider, this, this.value);
            
        //     // 更新容器背景透明度，使用保存的RGB值
        //     els.chatContainer.style.color = `rgba(${originalContainerRGB}, ${containerOpacity})`;

        //     // 同步更新对话框透明度控件
        //     chatModalOpacity = containerOpacity;
            
        //     // 更新对话框背景透明度，使用保存的RGB值
        //     els.chatModal.style.backgroundColor = `rgba(${originalModalRGB}, ${chatModalOpacity})`;
        //     els.chatModalheader.style.backgroundColor = `rgba(${originalHeaderRGB}, ${chatModalOpacity})`;
        // });

        els.messageOpacitySlider.addEventListener('input', function() {
            messageOpacity = updateSliderAndInput(this, els.messageOpacityValue, this.value);
            
            // 更新系统消息透明度，使用保存的RGB值
            const systemMessages = document.querySelectorAll('.chat-item:not(.user) .chat-message');
            systemMessages.forEach(msg => {
                msg.style.backgroundColor = `rgba(${originalSystemMessageRGB}, ${messageOpacity})`;
            });
            
            // 更新用户消息透明度，使用保存的RGB值
            const userMessages = document.querySelectorAll('.chat-item.user .chat-message');
            userMessages.forEach(msg => {
                msg.style.backgroundColor = `rgba(${originalUserMessageRGB}, ${messageOpacity})`;
            });
        });

        els.messageOpacityValue.addEventListener('input', function() {
            messageOpacity = updateSliderAndInput(els.messageOpacitySlider, this, this.value);
            
            // 更新系统消息透明度，使用保存的RGB值
            const systemMessages = document.querySelectorAll('.chat-item:not(.user) .chat-message');
            systemMessages.forEach(msg => {
                msg.style.backgroundColor = `rgba(${originalSystemMessageRGB}, ${messageOpacity})`;
            });
            
            // 更新用户消息透明度，使用保存的RGB值
            const userMessages = document.querySelectorAll('.chat-item.user .chat-message');
            userMessages.forEach(msg => {
                msg.style.backgroundColor = `rgba(${originalUserMessageRGB}, ${messageOpacity})`;
            });
        });

        // 颜色选择器
        document.addEventListener('click', function(e) {
            if (e.target.classList.contains('color-btn')) {
                const color = e.target.dataset.color;
                const target = e.target.dataset.target;

                if (target === 'modal-bg') {
                    els.chatModal.style.backgroundColor = color;
                    // 同时更新header背景，保持相同的透明度
                    const header = els.chatModal.querySelector('.chat-modal-header');
                    const colorMatch = color.match(/rgba?\(([^)]+)\)/);
                    if (colorMatch) {
                        const opacity = els.modalOpacitySlider.value;
                        const rgb = colorMatch[1].split(',').slice(0, 3).join(',');
                        // header使用明显更深的颜色
                        const headerRgb = rgb.split(',').map((val, i) => {
                            // 将每个RGB分量减少60，创造更强的对比度
                            if (i < 3) return Math.max(0, parseInt(val.trim()) - 60);
                            return val;
                        }).join(',');
                        els.chatModalheader.style.backgroundColor = `rgba(${headerRgb}, ${opacity})`;
                    }
                } else if (target === 'user-bg') {
                    const userMessages = document.querySelectorAll('.chat-item.user .chat-message');
                    userMessages.forEach(msg => msg.style.backgroundColor = color);
                } else if (target === 'user-color') {
                    const userMessages = document.querySelectorAll('.chat-item.user .chat-message');
                    userMessages.forEach(msg => msg.style.color = color);
                } else if (target === 'system-bg') {
                    const systemMessages = document.querySelectorAll('.chat-item:not(.user) .chat-message');
                    systemMessages.forEach(msg => msg.style.backgroundColor = color);
                } else if (target === 'system-color') {
                    const systemMessages = document.querySelectorAll('.chat-item:not(.user) .chat-message');
                    systemMessages.forEach(msg => msg.style.color = color);
                } else {
                    // 整体文本颜色 - 只影响聊天内容区域
                    els.chatContainer.style.color = color;
                    // 同时更新所有没有自定义颜色的消息
                    const allMessages = document.querySelectorAll('.chat-message');
                    allMessages.forEach(msg => {
                        if (!msg.style.color) {
                            msg.style.color = color;
                        }
                    });
                }
            }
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

        // 初始化背景图为第一个预设背景
        if (els.bgPresetItems.length > 0) {
            els.bgPresetItems[0].click();
        }
    }

    /**
     * 设置Canvas尺寸 - 通用方法，支持平滑动画
     * @param {number} width - 要设置的宽度
     * @param {number} height - 要设置的高度
     * @param {boolean} [forceUpdate=false] - 是否强制更新尺寸，忽略未设置检查
     * @param {boolean} [limitMaxSize=false] - 是否限制最大尺寸
     * @param {number} [maxHeight=maxCanvasResolution] - 最大高度限制
     * @param {string} [anchorPoint='center'] - 尺寸变化时的锚点：'center'(中心点), 'top-left'(左上), 'top-right'(右上), 'bottom-left'(左下), 'bottom-right'(右下)
     * @param {number|null} [animationSpeed=null] - 动画速度，每帧尺寸变化的百分比。null或0表示不使用动画（立即变化），如需使用动画请指定大于0的值，如0.1表示每帧变化10%
     * @param {Function} [callback=null] - 动画完成后的回调函数
     * @returns {Object} 设置后的尺寸信息
     */
    function setupCanvasSize(width, height, forceUpdate = false, limitMaxSize = false, maxHeight = maxCanvasResolution, anchorPoint = 'center', animationSpeed = null, callback = null) {
        // 参数校验，如果宽高为0，则不更新尺寸
        if (width <= 0 || height <= 0) {
            console.error("setupCanvasSize: 无效的宽度或高度参数");
            return null;
        }
        
        // 如果宽高不为数值，则转换为数值
        width = parseInt(width);
        height = parseInt(height);

        // 从els对象获取DOM元素
        const canvas = els.canvas;
        
        // 检查输入参数
        if (typeof width !== 'number' || width <= 0 || typeof height !== 'number' || height <= 0) {
            console.error("setupCanvasSize: 无效的宽度或高度参数");
            return null;
        }
        
        // 判断是否需要更新尺寸
        const needsUpdate = forceUpdate || 
                            !canvas.style.width || 
                            !canvas.style.height || 
                            parseInt(canvas.style.width) !== width || 
                            parseInt(canvas.style.height) !== height;
        
        if (needsUpdate) {
            // 获取当前尺寸和位置，用于计算锚点偏移
            const currentWidth = canvas.style.width ? parseInt(canvas.style.width) : width;
            const currentHeight = canvas.style.height ? parseInt(canvas.style.height) : height;
            const currentLeft = canvas.style.left ? parseInt(canvas.style.left) : 0;
            const currentTop = canvas.style.top ? parseInt(canvas.style.top) : 0;
            
            // 使用传入的尺寸
            let finalWidth = width;
            let finalHeight = height;
            
            // 限制最大尺寸（如果需要）
            if (limitMaxSize && (finalWidth > maxCanvasResolution || finalHeight > maxCanvasResolution)) {
                const scaleFactor = maxCanvasResolution / Math.max(finalWidth, finalHeight);
                const originalWidth = finalWidth;
                const originalHeight = finalHeight;
                finalWidth = Math.floor(finalWidth * scaleFactor);
                finalHeight = Math.floor(finalHeight * scaleFactor);
                console.log(`尺寸超限，等比例缩放: ${originalWidth}x${originalHeight} -> ${finalWidth}x${finalHeight}`);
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
            
            // 判断是否使用动画
            // 当变化非常小或明确指定不使用动画时，直接应用变化
            if ((Math.abs(widthDiff) < 2 && Math.abs(heightDiff) < 2) || animationSpeed === 0 || animationSpeed === null) {
                // 直接应用最终尺寸和位置
                applyCanvasSize(finalWidth, finalHeight, targetLeft, targetTop);
                
                // 设置渲染尺寸
                finalizeCanvasSize(finalRenderWidth, finalRenderHeight);
                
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
                    finalizeCanvasSize(finalRenderWidth, finalRenderHeight);
                    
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
        
        // 助手函数：应用Canvas尺寸和位置并更新UI
        function applyCanvasSize(width, height, left, top) {
            // 设置显示尺寸
            canvas.style.width = width + 'px';
            canvas.style.height = height + 'px';
            // 设置位置
            canvas.style.left = left + 'px';
            canvas.style.top = top + 'px';
            
            // 更新全局变量
            // customWidth = width;
            // customHeight = height;
            // dhOffset.x = left;
            // dhOffset.y = top;
            
            // 更新UI控件
            dhSize.width = updateSliderAndInput(els.customWidthSlider, els.customWidthValue, width);
            dhSize.height = updateSliderAndInput(els.customHeightSlider, els.customHeightValue, height);
            dhOffset.x = updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, left);
            dhOffset.y = updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, top);
        }

        // 只在动画完成时一次性设置渲染尺寸
        function finalizeCanvasSize(renderWidth, renderHeight) {
            // 只在真正需要改变渲染尺寸时执行
            if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
                canvas.width = renderWidth;
                canvas.height = renderHeight;
            }
        }
    }

    /**
     * 基础定位方法
     * @param {HTMLElement} element - 要定位的元素
     * @param {Object} offsets - 偏移量对象
     * @param {Object} changeOffsetElements - UI控件元素
     * @param {number} positionX - 目标X坐标
     * @param {number} positionY - 目标Y坐标
     * @param {number|null} animationSpeed - 动画速度
     * @param {Function} callback - 回调函数
     * @returns {Object} 位置信息
     */
    function positionElement(element, offsets, changeOffsetElements, positionX, positionY, animationSpeed = null, callback = null) {
        // 确保位置为整数，避免模糊
        const targetLeft = Math.round(positionX);
        const targetTop = Math.round(positionY);
        
        // 获取当前位置
        const currentLeft = parseInt(element.style.left) || 0;
        const currentTop = parseInt(element.style.top) || 0;
        
        // 计算移动距离
        const deltaX = targetLeft - currentLeft;
        const deltaY = targetTop - currentTop;
        
        // 如果没有距离需要移动，或指定不使用动画，则直接设置位置
        if ((deltaX === 0 && deltaY === 0) || animationSpeed === 0 || animationSpeed === null) {
            applyPosition(element, targetLeft, targetTop, offsets, changeOffsetElements);
            
            if (typeof callback === 'function') {
                callback({
                    left: targetLeft,
                    top: targetTop,
                    width: element.width,
                    height: element.height,
                    previousLeft: currentLeft,
                    previousTop: currentTop
                });
            }
            
            return {
                left: targetLeft,
                top: targetTop,
                width: element.width,
                height: element.height,
                previousLeft: currentLeft,
                previousTop: currentTop,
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
        
        // 动画函数
        function animate(timestamp) {
            if (!lastTimestamp) {
                lastTimestamp = timestamp;
            }
            
            // 计算从上一帧到现在的时间差
            const elapsed = timestamp - lastTimestamp;
            lastTimestamp = timestamp;
            
            // 基于60fps调整动画速度
            const frameAdjustment = elapsed / 16.67;
            const speed = Math.min(0.3, animationSpeed * frameAdjustment);
            
            // 计算本帧的位置（线性插值）
            let completed = true;
            
            // 水平位置动画
            const leftRemaining = targetLeft - animCurrentLeft;
            if (Math.abs(leftRemaining) > 0.5) {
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
            applyPosition(element, Math.round(animCurrentLeft), Math.round(animCurrentTop), offsets, changeOffsetElements);
            
            // 如果动画完成，则清理并触发回调
            if (completed) {
                window._positionAnimationId = null;
                
                // 确保最终值精确匹配目标值
                applyPosition(element, targetLeft, targetTop, offsets, changeOffsetElements);
                
                // 触发回调
                if (typeof callback === 'function') {
                    callback({
                        left: targetLeft,
                        top: targetTop,
                        width: element.width,
                        height: element.height,
                        previousLeft: currentLeft,
                        previousTop: currentTop
                    });
                }
                
                return;
            }
            
            // 继续下一帧动画
            window._positionAnimationId = requestAnimationFrame(animate);
        }

        
        /**
         * 应用位置并更新UI
         */
        function applyPosition(element, left, top, offsets, changeOffsetElements) {
            // 设置新位置
            element.style.left = left + 'px';
            element.style.top = top + 'px';
            
            // 更新UI控件
            offsets.x = updateSliderAndInput(changeOffsetElements.xOffsetSlider, changeOffsetElements.xOffsetValue, left);
            offsets.y = updateSliderAndInput(changeOffsetElements.yOffsetSlider, changeOffsetElements.yOffsetValue, top);
        }
        
        // 启动动画
        window._positionAnimationId = requestAnimationFrame(animate);
        
        // 返回目标位置信息
        return {
            left: targetLeft,
            top: targetTop,
            width: element.width,
            height: element.height,
            previousLeft: currentLeft,
            previousTop: currentTop,
            animated: true
        };
    }


    /**
     * 定位数字人Canvas，支持平滑动画
     */
    function positionModeElement(element, offsets, changeOffsetElements, positionMode = 'center', marginX = 0, marginY = 0, animationSpeed = null, callback = null) {
        // 从els对象获取DOM元素
        const mediaElement = els.mediaElement;
        
        // 检查canvas是否已有尺寸
        if (!element.style.width || !element.style.height) {
            console.error("Canvas尺寸未设置，无法定位");
            return null;
        }
        
        // 获取canvas当前尺寸
        const elementWidth = parseInt(element.style.width);
        const elementHeight = parseInt(element.style.height);
        
        // 获取容器尺寸
        const containerRect = mediaElement.getBoundingClientRect();
        const containerWidth = containerRect.width;
        const containerHeight = containerRect.height;
        
        // 计算目标位置
        let targetLeft, targetTop;
        
        switch (positionMode) {
            case 'left-bottom':
                targetLeft = marginX;
                targetTop = containerHeight - elementHeight - marginY;
                console.log("左下角定位:", targetLeft, targetTop);
                break;
                
            case 'right-bottom':
                targetLeft = containerWidth - elementWidth - marginX;
                targetTop = containerHeight - elementHeight - marginY;
                console.log("右下角定位:", targetLeft, targetTop);
                break;
                
            case 'center-bottom':
                targetLeft = (containerWidth - elementWidth) / 2;
                targetTop = containerHeight - elementHeight - marginY;
                console.log("底部居中定位:", targetLeft, targetTop);
                break;
                
            case 'center':
            default:
                targetLeft = (containerWidth - elementWidth) / 2;
                targetTop = (containerHeight - elementHeight) / 2;
                console.log("中心定位:", targetLeft, targetTop);
                break;
        }
        
        // 使用基础定位方法
        const result = positionElement(element, offsets, changeOffsetElements, targetLeft, targetTop, animationSpeed, callback);
        
        // 添加模式信息到返回结果
        return {
            ...result,
            mode: positionMode
        };
    }

    /**
     * 一键调整数字人位置和大小，同时执行动画
     * @param {HTMLElement} element - 要调整的元素
     * @param {string} positionMode - 定位模式: 'left-bottom', 'right-bottom', 'center', 'bottom'等
     * @param {Object} offsets - 偏移量对象，会被更新
     * @param {Object} size - 尺寸对象，会被更新
     * @param {Object} changeElements - UI控件元素对象
     * @param {number} [marginX=0] - X轴边距(像素)
     * @param {number} [marginY=0] - Y轴边距(像素)
     * @param {number|null} [animationSpeed=0.1] - 动画速度，null或0表示瞬间变化
     * @param {Function} [callback=null] - 动画完成后的回调函数
     * @param {number} [targetWidth=null] - 目标宽度，如果提供则覆盖size.width
     * @param {number} [targetHeight=null] - 目标高度，如果提供则覆盖size.height
     * @param {number} [targetLeft=null] - 目标左位置，如果提供则覆盖offsets.x
     * @param {number} [targetTop=null] - 目标上位置，如果提供则覆盖offsets.y
     * @returns {Object} 包含位置和尺寸信息的对象
     */
    function positionAndResizeElement(element, positionMode, offsets, size, changeElements, marginX = 0, marginY = 0, animationSpeed = 0.1, callback = null, targetWidth = null, targetHeight = null, targetLeft = null, targetTop = null) {
        // 使用目标宽度(如果提供)，否则使用size.width
        const width = targetWidth !== null ? targetWidth : size.width;
        
        // 检查参数
        if (width === null) {
            console.error("缺少必要参数");
            return null;
        }
        
        // 从els对象获取DOM元素
        const mediaElement = els.mediaElement;
        
        // 获取canvas当前尺寸和位置
        const currentWidth = parseInt(element.style.width) || initialWidth;
        const currentHeight = parseInt(element.style.height) || initialHeight;
        const currentLeft = parseInt(element.style.left) || 0;
        const currentTop = parseInt(element.style.top) || 0;
        
        // 计算目标高度
        let finalHeight = targetHeight;
        if (finalHeight === null) {
            if (size.height !== null && targetWidth === null) {
                // 如果没有指定目标高度和宽度，使用size.height
                finalHeight = size.height;
            } else {
            // 使用当前比例计算高度
            const currentRatio = currentHeight / currentWidth;
                finalHeight = Math.round(width * currentRatio);
            }
        }
        
        // 获取容器尺寸
        const containerRect = mediaElement.getBoundingClientRect();
        const containerWidth = containerRect.width;
        const containerHeight = containerRect.height;
        
        // 计算目标位置
        // let targetLeft, targetTop;
        
        switch (positionMode) {
            case 'left-bottom':
                // 左下角定位 - canvas的左下角与容器左下角对齐(考虑边距)
                targetLeft = marginX;
                targetTop = containerHeight - finalHeight - marginY;
                console.log("左下角定位:", targetLeft, targetTop);
                break;
                
            case 'right-bottom':
                // 右下角定位 - canvas的右下角与容器右下角对齐(考虑边距)
                targetLeft = containerWidth - width - marginX;
                targetTop = containerHeight - finalHeight - marginY;
                console.log("右下角定位:", targetLeft, targetTop);
                break;
                
            case 'center-bottom':
                // 底部居中 - canvas底边居中对齐容器底边(考虑边距)
                targetLeft = (containerWidth - width) / 2;
                targetTop = containerHeight - finalHeight - marginY;
                console.log("底部居中定位:", targetLeft, targetTop);
                break;
                
            case 'center':
                // 完全居中 - canvas中心与容器中心对齐
                targetLeft = (containerWidth - width) / 2;
                targetTop = (containerHeight - finalHeight) / 2;
                console.log("中心定位:", targetLeft, targetTop);
                break;
        
            case 'left-top':
                // 左上角定位 - canvas的左上角与容器左上角对齐(考虑边距)
                targetLeft = marginX;
                targetTop = marginY;
                console.log("左上角定位:", targetLeft, targetTop);
                break;
        
            case 'left-center':
                // 左中定位 - canvas左边沿垂直居中对齐容器左边沿(考虑边距)
                targetLeft = marginX;
                targetTop = (containerHeight - finalHeight) / 2;
                console.log("左中定位:", targetLeft, targetTop);
                break;
        
            case 'top':
                // 顶部居中 - canvas顶边居中对齐容器顶边(考虑边距)
                targetLeft = (containerWidth - width) / 2;
                targetTop = marginY;
                console.log("顶部居中定位:", targetLeft, targetTop);
                break;
        
            case 'right-top':
                // 右上角定位 - canvas的右上角与容器右上角对齐(考虑边距)
                targetLeft = containerWidth - width - marginX;
                targetTop = marginY;
                console.log("右上角定位:", targetLeft, targetTop);
                break;
        
            case 'right-center':
                // 右中定位 - canvas右边沿垂直居中对齐容器右边沿(考虑边距)
                targetLeft = containerWidth - width - marginX;
                targetTop = (containerHeight - finalHeight) / 2;
                console.log("右中定位:", targetLeft, targetTop);
                break;
        
            case 'top-center':
                // 正上定位 - canvas顶边水平居中对齐容器顶边(考虑边距)
                targetLeft = (containerWidth - width) / 2;
                targetTop = marginY;
                console.log("正上定位:", targetLeft, targetTop);
                break;
            default:
                break;
        }
        
        // 确保位置为整数，避免模糊
        targetLeft = Math.round(targetLeft);
        targetTop = Math.round(targetTop);
        
        // 计算渲染尺寸（考虑最大分辨率限制）
        let renderWidth = width;
        let renderHeight = finalHeight;
        
        if (renderWidth > maxCanvasResolution || renderHeight > maxCanvasResolution) {
            const scaleFactor = maxCanvasResolution / Math.max(renderWidth, renderHeight);
            renderWidth = Math.floor(renderWidth * scaleFactor);
            renderHeight = Math.floor(renderHeight * scaleFactor);
        }
        
        // 检查变化幅度
        const sizeChangeTooSmall = Math.abs(width - currentWidth) < 2 && Math.abs(finalHeight - currentHeight) < 2;
        const positionChangeTooSmall = Math.abs(targetLeft - currentLeft) < 2 && Math.abs(targetTop - currentTop) < 2;
        
        // 如果变化很小或明确指定不使用动画，则直接应用
        if ((sizeChangeTooSmall && positionChangeTooSmall) || animationSpeed === 0 || animationSpeed === null) {
            // 应用尺寸和位置
            element.style.width = width + 'px';
            element.style.height = finalHeight + 'px';
            element.style.left = targetLeft + 'px';
            element.style.top = targetTop + 'px';
            
            // 更新size和offsets对象
            size.width = width;
            size.height = finalHeight;
            offsets.x = targetLeft;
            offsets.y = targetTop;
            
            // 更新UI控件
            size.width = updateSliderAndInput(changeElements.widthSlider, changeElements.widthValue, width);
            size.height = updateSliderAndInput(changeElements.heightSlider, changeElements.heightValue, finalHeight);
            offsets.x = updateSliderAndInput(changeElements.xOffsetSlider, changeElements.xOffsetValue, targetLeft);
            offsets.y = updateSliderAndInput(changeElements.yOffsetSlider, changeElements.yOffsetValue, targetTop);
            
            // 设置实际渲染尺寸
            if (element.width !== renderWidth || element.height !== renderHeight) {
                element.width = renderWidth;
                element.height = renderHeight;
            }
            
            // 触发回调
            if (typeof callback === 'function') {
                callback({
                    // width: width,
                    // height: finalHeight,
                    // left: targetLeft,
                    // top: targetTop,
                    // renderWidth: renderWidth,
                    // renderHeight: renderHeight,
                    // mode: positionMode,
                    previousWidth: currentWidth,
                    previousHeight: currentHeight,
                    previousLeft: currentLeft,
                    previousTop: currentTop
                });
            }
            
            return {
                // width: width,
                // height: finalHeight,
                // left: targetLeft,
                // top: targetTop,
                // renderWidth: renderWidth,
                // renderHeight: renderHeight,
                // mode: positionMode,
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
            
            // 应用当前帧的尺寸和位置
            element.style.width = Math.round(animCurrentWidth) + 'px';
            element.style.height = Math.round(animCurrentHeight) + 'px';
            element.style.left = Math.round(animCurrentLeft) + 'px';
            element.style.top = Math.round(animCurrentTop) + 'px';
            
            // 更新UI控件
            size.width = updateSliderAndInput(changeElements.widthSlider, changeElements.widthValue, Math.round(animCurrentWidth));
            size.height = updateSliderAndInput(changeElements.heightSlider, changeElements.heightValue, Math.round(animCurrentHeight));
            offsets.x = updateSliderAndInput(changeElements.xOffsetSlider, changeElements.xOffsetValue, Math.round(animCurrentLeft));
            offsets.y = updateSliderAndInput(changeElements.yOffsetSlider, changeElements.yOffsetValue, Math.round(animCurrentTop));
            
            // 如果动画完成，则清理并触发回调
            if (completed) {
                window._combinedAnimationId = null;
                
                // 确保最终值精确匹配目标值
                element.style.width = width + 'px';
                element.style.height = finalHeight + 'px';
                element.style.left = targetLeft + 'px';
                element.style.top = targetTop + 'px';
                
                // 更新全局变量和size、offsets对象
                size.width = width;
                size.height = finalHeight;
                offsets.x = targetLeft;
                offsets.y = targetTop;
                
                // 更新UI控件（确保最终值准确）
                size.width = updateSliderAndInput(changeElements.widthSlider, changeElements.widthValue, width);
                size.height = updateSliderAndInput(changeElements.heightSlider, changeElements.heightValue, finalHeight);
                offsets.x = updateSliderAndInput(changeElements.xOffsetSlider, changeElements.xOffsetValue, targetLeft);
                offsets.y = updateSliderAndInput(changeElements.yOffsetSlider, changeElements.yOffsetValue, targetTop);
                
                // 最后设置实际渲染尺寸
                if (element.width !== renderWidth || element.height !== renderHeight) {
                    element.width = renderWidth;
                    element.height = renderHeight;
                }
                
                // 触发回调
                if (typeof callback === 'function') {
                    callback({
                        width: width,
                        height: finalHeight,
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
            height: finalHeight,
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
        dhOffset.x = updateSliderAndInput(els.xOffsetSlider, els.xOffsetValue, centerX);
        dhOffset.y = updateSliderAndInput(els.yOffsetSlider, els.yOffsetValue, centerY);


        // 更新xOffset和yOffset变量
        dhOffset.x = centerX;
        dhOffset.y = centerY;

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