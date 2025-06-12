// DOM元素缓存对象，使用弱引用避免内存泄漏
// const elementRefs = new WeakMap(); // 存储DOM元素的弱引用
const idToRef = new Map(); // 存储ID到弱引用的映射
let isInitialized = false;

// 导出供外部使用的elements对象（代理层）
export const elements = new Proxy({}, {
  get(target, prop) {
    // 当访问elements.xxx时，自动获取最新的DOM元素
    const id = prop.toString();
    const ref = idToRef.get(id);
    if (ref) {
      const element = ref.deref(); // 解引用获取DOM元素
      if (element && document.contains(element)) {
        return element;
      }
      // 元素已不存在，清理引用
      idToRef.delete(id);
    }
    return null;
  }
});

export function domInit() {
    if (isInitialized) {
        console.warn('DOM管理器已经初始化');
        return;
    }
    
    // 初始化DOM元素缓存
    cacheElements();
    
    // 监听DOM变化，自动清理被移除的元素
    setupDOMObserver();
    
    isInitialized = true;
}

// 缓存常用DOM元素，避免重复查询
function cacheElements() {
    // ----- 零、必要元素 -----
    cacheElement('sessionId', 'sessionid');
    elements.sessionId = document.getElementById('sessionid')?.value; // 保留原始值获取逻辑
    cacheElement('mainContainer', '.main-container');
    cacheElement('uiElements', '[data-ui]', true);
    
    // ----- 测试按钮
    cacheElement('testMediaPlayerButton', 'test-media-player-btn');
    cacheElement('testChatMediaButton', 'test-chat-media');
    
    // ----- 数字人重置按钮 -----
    cacheElement('resetDhButton', 'reset-dh-button');
    
    // ----- VAD语音活动检测相关元素 -----
    cacheElement('vadToggleButton', 'vad-toggle-button');
    cacheElement('vadStatus', 'vad-status');
    cacheElement('vadStatusIndicator', 'vad-status-indicator');
    cacheElement('vadWaveformContainer', 'vad-waveform-container');
    cacheElement('vadThresholdSlider', 'vad-threshold-slider');
    cacheElement('vadThresholdValue', 'vad-threshold-value');
    
    // ----- 知识库相关元素 -----
    // 数据库连接表单元素
    cacheElement('dbConnectionForm', 'db-connection-form');
    cacheElement('dbUrl', 'db-url');
    cacheElement('dbName', 'db-name');
    cacheElement('dbUsername', 'db-username');
    cacheElement('dbPassword', 'db-password');
    cacheElement('testConnectionBtn', 'test-connection');
    cacheElement('saveConnectionBtn', 'save-connection');
    cacheElement('submitConnectionBtn', 'submit-connection');
    cacheElement('connectionList', 'connection-list');
    
    // 知识库文件上传元素
    cacheElement('knowledgeFileInput', 'knowledge-file-input');
    cacheElement('knowledgeFileList', 'knowledge-file-list');
    cacheElement('processFilesBtn', 'process-files');
    cacheElement('clearFilesBtn', 'clear-files');
    
    // ----- 媒体框相关元素 -----
    cacheElement('mediaFrame', 'mediaFrame');
    cacheElement('mediaContent', 'mediaContent');
    cacheElement('fileInput', 'fileInput');
    cacheElement('uploadZone', '.upload-zone');
    cacheElement('mediaFrameCloseButton', 'mediaFrameCloseButton');
    cacheElement('mediaRemoveButton', 'mediaRemoveButton');
    cacheElement('animationButtons', '.animation-button', true);
    cacheElement('particleCascade', '.particle-cascade');
    
    // 数据流效果元素（基于mediaFrame的子元素查询）
    cacheElement('dataStreamLeft', '.data-stream-left', false, 'mediaFrame');
    cacheElement('dataStreamRight', '.data-stream-right', false, 'mediaFrame');
    cacheElement('dataStreamTop', '.data-stream-top', false, 'mediaFrame');
    cacheElement('dataStreamBottom', '.data-stream-bottom', false, 'mediaFrame');
    
    // 动画按钮组
    cacheElement('animationButtons', '.animation-button', true);
    
    // ----- 语音识别 ifream
    cacheElement('asrIframe', 'asr-iframe');
    
    // ----- 状态元素
    cacheElement('canvasStatus', 'canvas-status');
    cacheElement('statusElement', 'info_div');
    cacheElement('asrStatusElement', 'asr-status');
    cacheElement('asrInfoElement', 'asr_info_div');
    cacheElement('windowStatusElement', 'canvas-status');
    cacheElement('wakeupInfoElement', 'wake_info_div');
    
    // ----- ASR语音识别相关元素 -----
    // ASR基本元素
    // cacheElement('wssip', 'wssip');
    // cacheElement('wsslink', 'wsslink');
    // cacheElement('infoWslink', 'info_wslink');
    cacheElement('asrResultArea', 'asrVarArea');
    cacheElement('asrBtnConnect', 'asr-btn-connect');
    cacheElement('asrBtnStart', 'asr-btn-start');
    cacheElement('asrBtnStop', 'asr-btn-stop');
    cacheElement('asrAudioRecord', 'asr-audio-record');
    
    cacheElement('asrWakeupWord', 'wakeupWord');
    cacheElement('asrWakeupWordBtn', 'wakeupWordBtn');
    cacheElement('asrWakeupDetectionToggle', 'wakeup-detection-toggle');
    cacheElement('asrWakeupTimeout', 'wakeup-timeout');
    cacheElement('asrWakeupTimeoutValue', 'wakeup-timeout-value');
    
    // ASR录音模式选择
    cacheElement('asrMicRadio', 'asr-mic-radio');
    cacheElement('asrFileRadio', 'asr-file-radio');
    
    // ASR模型选择
    cacheElement('asrTwopassRadio', 'asr-2pass-radio');
    cacheElement('asrOnlineRadio', 'asr-online-radio');
    cacheElement('asrOfflineRadio', 'asr-offline-radio');
    
    // ASR文件上传
    cacheElement('asrUpfile', 'asr-upfile');
    
    // ASR模式设置区域
    cacheElement('asrMicModeDiv', 'asr-mic-mode-div');
    cacheElement('asrRecModeDiv', 'asr-rec-mode-div');
    cacheElement('asrUseItnDiv', 'asr-use-itn-div');
    
    // ITN设置
    cacheElement('asrItnFalse', 'asr-itn-false');
    cacheElement('asrItnTrue', 'asr-itn-true');
    
    // 热词设置
    cacheElement('asrVarHot', 'asr-var-hot');
    
    // 高级设置
    cacheElement('asrToggleAdvanced', 'asr-toggle-advanced');
    cacheElement('asrAdvancedSettings', 'asr-advanced-settings');
    cacheElement('settingsModalToggle', 'settings-modal-toggle');
    
    // 音量控制
    // cacheElement('thresholdSliderASR', 'threshold-slider');
    // cacheElement('thresholdValueDisplay', 'threshold-value-display');
    // cacheElement('asrSpeakerDetectionToggle', 'asr-speaker-detection-toggle');
    // cacheElement('asrMuteDurationSlider', 'asr-mute-duration-slider');
    // cacheElement('asrMuteDurationValue', 'asr-mute-duration-value');
    // cacheElement('asrVolumeBar', 'asr-volume-bar');
    // cacheElement('asrAudioVolumeBar', 'asr-audio-volume-bar');
    
    // 人脸检测相关元素
    cacheElement('faceDetectionContainer', 'face-detection-container');
    cacheElement('faceVideo', 'face-video');
    cacheElement('faceCanvas', 'face-canvas');
    cacheElement('faceStatus', 'face-status');
    cacheElement('faceControls', 'face-controls');
    cacheElement('faceCloseBtn', 'face-close-btn');
    cacheElement('faceRegisterBtn', 'face-register-btn');
    
    // 人脸检测设置
    cacheElement('faceDetectionToggle', 'face-detection-toggle');
    cacheElement('faceAdvancedSettings', 'face-advanced-settings');
    cacheElement('faceVerificationToggle', 'face-verification-toggle');
    cacheElement('faceDetectionInterval', 'face-detection-interval');
    cacheElement('faceDetectionIntervalValue', 'face-detection-interval-value');
    cacheElement('faceVerificationThreshold', 'face-verification-threshold');
    cacheElement('faceVerificationThresholdValue', 'face-verification-threshold-value');
    cacheElement('faceVerificationTimeout', 'face-verification-timeout');
    cacheElement('faceVerificationTimeoutValue', 'face-verification-timeout-value');
    cacheElement('faceClearProfilesBtn', 'face-clear-profiles-btn');
    
    // 人脸注册对话框
    cacheElement('faceRegisterDialog', 'face-register-dialog');
    cacheElement('faceRegisterClose', 'face-register-close');
    cacheElement('faceRegisterPreview', 'face-register-preview');
    cacheElement('faceRegisterVideo', 'face-register-video');
    cacheElement('faceRegisterCanvas', 'face-register-canvas');
    cacheElement('faceRegisterStatus', 'face-register-status');
    cacheElement('faceProfileName', 'face-profile-name');
    cacheElement('faceRegisterCancel', 'face-register-cancel');
    cacheElement('faceRegisterConfirm', 'face-register-confirm');
    
    // ----- 一、界面直接元素 -----
    // --- (1) 数字人画板元素
    cacheElement('mediaElement', 'media');
    cacheElement('canvas', 'canvas');
    cacheElement('audioElement', 'audio');
    cacheElement('showChatModalButton', 'show-chat-modal');
    cacheElement('settingsButton', 'settings-button');
    cacheElement('closeModalButton', 'close-modal');
    
    // ----- 对话框元素
    cacheElement('chatModal', 'chatModal');
    cacheElement('chatModalHeader', 'chatModalHeader');
    cacheElement('chatContainer', 'chatContainer');
    
    // ----- 小屏下的语音按钮
    cacheElement('voiceRecognitionButton', 'voice-recognition-button');
    
    // ----- 科技感媒体播放框
    cacheElement('techMediaPlayer', 'tech-media-player');

    // ----- 二、数字人控制面板 -----
    // --- (1) 基础设置面板
    // 1. 数字人控制，启动与关闭
    cacheElement('settingsModal', 'settings-modal');
    cacheElement('tabsContainer', '.tabs[data-modal="settings"]');
    cacheElement('tabButtons', '.tab-button', true);
    cacheElement('activeTabButton', '.tab-button.active');
    cacheElement('tabContents', '.tab-content', true);
    cacheElement('dragHandle', 'drag-handle');
    cacheElement('useSTUN', 'use-stun');
    cacheElement('useCanvas2DContainer', 'use-canvas2d-container');
    cacheElement('useCanvas2DInfo', 'use-canvas2d-info');
    cacheElement('useCanvas2D', 'use-canvas2d');
    cacheElement('startButton', 'start');
    cacheElement('stopButton', 'stop');
    
    // 2. 远程控制，远程WS连接
    cacheElement('connectWSButton', 'connect-ws-btn');
    cacheElement('disconWsButton', 'disconnect-ws-btn');
    
    // 3. 对话控制，发送对话
    cacheElement('echoForm', 'echo-form'); // 对话发送表单
    cacheElement('sendMessageButtonInSettingsModal', 'button[type="button"]', false, 'echoForm');
    cacheElement('messageInput', 'message');
    cacheElement('interruptToggle', 'interrupt-toggle');
    cacheElement('messageTypeSelect', 'message-type-select');
    
    // 4. 人设控制
    cacheElement('configSelect', 'config-select');
    cacheElement('submitConfigButton', 'submit-config');
    
    // --- (2) 对话框面板
    cacheElement('chatModal', 'chatModal');
    cacheElement('chatInputArea', '.chat-input-area');
    cacheElement('closeChatModalButton', 'close-chat-modal');
    cacheElement('chatInput', 'chat-input');
    cacheElement('sendMessageButtonInChatModal', 'button[type="button"]', false, 'chatModal');
    cacheElement('themeButtons', 'theme-buttons');
    
    // 查询所有themeButtons的子标签为button的元素
    cacheElement('themeButtonsBtns', 'button', true, 'themeButtons');
    cacheElement('fontSizeSlider', 'fontSizeSlider');
    cacheElement('fontSizeValue', 'fontSizeValue');
    cacheElement('fontFamilySelect', 'fontFamily');
    cacheElement('modalOpacitySlider', 'modalOpacitySlider');
    cacheElement('modalOpacityValue', 'modalOpacityValue');
    cacheElement('containerOpacitySlider', 'containerOpacitySlider');
    cacheElement('containerOpacityValue', 'containerOpacityValue');
    cacheElement('messageOpacitySlider', 'messageOpacitySlider');
    cacheElement('messageOpacityValue', 'messageOpacityValue');
    cacheElement('hideHeaderCheckbox', 'hideHeaderSwitch');
    cacheElement('hideChatAreaCheckbox', 'hideChatAreaSwitch');
    cacheElement('sendMessageBtn', 'sendMessage');
    cacheElement('chatModalheader', '.chat-modal-header');
    cacheElement('chatContainer', 'chatContainer');
    cacheElement('chatImages', '.chat-item .chat-message img', true);
    cacheElement('imagePreviewModal', 'image-preview-modal');
    cacheElement('imagePreview', 'image-preview');
    
    // --- (2) 外观面板
    // 1. 背景图片设置
    cacheElement('backgroundContainer', 'background-container');
    cacheElement('backgroundVideo', 'background-video');
    cacheElement('backgroundGif', 'background-gif');
    cacheElement('backgroundImage', 'background-image');
    cacheElement('bgPresetItems', '.bg-preset-item', true);
    cacheElement('backgroundUpload', 'backgroundUpload');  // 上传背景图片按钮
    
    // 2. UI设置
    cacheElement('uiAutoHideSwitch', 'uiAutoHideSwitch');
    cacheElement('uiAutoHideDelay', 'uiAutoHideDelay');
    cacheElement('uiAutoHideDelayValue', 'uiAutoHideDelayValue');
    
    // 3. 对话框外观
    cacheElement('chatOpacitySlider', 'chatOpacitySlider');
    cacheElement('chatOpacityValue', 'chatOpacityValue');
    
    // 4. 绿幕设置
    cacheElement('bgColorPicker', 'bgColorPicker');  // 颜色选择器显示十六进制值
    cacheElement('bgColorValue', 'bgColorValue');
    cacheElement('bgColorPickerButton', 'bgColorPickerButton');
    cacheElement('toleranceSlider', 'toleranceSlider');  // 容差滑块
    cacheElement('toleranceValue', 'toleranceValue');
    cacheElement('antialiasingSlider', 'antialiasingSlider');  // 新增：抗锯齿拖动条
    cacheElement('antialiasingValue', 'antialiasingValue');
    
    // 新增：WebGL加速设置
    cacheElement('showPerformanceStats', 'showPerformanceStats');
    cacheElement('performanceStats', 'performance-stats');
    
    // 5. 数字人外观
    cacheElement('originRatioLockCheckbox', 'originRatioLockCheckbox');  // 锁定数字人原始原比例
    cacheElement('ratioLockCheckbox', 'ratioLockCheckbox');  // 锁定数字人当前比例
    cacheElement('customWidthSlider', 'customWidthSlider');  // 数字人宽度滑动条
    cacheElement('customWidthValue', 'customWidthValue');  // 数字人宽度输入框
    cacheElement('customHeightSlider', 'customHeightSlider');  // 数字人高度滑动条
    cacheElement('customHeightValue', 'customHeightValue');  // 数字人高度输入框
    
    // --- (3) 位置面板
    // 1. 数字人缩小后的位置模式
    cacheElement('mediaTechPositionModeSelect', 'mediaTechPositionMode');  // 播放媒体时数字人缩小后位置模式
    cacheElement('digitalHumanWidthSlider', 'digitalHumanWidthSlider');  // 缩小后的数字人宽度滑动条
    cacheElement('digitalHumanWidthValue', 'digitalHumanWidthValue');  // 缩小后的数字人宽度输入框
    cacheElement('setCurrentWidthButton', 'setCurrentWidthButton');  // "使用当前宽度"按钮
    cacheElement('xOffsetSlider', 'xOffsetSlider');  // 数字人 XY 轴位置
    cacheElement('xOffsetValue', 'xOffsetValue');
    cacheElement('yOffsetSlider', 'yOffsetSlider');
    cacheElement('yOffsetValue', 'yOffsetValue');
    
    // --- 数字人位置快速定位
    cacheElement('positionLeftBottom', 'positionLeftBottom');
    cacheElement('positionRightBottom', 'positionRightBottom');
    cacheElement('positionCenterMiddle', 'positionCenterMiddle');
    cacheElement('positionCenterBottom', 'positionCenterBottom');
    
    // 2. 背景位置调整
    cacheElement('bgXOffsetSlider', 'bgXOffsetSlider');  // 背景水平位置
    cacheElement('bgXOffsetValue', 'bgXOffsetValue');
    cacheElement('bgYOffsetSlider', 'bgYOffsetSlider');  // 背景垂直位置
    cacheElement('bgYOffsetValue', 'bgYOffsetValue');
    cacheElement('bgScaleSlider', 'bgScaleSlider');  // 背景缩放比例
    cacheElement('bgScaleValue', 'bgScaleValue');
    cacheElement('bgFitWidth', 'bgFitWidth');  // 宽度铺满
    cacheElement('bgFitHeight', 'bgFitHeight');   // 高度铺满
    cacheElement('bgFitFill', 'bgFitFill');
    
    // 3. 对话框位置调整
    cacheElement('chatXPositionSlider', 'chatXPositionSlider');
    cacheElement('chatXPositionValue', 'chatXPositionValue');
    cacheElement('chatYPositionSlider', 'chatYPositionSlider');
    cacheElement('chatYPositionValue', 'chatYPositionValue');
    cacheElement('chatPosLeftCenter', 'chatPosLeftCenter');
    cacheElement('chatPosCenterBottom', 'chatPosCenterBottom');
    cacheElement('chatPosRightCenter', 'chatPosRightCenter');
    cacheElement('chatPosLeftBottom', 'chatPosLeftBottom');
    cacheElement('chatPosRightBottom', 'chatPosRightBottom');
    cacheElement('chatWidthSlider', 'chatWidthSlider');
    cacheElement('chatWidthValue', 'chatWidthValue');
    cacheElement('chatHeightSlider', 'chatHeightSlider');
    cacheElement('chatHeightValue', 'chatHeightValue');
    
    // --- (4) 音乐面板
    cacheElement('musicPlayer', 'music-player');
    cacheElement('musicPlaylist', 'music-playlist');
    cacheElement('musicPlaylistUl', 'music-playlist-ul');
    cacheElement('musicFileInput', 'music-file-input');
    cacheElement('playSelectedBtn', 'play-selected');
    cacheElement('removeSelectedBtn', 'remove-selected');
    cacheElement('clearPlaylistBtn', 'clear-playlist');
    cacheElement('playPauseBtn', 'play-pause');
    cacheElement('prevTrackBtn', 'prev-track');
    cacheElement('nextTrackBtn', 'next-track');
    cacheElement('volumeSlider', 'volume-slider');
    cacheElement('volumeValue', 'volume-value');
    cacheElement('progressSlider', 'music-progress-slider');
    cacheElement('progressBar', 'music-progress-bar');
    cacheElement('currentTimeDisplay', 'current-time');
    cacheElement('totalTimeDisplay', 'total-time');
    cacheElement('nowPlayingInfo', 'now-playing-info');
    cacheElement('loopModeSelect', 'loop-mode');
    cacheElement('loopCountInput', 'loop-count');
    cacheElement('loopIntervalInput', 'loop-interval');
    
    // --- (5) 人脸与语音识别面板
    cacheElement('faceDetectionToggle', 'face-detection-toggle');
    
    // --- (6) 无人直播
    cacheElement('browseBtn', 'browse-folder-btn');
    cacheElement('nbLivePathInput', 'nb-live-path');
    cacheElement('submitBtn', 'nb-path');
    cacheElement('successToast', 'success-toast');
    cacheElement('toastMessage', 'toast-message');
    cacheElement('submitNbPath', 'submit-nb-path');

    // ----- 测试按钮及测试模态框 -----
    cacheElement('testButton', 'test-button');
    cacheElement('testModal', 'test-modal');
    cacheElement('testModalHeader', 'test-modal-drag-handle');
    cacheElement('testModalTabs', '.tabs[data-modal="test"]');
    cacheElement('closeTestModalButton', 'close-test-modal');
    cacheElement('fileInput', 'fileInput');
    cacheElement('toggleMediaFrame', 'toggle-media-frame');
    cacheElement('closeMediaFrame', 'close-media-frame');
    cacheElement('mediaFrameCloseButton', 'mediaFrameCloseButton');
    cacheElement('animationButtons', '.animation-button', true);
}

// 缓存单个元素（支持通过ID或选择器获取，处理NodeList）
function cacheElement(propName, selectorOrId, isNodeList = false, parentProp = null) {
    let element;
    if (parentProp) {
        const parent = elements[parentProp];
        if (!parent) return;
        element = isNodeList 
            ? parent.querySelectorAll(selectorOrId) 
            : parent.querySelector(selectorOrId);
    } else {
        element = isNodeList 
            ? document.querySelectorAll(selectorOrId) 
            : document.getElementById(selectorOrId) || document.querySelector(selectorOrId);
    }
    
    if (element) {
        // 使用WeakRef存储弱引用
        const ref = new WeakRef(element);
        idToRef.set(propName, ref);
        
        // 对于NodeList，递归处理每个元素
        if (isNodeList && element.length > 0) {
            for (let i = 0; i < element.length; i++) {
                const itemProp = `${propName}_${i}`;
                idToRef.set(itemProp, new WeakRef(element[i]));
            }
        }
    }
}

// 设置元素的 innerHTML 内容（自动处理元素是否存在）
export function setInnerHTML(propName, htmlContent) {
    const element = elements[propName];
    if (element instanceof Element) {
        element.innerHTML = htmlContent;
    }
}

// 向指定元素添加子元素
export function appendChildElement(parentProp, childElement) {
    const parentElement = elements[parentProp];
    if (parentElement) {
        parentElement.appendChild(childElement);
    }
}

// 从父元素中移除指定子元素
export function removeChildElement(parentProp, childElement) {
    const parentElement = elements[parentProp];
    if (parentElement) {
        parentElement.removeChild(childElement);
    }
}

// 监听DOM变化，自动清理被移除的元素
function setupDOMObserver() {
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            // 检查被移除的节点
            mutation.removedNodes.forEach((node) => {
                if (node instanceof HTMLElement) {
                    // 清理以该节点为根的所有引用
                    const toRemove = new Set();
                    idToRef.forEach((ref, prop) => {
                        const element = ref.deref();
                        if (element && node.contains(element)) {
                            toRemove.add(prop);
                        }
                    });
                    
                    toRemove.forEach(prop => {
                        idToRef.delete(prop);
                    });
                }
            });
        });
    });
    
    // 观察整个文档的变化
    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
}