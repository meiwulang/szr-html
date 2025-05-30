/**
 * 数字人拼音工具 - 专为唤醒词识别优化
 * 基于pinyin-pro库，提供拼音匹配和唤醒词判断功能
 */

// 期望通过<script>标签全局加载window.pinyinPro

// --- 配置状态 ---
let wakeWords = [];       // 存储唤醒词列表
let ignoreTone = true;    // 默认：拼音比较时忽略声调
let fuzzyLevel = 5;       // 默认：0-10，拼音匹配后的字符相似度阈值

// --- 配置管理 ---

/**
 * 设置唤醒词列表。
 * @param {string[]} words - 唤醒词字符串数组。
 */
export function setWakeWords(words) {
  wakeWords = Array.isArray(words) ? words.filter(word => word && word.trim() !== '') : [];
  console.log('Pinyin.js: 唤醒词设置为:', wakeWords);
}

/**
 * 获取当前唤醒词列表。
 * @returns {string[]} 唤醒词列表。
 */
export function getWakeWords() {
  return [...wakeWords]; // 返回副本
}

/**
 * 设置唤醒词检测时拼音比较是否忽略声调。
 * @param {boolean} ignore - true忽略声调，false考虑声调。
 */
export function setIgnoreTone(ignore) {
  ignoreTone = !!ignore;
  console.log('Pinyin.js: 忽略声调设置为:', ignoreTone);
}

/**
 * 获取当前忽略声调设置。
 * @returns {boolean} 如果忽略声调则返回true。
 */
export function getIgnoreTone() {
    return ignoreTone;
}

/**
 * 设置字符相似度的模糊匹配级别。
 * 此级别在拼音匹配后使用，用于确定匹配片段的字符与唤醒词的相似程度。
 * @param {number} level - 0(严格字符匹配)到10(宽松字符匹配)的整数。
 */
export function setFuzzyLevel(level) {
  fuzzyLevel = Math.max(0, Math.min(10, parseInt(level, 10) || 0));
  console.log('Pinyin.js: 模糊级别(字符相似度)设置为:', fuzzyLevel);
}

/**
 * 获取当前字符相似度的模糊匹配级别。
 * @returns {number} 模糊级别。
 */
export function getFuzzyLevel() {
    return fuzzyLevel;
}

// --- 核心拼音函数 ---

/**
 * 将文本转换为拼音字符串。这是一个通用工具。
 * 默认遵循全局'ignoreTone'设置。
 * @param {string} text - 要转换的中文文本。
 * @param {boolean} [currentIgnoreToneSetting=ignoreTone] - 可选覆盖全局ignoreTone设置。
 * @param {'symbol'|'num'|'none'} [toneTypeOption] - 更具体的声调类型控制。
 * @returns {string} 拼音表示形式。
 */
export function getText2Pinyin(text, currentIgnoreToneSetting = ignoreTone, toneTypeOption = null) {
  if (!text || typeof text !== 'string') return '';
  if (!window.pinyinPro) {
    console.error("pinyin-pro库未加载。");
    return "[pinyin-pro未加载]";
  }
  return window.pinyinPro.pinyin(text, {
    toneType: toneTypeOption ? toneTypeOption : (currentIgnoreToneSetting ? 'none' : 'symbol'),
    nonZh: 'consecutive', // 保留非中文字符在输出字符串中
    type: 'string' // 默认返回空格分隔的字符串
  });
}


/**
 * 新/改进：基于拼音匹配检测输入文本是否包含任何预定义唤醒词，然后进行字符相似度比较。
 *
 * @param {string} inputText - 要扫描唤醒词的文本(例如，ASR结果"你好,小志")。
 * @returns {object|null} 如果找到匹配则返回包含匹配详情的对象，否则返回null。
 * 匹配详情: {
 *     word: string,             // 列表中匹配的唤醒词(例如，"小智")
 *     matchedSubstring: string, // 输入文本中实际匹配的子字符串(例如，"小志")
 *     similarity: number,       // 匹配子字符串与唤醒词的字符相似度(0-100)
 *     pinyinInput: string,      // 匹配子字符串的拼音
 *     pinyinWakeWord: string    // 唤醒词的拼音
 * }
 */
export function detectWakeWord(inputText) {
  if (!inputText || typeof inputText !== 'string' || !wakeWords.length) {
    return null;
  }
  if (!window.pinyinPro) {
    console.error("pinyin-pro库未加载，无法进行检测。");
    return null;
  }

  let bestMatchOverall = null;

  // detectWakeWord内部比较的拼音选项：
  // - toneType由全局'ignoreTone'决定
  // - nonZh: 'removed'对于正确获取像"你好,小志"中的",小"或"小志"这样的片段的拼音并与"小智"的拼音比较至关重要
  // - type: 'array'然后join('')以创建连续的拼音字符串，如"xiaozhi"用于比较
  const pinyinComparisonOptions = {
    toneType: ignoreTone ? 'none' : 'symbol',
    nonZh: 'removed',
    multiple: false, // 多音字使用第一个拼音
    type: 'array'
  };

  for (const currentWakeWord of wakeWords) {
    if (!currentWakeWord) continue;

    const wakeWordPinyinArray = window.pinyinPro.pinyin(currentWakeWord, pinyinComparisonOptions);
    const wakeWordPinyin = wakeWordPinyinArray.join('');
    if (!wakeWordPinyin) continue; // 如果无法生成拼音则跳过

    const wakeWordCharLength = currentWakeWord.length;
    if (wakeWordCharLength === 0) continue;

    // 使用与唤醒词相同字符长度的滑动窗口遍历inputText
    for (let i = 0; i <= inputText.length - wakeWordCharLength; i++) {
      const subText = inputText.substring(i, i + wakeWordCharLength);
      
      const subTextPinyinArray = window.pinyinPro.pinyin(subText, pinyinComparisonOptions);
      const subTextPinyin = subTextPinyinArray.join('');

      if (subTextPinyin === wakeWordPinyin) {
        // 拼音匹配！现在检查字符相似度。
        // 示例：subText="小志"，currentWakeWord="小智"。它们的拼音(无声调)相同。
        // `pinyinPro.match`将基于字符给出相似度分数。
        const similarityScore = window.pinyinPro.match(subText, currentWakeWord, {
          precision: 'high', // 推荐用于准确性
          mode: 'fuzzy'      // 允许一些字符差异
        }) * 100; // 转换为百分比

        // 字符相似度阈值，由fuzzyLevel导出
        // fuzzyLevel = 0  -> threshold = 100(需要完全字符匹配)
        // fuzzyLevel = 5  -> threshold = 60(允许一些差异，例如"志" vs "智"可能通过)
        // fuzzyLevel = 10 -> threshold = 20(非常宽松的字符匹配)
        const characterSimilarityThreshold = 100 - (fuzzyLevel * 8);

        if (similarityScore >= characterSimilarityThreshold) {
          // 这是一个合格的匹配。
          // 如果比之前的任何匹配都好(相似度更高)，则存储它。
          if (!bestMatchOverall || similarityScore > bestMatchOverall.similarity) {
            bestMatchOverall = {
              word: currentWakeWord,
              matchedSubstring: subText,
              similarity: similarityScore,
              pinyinInput: subTextPinyin, // 用于显示/调试
              pinyinWakeWord: wakeWordPinyin // 用于显示/调试
            };
          }
        }
      }
    }
  }
  return bestMatchOverall;
}


/**
 * 使用详细检测逻辑简单布尔检查是否检测到任何唤醒词。
 * @param {string} text - 输入文本。
 * @returns {boolean} 如果检测到唤醒词则返回true，否则返回false。
 */
export function isWakeWord(text) {
  return !!detectWakeWord(text);
}

// 供直接使用或兼容性使用，尽管pinyinPro通常在window上
export const pinyin = window.pinyinPro?.pinyin;
export const match = window.pinyinPro?.match;
export const segment = window.pinyinPro?.segment;