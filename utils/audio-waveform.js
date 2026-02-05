/**
 * 音波可视化组件
 * 用于显示语音输入的音量变化
 */

/**
 * 创建音波可视化组件
 * @param {Object} options 配置选项
 * @param {HTMLElement} options.container 容器元素
 * @param {number} [options.barCount=5] 音柱数量
 * @param {number} [options.barWidth=3] 音柱宽度(px)
 * @param {number} [options.barGap=3] 音柱间隔(px)
 * @param {number} [options.barHeight=20] 音柱高度(px)
 * @param {string} [options.activeColor='#007AFF'] 活动状态颜色
 * @param {string} [options.inactiveColor='#666'] 非活动状态颜色
 * @param {number} [options.minHeight=8] 最小高度(px)
 * @param {number} [options.maxHeight=20] 最大高度(px)
 * @returns {Object} 音波可视化组件实例
 */
export function createAudioWaveform(options = {}) {
    // 默认配置
    const config = {
        container: null,
        barCount: 5,
        barWidth: 3,
        barGap: 3,
        barHeight: 20,
        activeColor: '#007AFF',
        inactiveColor: '#666',
        minHeight: 8,
        maxHeight: 20,
        ...options
    };
    
    // 检查容器是否存在
    if (!config.container) {
        console.error('音波可视化组件: 未提供容器元素');
        return null;
    }
    
    // 创建音波容器
    const waveformContainer = document.createElement('div');
    waveformContainer.style.display = 'flex';
    waveformContainer.style.alignItems = 'center';
    waveformContainer.style.justifyContent = 'center';
    waveformContainer.style.gap = `${config.barGap}px`;
    waveformContainer.style.height = `${config.barHeight}px`;
    waveformContainer.style.margin = '10px 0';
    
    // 创建音柱元素
    const bars = [];
    const defaultHeights = [0.3, 0.5, 0.8, 0.5, 0.3]; // 默认高度比例
    
    // 生成音柱
    for (let i = 0; i < config.barCount; i++) {
        const bar = document.createElement('div');
        const heightRatio = i < defaultHeights.length ? defaultHeights[i] : defaultHeights[i % defaultHeights.length];
        
        bar.style.width = `${config.barWidth}px`;
        bar.style.height = `${heightRatio * config.minHeight}px`;
        bar.style.backgroundColor = config.inactiveColor;
        bar.style.borderRadius = '2px';
        bar.style.transition = 'all 0.1s ease';
        
        waveformContainer.appendChild(bar);
        bars.push(bar);
    }
    
    // 添加到容器
    config.container.appendChild(waveformContainer);
    
    // 音波状态
    let isActive = false;
    
    /**
     * 更新音波状态
     * @param {boolean} active 是否活动
     * @param {Object} [probabilities=null] VAD概率数据
     */
    function updateState(active, probabilities = null) {
        isActive = active;
        
        bars.forEach((bar, index) => {
            const heightRatio = index < defaultHeights.length ? defaultHeights[index] : defaultHeights[index % defaultHeights.length];
            
            // 根据活动状态和概率计算高度
            let animatedHeight;
            if (active) {
                // 如果有概率数据，使用它来调整高度
                if (probabilities && probabilities.isSpeech !== undefined) {
                    animatedHeight = probabilities.isSpeech * heightRatio * config.maxHeight;
                } else {
                    // 随机波动效果
                    animatedHeight = heightRatio * config.maxHeight * (Math.random() * 0.5 + 0.5);
                }
            } else {
                animatedHeight = heightRatio * config.minHeight;
            }
            
            // 应用样式
            bar.style.height = `${animatedHeight}px`;
            bar.style.backgroundColor = active ? config.activeColor : config.inactiveColor;
            
            // 活动状态时添加缩放动画
            if (active) {
                bar.style.transform = `scaleY(${Math.random() * 0.5 + 0.5})`;
            } else {
                bar.style.transform = 'scaleY(1)';
            }
        });
    }
    
    /**
     * 销毁音波可视化组件
     */
    function destroy() {
        if (waveformContainer && waveformContainer.parentNode) {
            waveformContainer.parentNode.removeChild(waveformContainer);
        }
    }
    
    // 返回组件实例
    return {
        updateState,
        destroy,
        isActive: () => isActive
    };
} 