// DOM元素缓存对象，用于存储获取到的DOM元素
export const elements = {};

let isInitialized = false;

export function domInit() {
    if (isInitialized) {
        console.warn('DOM管理器已经初始化');
        return;
    }
    // 执行缓存DOM元素到变量的操作，确保DOM元素被提前获取并缓存
    cacheElements();
    isInitialized = true;
}

// 缓存常用DOM元素，避免重复查询
function cacheElements() {
    // ----- 零、必要元素 -----
    elements.sessionId = document.getElementById('sessionid')?.value;
    elements.mainContainer = document.querySelector('.main-container');
    elements.uiElements = document.querySelectorAll('[data-ui]');
    // ----- 测试按钮
    elements.testMediaPlayerButton = document.getElementById('test-media-player-btn');
    elements.testChatMediaButton = document.getElementById('test-chat-media');
    // ----- 数字人重置按钮 -----
    elements.resetDhButton = document.getElementById('reset-dh-button');
    
    // ----- 知识库相关元素 -----
    // 数据库连接表单元素
    elements.dbConnectionForm = document.getElementById('db-connection-form');
    elements.dbUrl = document.getElementById('db-url');
    elements.dbName = document.getElementById('db-name');
    elements.dbUsername = document.getElementById('db-username');
    elements.dbPassword = document.getElementById('db-password');
    elements.testConnectionBtn = document.getElementById('test-connection');
    elements.saveConnectionBtn = document.getElementById('save-connection');
    elements.submitConnectionBtn = document.getElementById('submit-connection');
    elements.connectionList = document.getElementById('connection-list');
    
    // 知识库文件上传元素
    elements.knowledgeFileInput = document.getElementById('knowledge-file-input');
    elements.knowledgeFileList = document.getElementById('knowledge-file-list');
    elements.processFilesBtn = document.getElementById('process-files');
    elements.clearFilesBtn = document.getElementById('clear-files');
    
    // ----- 媒体框相关元素 -----
    elements.mediaFrame = document.getElementById('mediaFrame');
    elements.mediaContent = document.getElementById('mediaContent');
    elements.fileInput = document.getElementById('fileInput');
    elements.uploadZone = document.querySelector('.upload-zone');
    elements.mediaFrameCloseButton = document.getElementById('mediaFrameCloseButton');
    elements.mediaRemoveButton = document.getElementById('mediaRemoveButton');
    elements.animationButtons = document.querySelectorAll('.animation-button');
    elements.particleCascade = document.querySelector('.particle-cascade');
    // 数据流效果元素
    elements.dataStreamLeft = elements.mediaFrame?.querySelector('.data-stream-left');
    elements.dataStreamRight = elements.mediaFrame?.querySelector('.data-stream-right');
    elements.dataStreamTop = elements.mediaFrame?.querySelector('.data-stream-top');
    elements.dataStreamBottom = elements.mediaFrame?.querySelector('.data-stream-bottom');
    // 动画按钮组
    elements.animationButtons = document.querySelectorAll('.animation-button');
    // ----- 语音识别 ifream
    elements.asrIframe = document.getElementById('asr-iframe');
    // ----- 状态元素
    elements.canvasStatus = document.getElementById('canvas-status');
    elements.statusElement = document.getElementById('info_div');
    elements.asrStatusElement = document.getElementById('asr-status');
    elements.asrInfoElement = document.getElementById('asr_info_div');
    elements.windowStatusElement = document.getElementById('canvas-status');
    elements.wakeupInfoElement = document.getElementById('wake_info_div');
    
    // ----- ASR语音识别相关元素 -----
    // ASR基本元素
    // elements.wssip = document.getElementById('wssip');
    // elements.wsslink = document.getElementById('wsslink');
    // elements.infoWslink = document.getElementById('info_wslink');
    elements.asrResultArea = document.getElementById('asrVarArea');
    elements.asrBtnConnect = document.getElementById('asr-btn-connect');
    elements.asrBtnStart = document.getElementById('asr-btn-start');
    elements.asrBtnStop = document.getElementById('asr-btn-stop');
    elements.asrAudioRecord = document.getElementById('asr-audio-record');
    
    elements.asrWakeupWord = document.getElementById('wakeupWord');
    elements.asrWakeupWordBtn = document.getElementById('wakeupWordBtn');
    elements.asrWakeupDetectionToggle = document.getElementById('wakeup-detection-toggle');
    elements.asrWakeupTimeout = document.getElementById('wakeup-timeout');
    elements.asrWakeupTimeoutValue = document.getElementById('wakeup-timeout-value');
    
    // ASR录音模式选择
    elements.asrMicRadio = document.getElementById('asr-mic-radio');
    elements.asrFileRadio = document.getElementById('asr-file-radio');
    
    // ASR模型选择
    elements.asrTwopassRadio = document.getElementById('asr-2pass-radio');
    elements.asrOnlineRadio = document.getElementById('asr-online-radio');
    elements.asrOfflineRadio = document.getElementById('asr-offline-radio');
    
    // ASR文件上传
    elements.asrUpfile = document.getElementById('asr-upfile');
    
    // ASR模式设置区域
    elements.asrMicModeDiv = document.getElementById('asr-mic-mode-div');
    elements.asrRecModeDiv = document.getElementById('asr-rec-mode-div');
    elements.asrUseItnDiv = document.getElementById('asr-use-itn-div');
    
    // ITN设置
    elements.asrItnFalse = document.getElementById('asr-itn-false');
    elements.asrItnTrue = document.getElementById('asr-itn-true');
    
    // 热词设置
    elements.asrVarHot = document.getElementById('asr-var-hot');
    
    // 高级设置
    elements.asrToggleAdvanced = document.getElementById('asr-toggle-advanced');
    elements.asrAdvancedSettings = document.getElementById('asr-advanced-settings');
    elements.settingsModalToggle = document.getElementById('settings-modal-toggle');
    
    // 音量控制
    // elements.thresholdSliderASR = document.getElementById('threshold-slider');
    // elements.thresholdValueDisplay = document.getElementById('threshold-value-display');
    // elements.asrSpeakerDetectionToggle = document.getElementById('asr-speaker-detection-toggle');
    // elements.asrMuteDurationSlider = document.getElementById('asr-mute-duration-slider');
    // elements.asrMuteDurationValue = document.getElementById('asr-mute-duration-value');
    // elements.asrVolumeBar = document.getElementById('asr-volume-bar');
    // elements.asrAudioVolumeBar = document.getElementById('asr-audio-volume-bar');
    
    // 人脸检测相关元素
    elements.faceDetectionContainer = document.getElementById('face-detection-container');
    elements.faceVideo = document.getElementById('face-video');
    elements.faceCanvas = document.getElementById('face-canvas');
    elements.faceStatus = document.getElementById('face-status');
    elements.faceControls = document.getElementById('face-controls');
    elements.faceCloseBtn = document.getElementById('face-close-btn');
    elements.faceRegisterBtn = document.getElementById('face-register-btn');
    
    // 人脸检测设置
    elements.faceDetectionToggle = document.getElementById('face-detection-toggle');
    elements.faceAdvancedSettings = document.getElementById('face-advanced-settings');
    elements.faceVerificationToggle = document.getElementById('face-verification-toggle');
    elements.faceDetectionInterval = document.getElementById('face-detection-interval');
    elements.faceDetectionIntervalValue = document.getElementById('face-detection-interval-value');
    elements.faceVerificationThreshold = document.getElementById('face-verification-threshold');
    elements.faceVerificationThresholdValue = document.getElementById('face-verification-threshold-value');
    elements.faceVerificationTimeout = document.getElementById('face-verification-timeout');
    elements.faceVerificationTimeoutValue = document.getElementById('face-verification-timeout-value');
    elements.faceClearProfilesBtn = document.getElementById('face-clear-profiles-btn');
    
    // 人脸注册对话框
    elements.faceRegisterDialog = document.getElementById('face-register-dialog');
    elements.faceRegisterClose = document.getElementById('face-register-close');
    elements.faceRegisterPreview = document.getElementById('face-register-preview');
    elements.faceRegisterVideo = document.getElementById('face-register-video');
    elements.faceRegisterCanvas = document.getElementById('face-register-canvas');
    elements.faceRegisterStatus = document.getElementById('face-register-status');
    elements.faceProfileName = document.getElementById('face-profile-name');
    elements.faceRegisterCancel = document.getElementById('face-register-cancel');
    elements.faceRegisterConfirm = document.getElementById('face-register-confirm');
    
    // ----- 一、界面直接元素 -----
    // --- (1) 数字人画板元素
    elements.mediaElement = document.getElementById('media');
    elements.canvas = document.getElementById('canvas');
    // elements.canvas = document.getElementById('canvas');
    elements.audioElement = document.getElementById('audio');
    elements.showChatModalButton = document.getElementById('show-chat-modal');
    elements.settingsButton = document.getElementById('settings-button');
    elements.closeModalButton = document.getElementById('close-modal');
    // ----- 对话框元素
    elements.chatModal = document.getElementById('chatModal');
    elements.chatModalHeader = document.getElementById('chatModalHeader');
    elements.chatContainer = document.getElementById('chatContainer');
    // ----- 小屏下的语音按钮
    elements.voiceRecognitionButton = document.getElementById('voice-recognition-button');
    // ----- 科技感媒体播放框
    elements.techMediaPlayer = document.getElementById('tech-media-player');

    // ----- 二、数字人控制面板 -----
    // --- (1) 基础设置面板
    // 1.数字人控制，启动与关闭
    elements.settingsModal = document.getElementById('settings-modal');
    elements.tabsContainer = document.querySelector('.tabs[data-modal="settings"]');
    elements.tabButtons = document.querySelectorAll('.tab-button');
    elements.activeTabButton = document.querySelector('.tab-button.active');
    elements.tabContents = document.querySelectorAll('.tab-content');
    elements.dragHandle = document.getElementById('drag-handle');
    elements.useSTUN = document.getElementById('use-stun');
    elements.useCanvas2DContainer = document.getElementById('use-canvas2d-container');
    elements.useCanvas2DInfo = document.getElementById('use-canvas2d-info');
    elements.useCanvas2D = document.getElementById('use-canvas2d');
    elements.startButton = document.getElementById('start');
    elements.stopButton = document.getElementById('stop');
    // 2.远程控制，远程WS连接
    elements.connectWSButton = document.getElementById('connect-ws-btn');
    elements.disconWsButton = document.getElementById('disconnect-ws-btn');
    // 3.对话控制，发送对话
    elements.echoForm = document.getElementById('echo-form'); // 对话发送表单
    elements.sendMessageButtonInSettingsModal = elements.echoForm.querySelector('button[type="button"]');
    elements.messageInput = document.getElementById('message');
    elements.interruptToggle = document.getElementById('interrupt-toggle');
    elements.messageTypeSelect = document.getElementById('message-type-select');
    // 4.人设控制
    elements.configSelect = document.getElementById('config-select');
    elements.submitConfigButton = document.getElementById('submit-config');
    // --- (2) 对话框面板
    elements.chatModal = document.getElementById('chatModal');
    elements.chatInputArea = document.querySelector('.chat-input-area');
    elements.closeChatModalButton = document.getElementById('close-chat-modal');
    elements.chatInput = document.getElementById('chat-input');
    elements.sendMessageButtonInChatModal = elements.chatModal.querySelector('button[type="button"]');
    elements.themeButtons = document.getElementById('theme-buttons');
    // 查询所有themeButtons的子标签为button的元素
    elements.themeButtonsBtns = elements.themeButtons.querySelectorAll('button');
    elements.fontSizeSlider = document.getElementById('fontSizeSlider');
    elements.fontSizeValue = document.getElementById('fontSizeValue');
    elements.fontFamilySelect = document.getElementById('fontFamily');
    elements.modalOpacitySlider = document.getElementById('modalOpacitySlider');
    elements.modalOpacityValue = document.getElementById('modalOpacityValue');
    elements.containerOpacitySlider = document.getElementById('containerOpacitySlider');
    elements.containerOpacityValue = document.getElementById('containerOpacityValue');
    elements.messageOpacitySlider = document.getElementById('messageOpacitySlider');
    elements.messageOpacityValue = document.getElementById('messageOpacityValue');
    elements.hideHeaderCheckbox = document.getElementById('hideHeaderSwitch');
    elements.hideChatAreaCheckbox = document.getElementById('hideChatAreaSwitch');
    elements.sendMessageBtn = document.getElementById('sendMessage');
    elements.chatModalheader = document.querySelector('.chat-modal-header');
    elements.chatContainer = document.getElementById('chatContainer');
    elements.chatImages = document.querySelectorAll('.chat-item .chat-message img');
    elements.imagePreviewModal = document.getElementById('image-preview-modal');
    elements.imagePreview = document.getElementById('image-preview');
    // --- (2) 外观面板
    // 1.背景图片设置
    elements.backgroundContainer = document.getElementById('background-container');
    elements.backgroundVideo = document.getElementById('background-video');
    elements.backgroundGif = document.getElementById('background-gif');
    elements.backgroundImage = document.getElementById('background-image');
    elements.bgPresetItems = document.querySelectorAll('.bg-preset-item');
    elements.backgroundUpload = document.getElementById('backgroundUpload');  // 上传背景图片按钮
    // 2.UI设置
    elements.uiAutoHideSwitch = document.getElementById('uiAutoHideSwitch');
    elements.uiAutoHideDelay = document.getElementById('uiAutoHideDelay');
    elements.uiAutoHideDelayValue = document.getElementById('uiAutoHideDelayValue');
    // 3.对话框外观
    elements.chatOpacitySlider = document.getElementById('chatOpacitySlider');
    elements.chatOpacityValue = document.getElementById('chatOpacityValue');
    // 4.绿幕设置
    elements.bgColorPicker = document.getElementById('bgColorPicker');  // 颜色选择器显示十六进制值
    elements.bgColorValue = document.getElementById('bgColorValue');
    elements.bgColorPickerButton = document.getElementById('bgColorPickerButton');
    elements.toleranceSlider = document.getElementById('toleranceSlider');  // 容差滑块
    elements.toleranceValue = document.getElementById('toleranceValue');
    elements.antialiasingSlider = document.getElementById('antialiasingSlider');  // 新增：抗锯齿拖动条
    elements.antialiasingValue = document.getElementById('antialiasingValue');
    // 新增：WebGL加速设置
    elements.showPerformanceStats = document.getElementById('showPerformanceStats');
    elements.performanceStats = document.getElementById('performance-stats');
    // 5.数字人外观
    elements.originRatioLockCheckbox = document.getElementById('originRatioLockCheckbox');  // 锁定数字人原始原比例
    elements.ratioLockCheckbox = document.getElementById('ratioLockCheckbox');  // 锁定数字人当前比例
    elements.customWidthSlider = document.getElementById('customWidthSlider');  // 数字人宽度滑动条
    elements.customWidthValue = document.getElementById('customWidthValue');  // 数字人宽度输入框
    elements.customHeightSlider = document.getElementById('customHeightSlider');  // 数字人高度滑动条
    elements.customHeightValue = document.getElementById('customHeightValue');  // 数字人高度输入框
    // --- (3) 位置面板
    // 1.数字人缩小后的位置模式
    elements.mediaTechPositionModeSelect = document.getElementById('mediaTechPositionMode');  // 播放媒体时数字人缩小后位置模式
    elements.digitalHumanWidthSlider = document.getElementById('digitalHumanWidthSlider');  // 缩小后的数字人宽度滑动条
    elements.digitalHumanWidthValue = document.getElementById('digitalHumanWidthValue');  // 缩小后的数字人宽度输入框
    elements.setCurrentWidthButton = document.getElementById('setCurrentWidthButton');  // "使用当前宽度"按钮
    elements.xOffsetSlider = document.getElementById('xOffsetSlider');  // 数字人 XY 轴位置
    elements.xOffsetValue = document.getElementById('xOffsetValue');
    elements.yOffsetSlider = document.getElementById('yOffsetSlider');
    elements.yOffsetValue = document.getElementById('yOffsetValue');
    // --- 数字人位置快速定位
    elements.positionLeftBottom = document.getElementById('positionLeftBottom');
    elements.positionRightBottom = document.getElementById('positionRightBottom');
    elements.positionCenterMiddle = document.getElementById('positionCenterMiddle');
    elements.positionCenterBottom = document.getElementById('positionCenterBottom');
    // 2.背景位置调整
    elements.bgXOffsetSlider = document.getElementById('bgXOffsetSlider');  // 背景水平位置
    elements.bgXOffsetValue = document.getElementById('bgXOffsetValue');
    elements.bgYOffsetSlider = document.getElementById('bgYOffsetSlider');  // 背景垂直位置
    elements.bgYOffsetValue = document.getElementById('bgYOffsetValue');
    elements.bgScaleSlider = document.getElementById('bgScaleSlider');  // 背景缩放比例
    elements.bgScaleValue = document.getElementById('bgScaleValue');
    elements.bgFitWidth = document.getElementById('bgFitWidth');  // 宽度铺满
    elements.bgFitHeight = document.getElementById('bgFitHeight');   // 高度铺满
    elements.bgFitFill = document.getElementById('bgFitFill');
    // 3.对话框位置调整
    elements.chatXPositionSlider = document.getElementById('chatXPositionSlider');
    elements.chatXPositionValue = document.getElementById('chatXPositionValue');
    elements.chatYPositionSlider = document.getElementById('chatYPositionSlider');
    elements.chatYPositionValue = document.getElementById('chatYPositionValue');
    elements.chatPosLeftCenter = document.getElementById('chatPosLeftCenter');
    elements.chatPosCenterBottom = document.getElementById('chatPosCenterBottom');
    elements.chatPosRightCenter = document.getElementById('chatPosRightCenter');
    elements.chatPosLeftBottom = document.getElementById('chatPosLeftBottom');
    elements.chatPosRightBottom = document.getElementById('chatPosRightBottom');
    elements.chatWidthSlider = document.getElementById('chatWidthSlider');
    elements.chatWidthValue = document.getElementById('chatWidthValue');
    elements.chatHeightSlider = document.getElementById('chatHeightSlider');
    elements.chatHeightValue = document.getElementById('chatHeightValue');
    // --- (4) 音乐面板
    elements.musicPlayer = document.getElementById('music-player');
    elements.musicPlaylist = document.getElementById('music-playlist');
    elements.musicPlaylistUl = document.getElementById('music-playlist-ul');
    elements.musicFileInput = document.getElementById('music-file-input');
    elements.playSelectedBtn = document.getElementById('play-selected');
    elements.removeSelectedBtn = document.getElementById('remove-selected');
    elements.clearPlaylistBtn = document.getElementById('clear-playlist');
    elements.playPauseBtn = document.getElementById('play-pause');
    elements.prevTrackBtn = document.getElementById('prev-track');
    elements.nextTrackBtn = document.getElementById('next-track');
    elements.volumeSlider = document.getElementById('volume-slider');
    elements.volumeValue = document.getElementById('volume-value');
    elements.progressSlider = document.getElementById('music-progress-slider');
    elements.progressBar = document.getElementById('music-progress-bar');
    elements.currentTimeDisplay = document.getElementById('current-time');
    elements.totalTimeDisplay = document.getElementById('total-time');
    elements.nowPlayingInfo = document.getElementById('now-playing-info');
    elements.loopModeSelect = document.getElementById('loop-mode');
    elements.loopCountInput = document.getElementById('loop-count');
    elements.loopIntervalInput = document.getElementById('loop-interval');
    // --- (5) 人脸与语音识别面板
    elements.faceDetectionToggle = document.getElementById('face-detection-toggle');
    // --- (6) 无人直播
    elements.browseBtn = document.getElementById('browse-folder-btn');
    elements.nbLivePathInput = document.getElementById('nb-live-path');
    elements.submitBtn = document.getElementById('nb-path');
    elements.successToast = document.getElementById('success-toast');
    elements.toastMessage = document.getElementById('toast-message');
    elements.submitNbPath = document.getElementById('submit-nb-path');

    // ----- 测试按钮及测试模态框 -----
    elements.testButton = document.getElementById('test-button');
    elements.testModal = document.getElementById('test-modal');
    elements.testModalHeader = document.getElementById('test-modal-drag-handle');
    elements.testModalTabs = document.querySelector('.tabs[data-modal="test"]');
    elements.closeTestModalButton = document.getElementById('close-test-modal');
    elements.fileInput = document.getElementById('fileInput');
    elements.toggleMediaFrame = document.getElementById('toggle-media-frame');
    elements.closeMediaFrame = document.getElementById('close-media-frame');
    elements.mediaFrameCloseButton = document.getElementById('mediaFrameCloseButton');
    elements.animationButtons = document.querySelectorAll('.animation-button');
}

// 设置元素的 innerHTML 内容
export function setInnerHTML(element, htmlContent) {
    if (element instanceof Element) {
        element.innerHTML = htmlContent;
    }
}

// 向指定元素添加子元素
export function appendChildElement(parentElementId, childElement) {
    const parentElement = elements[parentElementId];
    if (parentElement) {
        parentElement.appendChild(childElement);
    }
}

// 从父元素中移除指定子元素
export function removeChildElement(parentElementId, childElement) {
    const parentElement = elements[parentElementId];
    if (parentElement) {
        parentElement.removeChild(childElement);
    }
}