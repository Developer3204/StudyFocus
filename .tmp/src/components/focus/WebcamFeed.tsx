import React, { useRef, useEffect, useState } from 'react';
import { Loader2, CameraOff } from 'lucide-react';
import { FocusState } from '@/hooks/useFocusDetection';
import { motion, AnimatePresence } from 'framer-motion';

interface WebcamFeedProps {
  isModelLoaded: boolean;
  focusState: FocusState;
  processVideoFrame: (video: HTMLVideoElement) => any;
  sessionActive: boolean;
}

export const WebcamFeed: React.FC<WebcamFeedProps> = ({ 
  isModelLoaded, 
  focusState, 
  processVideoFrame,
  sessionActive
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hasCameraAccess, setHasCameraAccess] = useState(true);
  const requestRef = useRef<number>();

  useEffect(() => {
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { width: 640, height: 480, frameRate: 30 } 
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.error("Camera access denied:", err);
        setHasCameraAccess(false);
      }
    };
    startCamera();
    
    return () => {
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const drawLandmarks = (result: any) => {
    if (!canvasRef.current || !result.faceLandmarks?.[0]) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const landmarks = result.faceLandmarks[0];
    const color = focusState === 'focused' ? '#22c55e' : (focusState === 'distracted' ? '#f97316' : '#94a3b8');
    
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.6;

    // Draw key points (eyes, nose, mouth)
    const keyIndices = [33, 133, 160, 158, 153, 144, 362, 263, 385, 387, 373, 380, 1, 61, 291, 0, 13, 14];
    
    keyIndices.forEach(idx => {
      const p = landmarks[idx];
      ctx.beginPath();
      ctx.arc(p.x * canvas.width, p.y * canvas.height, 2, 0, 2 * Math.PI);
      ctx.fill();
    });
  };

  const animate = () => {
    if (videoRef.current && videoRef.current.readyState >= 2 && sessionActive) {
      const result = processVideoFrame(videoRef.current);
      if (result) {
        drawLandmarks(result);
      }
    }
    requestRef.current = requestAnimationFrame(animate);
  };

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [sessionActive, focusState]);

  const getBorderColor = () => {
    if (focusState === 'focused') return 'border-focused shadow-[0_0_20px_-5px_rgba(34,197,94,0.4)]';
    if (focusState === 'distracted') return 'border-distracted shadow-[0_0_20px_-5px_rgba(249,115,22,0.4)]';
    return 'border-white/10 shadow-none';
  };

  return (
    <div className="relative w-full max-w-md mx-auto aspect-[4/3] rounded-2xl overflow-hidden glass-panel border-2 transition-all duration-500 bg-black/40 group">
      <div className={`absolute inset-0 border-2 rounded-2xl z-20 pointer-events-none transition-colors duration-500 ${getBorderColor()}`} />
      
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover scale-x-[-1]"
      />
      
      <canvas
        ref={canvasRef}
        width={640}
        height={480}
        className="absolute inset-0 w-full h-full z-10 scale-x-[-1]"
      />

      <AnimatePresence>
        {!isModelLoaded && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-navy-950/90 backdrop-blur-sm"
          >
            <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
            <p className="syne-font text-sm font-medium">Powering up AI...</p>
          </motion.div>
        )}

        {!hasCameraAccess && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-navy-950/90 backdrop-blur-sm p-6 text-center"
          >
            <CameraOff className="w-12 h-12 text-destructive mb-4" />
            <h3 className="syne-font text-lg font-bold mb-2">Camera Access Denied</h3>
            <p className="text-sm text-muted-foreground">We need your camera to track focus. Please enable access in your browser settings.</p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="absolute bottom-4 right-4 z-20">
        <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 transition-opacity duration-300 ${sessionActive ? 'opacity-100' : 'opacity-0'}`}>
          <div className={`w-2 h-2 rounded-full ${focusState === 'focused' ? 'bg-focused animate-pulse' : 'bg-distracted'}`} />
          <span className="text-[10px] font-bold uppercase tracking-wider">Live AI</span>
        </div>
      </div>
    </div>
  );
};
