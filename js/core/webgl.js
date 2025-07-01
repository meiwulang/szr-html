// webgl.js (优化版)

export let gl = null;
let program = null;
let videoTexture = null;
let positionBuffer = null;
let texCoordBuffer = null;

// ✨ 优化点1: 创建一个对象来缓存所有着色器变量的位置
let locations = {
    attributes: {},
    uniforms: {}
};

/**
 * 初始化WebGL上下文
 * @param {HTMLCanvasElement} canvasElement - 画布元素
 * @param {string} vertexShaderSource - 顶点着色器源码
 * @param {string} fragmentShaderSource - 片段着色器源码
 * @param {boolean} enableBlend - 是否启用透明度混合
 */
export function initWebGLContext(canvasElement, vertexShaderSource, fragmentShaderSource, enableBlend = true) {
    // 获取 WebGL 上下文，并优先请求高性能GPU
    gl = canvasElement.getContext('webgl', { powerPreference: 'high-performance' }) || 
         canvasElement.getContext('experimental-webgl', { powerPreference: 'high-performance' });

    if (!gl) {
        console.error('WebGL不可用，降级到Canvas 2D处理');
        return null;
    }

    // 启用透明度混合
    if (enableBlend) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    
    // 创建着色器
    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    
    // 创建着色器程序
    program = createProgram(gl, vertexShader, fragmentShader);
    gl.useProgram(program);

    // ✨ 优化点2: 在初始化时，一次性获取所有变量的位置并缓存起来
    locations.attributes.position = gl.getAttribLocation(program, "a_position");
    locations.attributes.texCoord = gl.getAttribLocation(program, "a_texCoord");
    
    locations.uniforms.image = gl.getUniformLocation(program, "u_image");
    locations.uniforms.bgColor = gl.getUniformLocation(program, "u_bgColor");
    locations.uniforms.tolerance = gl.getUniformLocation(program, "u_tolerance");
    locations.uniforms.antiAliasing = gl.getUniformLocation(program, "u_antiAliasing");
    locations.uniforms.spill = gl.getUniformLocation(program, "u_spill");
    
    // 创建位置缓冲区
    positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1.0, -1.0,  1.0, -1.0,
        -1.0,  1.0,  1.0,  1.0
    ]), gl.STATIC_DRAW);
    
    // 创建纹理坐标缓冲区
    texCoordBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        0.0, 1.0,  1.0, 1.0,
        0.0, 0.0,  1.0, 0.0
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

/**
 * 创建着色器
 * @param {WebGLRenderingContext} gl - WebGL上下文
 * @param {number} type - 着色器类型 (gl.VERTEX_SHADER 或 gl.FRAGMENT_SHADER)
 * @param {string} source - 着色器源码
 * @returns {WebGLShader} 创建的着色器对象
 */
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

/**
 * 创建着色器程序
 * @param {WebGLRenderingContext} gl - WebGL上下文
 * @param {WebGLShader} vertexShader - 顶点着色器
 * @param {WebGLShader} fragmentShader - 片段着色器
 * @returns {WebGLProgram} 创建的着色器程序对象
 */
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

/**
 * 绘制WebGL帧
 * @param {HTMLVideoElement} videoElement - 视频元素
 * @param {number} renderWidth - 渲染宽度
 * @param {number} renderHeight - 渲染高度
 * @param {Object} bgColorRGB - 背景颜色 (r, g, b)
 * @param {number} tolerance - 容忍度
 * @param {number} antiAliasingStrength - 抗锯齿强度
 * @param {number} spill - 溢出
 */
export function drawFrameWebGL(videoElement, renderWidth, renderHeight, bgColorRGB, tolerance, antiAliasingStrength, spill) {
    if (!gl || !program || !bgColorRGB) {
        return;
    }

    // ✨ 优化点3: 绘制函数变得更“纯粹”，只负责绑定和绘制，不再查询location
    
    // 视口设置为canvas尺寸
    gl.viewport(0, 0, renderWidth, renderHeight);
    
    // 设置视频纹理 (这是每帧的主要开销之一，无法避免但集中处理)
    gl.bindTexture(gl.TEXTURE_2D, videoTexture); 
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoElement);

    // 确保使用正确的程序
    gl.useProgram(program);
    
    // --- 设置属性 (Attributes) ---
    // 设置位置属性
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.enableVertexAttribArray(locations.attributes.position);
    gl.vertexAttribPointer(locations.attributes.position, 2, gl.FLOAT, false, 0, 0);
    
    // 设置纹理坐标属性
    gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
    gl.enableVertexAttribArray(locations.attributes.texCoord);
    gl.vertexAttribPointer(locations.attributes.texCoord, 2, gl.FLOAT, false, 0, 0);
    
    // --- 设置全局变量 (Uniforms) ---
    gl.uniform1i(locations.uniforms.image, 0); // 纹理单元0
    gl.uniform3f(locations.uniforms.bgColor, bgColorRGB.r / 255.0, bgColorRGB.g / 255.0, bgColorRGB.b / 255.0);
    gl.uniform1f(locations.uniforms.tolerance, tolerance);
    gl.uniform1f(locations.uniforms.antiAliasing, antiAliasingStrength);
    gl.uniform1f(locations.uniforms.spill, spill);
    
    // 绘制
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}