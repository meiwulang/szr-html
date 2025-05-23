import { httpPost } from '../../utils/http.js';

// 创建WebRTC PeerConnection对象
export function createPeerConnection(config) {
    return new RTCPeerConnection(config);
}

// 为 PeerConnection 添加视频和音频的收发器
export function addTransceivers(pc) {
    pc.addTransceiver('video', { direction: 'recvonly' });
    pc.addTransceiver('audio', { direction: 'recvonly' });
    return pc;
}

// 创建并设置本地描述（offer），等待ICE收集完成
export function createOfferAndSetLocalDescription(pc) {
    return pc.createOffer().then((offer) => {
        return pc.setLocalDescription(offer);
    }).then(() => {
        return new Promise((resolve) => {
            const checkState = () => {
                if (pc.iceGatheringState === 'complete') {
                    pc.removeEventListener('icegatheringstatechange', checkState);
                    resolve();
                }
            };
            pc.addEventListener('icegatheringstatechange', checkState);
        });
    });
}

// 向指定服务器发送本地描述（offer），获取并设置远程描述（answer）
export async function exchangeDescriptions(pc, offer, serverUrl) {
    try {
        // 1. 明确等待 httpPost 的结果
        const answer = await httpPost(serverUrl, {
            sdp: offer.sdp,
            type: offer.type
        });
        
        // 2. 验证 answer 是否符合预期
        console.log("原始 answer:", answer);
        
        // 3. 设置远程描述（注意这也是一个异步操作）
        await pc.setRemoteDescription(answer);
        
        // 4. 返回最终结果
        return answer;
    } catch (error) {
        console.error("设置远程描述失败:", error);
        throw error;
    }
}

// 处理WebRTC连接的视频轨道，返回视频元素方便后续操作
export function handleVideoTrack(pc, videoElement) {
    pc.addEventListener('track', (evt) => {
        if (evt.track.kind === 'video') {
            videoElement.srcObject = evt.streams[0];
            videoElement.addEventListener('canplaythrough', () => {
                videoElement.play();
            });
        }
    });
    return videoElement;
}

// 处理WebRTC连接的音频轨道，返回音频元素方便后续操作
export function handleAudioTrack(pc, audioElement) {
    pc.addEventListener('track', (evt) => {
        if (evt.track.kind === 'audio') {
            audioElement.srcObject = evt.streams[0];
        }
    });
    return audioElement;
}

// 关闭WebRTC PeerConnection，停止所有相关的媒体轨道（视频和音频）
export function closeConnection(pc, videoElement, audioElement) {
    if (pc) {
        // 关闭所有收发器的轨道
        pc.getReceivers().forEach(receiver => {
            if (receiver.track) {
                receiver.track.stop();
            }
        });
        pc.close();
    }
    if (videoElement && videoElement.srcObject) {
        const tracks = videoElement.srcObject.getTracks();
        tracks.forEach(track => {
            track.stop();
        });
        videoElement.srcObject = null;
    }
    if (audioElement && audioElement.srcObject) {
        const tracks = audioElement.srcObject.getTracks();
        tracks.forEach(track => {
            track.stop();
        });
        audioElement.srcObject = null;
    }
    return true;
}