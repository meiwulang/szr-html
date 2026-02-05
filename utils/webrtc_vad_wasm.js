// WebRTC VAD WASM模块包装器
// 这个文件负责加载和初始化WebRTC VAD的WASM模块

// WebRTC VAD WASM模块URL
const VAD_WASM_URL = '/vendors/vad/webrtc_vad.wasm';

// 模块实例
let Module = null;

/**
 * 加载WebRTC VAD WASM模块
 * @returns {Promise<Object>} WASM模块实例
 */
export async function loadVADModule() {
    if (Module) {
        return Module;
    }
    
    return new Promise((resolve, reject) => {
        // 加载WASM模块
        fetch(VAD_WASM_URL)
            .then(response => response.arrayBuffer())
            .then(buffer => {
                // 初始化WASM模块
                const wasmModule = new WebAssembly.Module(buffer);
                const wasmInstance = new WebAssembly.Instance(wasmModule, {
                    env: {
                        memory: new WebAssembly.Memory({ initial: 256, maximum: 256 }),
                        table: new WebAssembly.Table({ initial: 0, element: 'anyfunc' }),
                    }
                });
                
                // 创建模块实例
                Module = {
                    VAD: class {
                        constructor(mode) {
                            this.instance = wasmInstance.exports;
                            this.mode = mode || 3;
                            this.handle = this.instance.WebRtcVad_Create();
                            this.instance.WebRtcVad_Init(this.handle);
                            this.instance.WebRtcVad_set_mode(this.handle, this.mode);
                        }
                        
                        process(buffer, sampleRate) {
                            // 分配内存
                            const byteLength = buffer.byteLength;
                            const ptr = this.instance.malloc(byteLength);
                            
                            // 复制数据到WASM内存
                            const heap = new Int16Array(this.instance.memory.buffer);
                            heap.set(buffer, ptr / 2);
                            
                            // 调用VAD处理函数
                            const result = this.instance.WebRtcVad_Process(
                                this.handle,
                                sampleRate,
                                ptr,
                                buffer.length
                            );
                            
                            // 释放内存
                            this.instance.free(ptr);
                            
                            return result;
                        }
                        
                        destroy() {
                            if (this.handle) {
                                this.instance.WebRtcVad_Free(this.handle);
                                this.handle = null;
                            }
                        }
                    }
                };
                
                resolve(Module);
            })
            .catch(error => {
                console.error('加载WebRTC VAD WASM模块失败:', error);
                reject(error);
            });
    });
}

/**
 * 获取WebRTC VAD模块实例
 * @returns {Object|null} WASM模块实例
 */
export function getVADModule() {
    return Module;
}

// 预加载模块
loadVADModule().catch(console.error); 