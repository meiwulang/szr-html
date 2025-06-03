/**
 * 数字人拼音工具 - 专为唤醒词识别优化
 * 基于pinyin-pro库，提供拼音匹配和唤醒词判断功能
 */

// 如果window.pinyinPro不存在，则通过<script>标签加载pinyin-pro.min.js


// 供直接使用或兼容性使用，尽管pinyinPro通常在window上
export const pinyin = window.pinyinPro?.pinyin;
export const match = window.pinyinPro?.match;
export const segment = window.pinyinPro?.segment;

/**
 * 获取无声调、无分隔符的拼音字符串
 * @param {string} text - 中文文本
 * @returns {string} 拼音字符串，例如："xiaozhi"
 */
export function getPinyinString(text) {
  const pinyinArray = pinyin(text, { 
    toneType: 'none', 
    type: 'array', 
    nonZh: 'removed', 
    multiple: false 
  });
  return pinyinArray.join('');
}

/**
 * 获取带声调的拼音字符串
 * @param {string} text - 中文文本
 * @returns {string} 带声调的拼音字符串，例如："xiǎo zhī"
 */
export function getPinyinWithTone(text) {
  return pinyin(text, { 
    toneType: 'symbol', 
    type: 'string', 
    nonZh: 'removed' 
  });
}

/**
 * 获取拼音首字母
 * @param {string} text - 中文文本
 * @returns {string} 拼音首字母字符串，例如："xz"
 */
export function getPinyinInitials(text) {
  const pinyinArray = pinyin(text, { 
    pattern: 'first', 
    type: 'array', 
    nonZh: 'removed' 
  });
  return pinyinArray.join('');
}

/**
 * 获取拼音数组
 * @param {string} text - 中文文本
 * @param {boolean} withTone - 是否保留声调
 * @returns {string[]} 拼音数组，例如：["xiao", "zhi"]
 */
export function getPinyinArray(text, withTone = false) {
  return pinyin(text, { 
    toneType: withTone ? 'symbol' : 'none', 
    type: 'array', 
    nonZh: 'removed' 
  });
}

/**
 * 获取多音字的所有可能拼音组合
 * @param {string} text - 中文文本
 * @returns {string[][]} 多音字的所有拼音组合
 */
export function getMultiplePinyin(text) {
  return pinyin(text, { 
    multiple: true, 
    type: 'array', 
    nonZh: 'removed'
  });
}

/**
 * 检查文本是否与拼音匹配
 * @param {string} pinyin - 拼音字符串
 * @param {string} text - 中文文本
 * @returns {boolean} 是否匹配
 */
export function isPinyinMatch(pinyin, text) {
  return match(pinyin, text);
}

/**
 * 按音节分割中文文本
 * @param {string} text - 中文文本
 * @returns {string[]} 分割后的音节数组
 */
export function segmentText(text) {
  return segment(text);
}

/**
 * 获取拼音与汉字的对应关系
 * @param {string} text - 中文文本
 * @param {boolean} withTone - 是否保留声调
 * @returns {Array<{text: string, pinyin: string}>} 拼音汉字对应关系
 */
export function getPinyinPairs(text, withTone = false) {
  const chars = text.split('');
  const pinyins = pinyin(text, { 
    toneType: withTone ? 'symbol' : 'none', 
    type: 'array', 
    nonZh: 'kept' 
  });
  
  return chars.map((char, index) => ({
    text: char,
    pinyin: pinyins[index]
  }));
}

/**
 * 检查文本是否可能是唤醒词（基于拼音匹配）
 * @param {string} wakeWord - 唤醒词
 * @param {string} inputText - 输入文本
 * @returns {boolean} 是否可能是唤醒词
 */
export function isWakeWordMatch(wakeWord, inputText) {
  const wakeWordPinyin = getPinyinString(wakeWord);
  const inputPinyin = getPinyinString(inputText);
  
  return inputPinyin.includes(wakeWordPinyin);
}

/**
 * 将文本转换为拼音首字母缩写
 * @param {string} text - 中文文本
 * @returns {string} 拼音首字母缩写，例如："小智" -> "xz"
 */
export function getPinyinAcronym(text) {
  return segment(text)
    .map(word => {
      const firstChar = pinyin(word, { pattern: 'first', type: 'array' })[0];
      return firstChar || '';
    })
    .join('');
}

/**
 * 按声母韵母分解拼音
 * @param {string} text - 中文文本
 * @returns {Array<{initial: string, final: string}>} 声母韵母数组
 */
export function getPinyinInitialFinal(text) {
  const pinyinStr = pinyin(text, { toneType: 'none', type: 'array' });
  
  return pinyinStr.map(py => {
    const initial = py.match(/^[bpmfdtnlgkhjqxzcsryw]*/)[0];
    const final = py.slice(initial.length);
    return { initial, final };
  });
}