
export let gl = null;
let program = null;
let videoTexture = null;
let positionBuffer = null;
let texCoordBuffer = null;


export function initWebGLContext(canvasElement, vertexShaderSource, fragmentShaderSource, enableBlend = true) {
    // 获取 WebGL 上下文
    gl = canvasElement.getContext('webgl') || canvasElement.getContext('experimental-webgl');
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

// 绘制
export function drawFrameWebGL(videoElement, renderWidth, renderHeight, bgColorRGB, tolerance, antiAliasingStrength, spill) {
    // console.log("正在绘制WebGL");
    if (gl && program && bgColorRGB) {
        // 视口设置为canvas尺寸
        gl.viewport(0, 0, renderWidth, renderHeight);
        
        // 设置视频纹理
        gl.bindTexture(gl.TEXTURE_2D, videoTexture); 
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoElement);

        // 确保使用正确的程序，避免打包时被乱排
        gl.useProgram(program);
        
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
        const spillLocation = gl.getUniformLocation(program, "u_spill");
        
        gl.uniform1i(imageLocation, 0); // 纹理单元0
        gl.uniform3f(bgColorLocation, bgColorRGB.r/255, bgColorRGB.g/255, bgColorRGB.b/255);
        gl.uniform1f(toleranceLocation, tolerance);
        gl.uniform1f(antiAliasingLocation, antiAliasingStrength);
        gl.uniform1f(spillLocation, spill);
        
        // 绘制
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
}
