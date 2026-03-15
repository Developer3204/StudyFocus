import React, { useState } from 'react';
import { Play, Pause, Square, RotateCcw, Award, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';

interface SessionControlsProps {
  sessionActive: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onEnd: () => void;
  isModelLoaded: boolean;
  totalSeconds: number;
  focusedSeconds: number;
  distractionCount: number;
}

export const SessionControls: React.FC<SessionControlsProps> = ({
  sessionActive,
  onStart,
  onPause,
  onResume,
  onEnd,
  isModelLoaded,
  totalSeconds,
  focusedSeconds,
  distractionCount
}) => {
  const [showSummary, setShowSummary] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);

  const focusScore = totalSeconds > 0 ? Math.round((focusedSeconds / totalSeconds) * 100) : 0;

  const handleEnd = () => {
    setShowSummary(true);
    onEnd();
    setHasStarted(false);
  };

  const getMotivationalMessage = () => {
    if (focusScore >= 80) return "Excellent session! You were fully immersed.";
    if (focusScore >= 60) return "Good focus! You stayed on task most of the time.";
    return "Keep practicing! Every minute counts towards your goals.";
  };

  return (
    <div className="w-full max-w-md mx-auto mt-8 relative">
      <div className="flex items-center justify-center gap-4">
        {!hasStarted ? (
          <Button
            size="lg"
            disabled={!isModelLoaded}
            onClick={() => { onStart(); setHasStarted(true); }}
            className="w-full max-w-[240px] h-14 rounded-2xl bg-primary hover:bg-primary/90 text-white font-bold syne-font text-lg shadow-[0_0_20px_-5px_rgba(59,130,246,0.5)] transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Play className="w-5 h-5 mr-2 fill-current" />
            START SESSION
          </Button>
        ) : (
          <>
            <Button
              size="lg"
              onClick={sessionActive ? onPause : onResume}
              className={`flex-1 h-14 rounded-2xl font-bold syne-font transition-all ${
                sessionActive 
                ? 'bg-white/10 hover:bg-white/20 text-white' 
                : 'bg-emerald-500 hover:bg-emerald-600 text-white'
              }`}
            >
              {sessionActive ? (
                <><Pause className="w-5 h-5 mr-2 fill-current" /> PAUSE</>
              ) : (
                <><Play className="w-5 h-5 mr-2 fill-current" /> RESUME</>
              )}
            </Button>
            
            <Button
              size="lg"
              variant="destructive"
              onClick={handleEnd}
              className="h-14 w-14 rounded-2xl p-0 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Square className="w-5 h-5 fill-current" />
            </Button>
          </>
        )}
      </div>

      <AnimatePresence>
        {showSummary && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-navy-950/80 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="w-full max-w-sm p-8 rounded-[32px] glass-panel border-2 border-primary/20 bg-navy-900 relative shadow-2xl"
            >
              <button 
                onClick={() => setShowSummary(false)}
                className="absolute top-4 right-4 p-2 rounded-full hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>

              <div className="flex flex-col items-center text-center">
                <div className="w-20 h-20 rounded-full bg-primary/20 flex items-center justify-center mb-6 border border-primary/30 shadow-[0_0_30px_-5px_rgba(59,130,246,0.3)]">
                  <Award className="w-10 h-10 text-primary" />
                </div>
                
                <h2 className="text-3xl font-bold syne-font mb-2 tracking-tight">Session Results</h2>
                <p className="text-muted-foreground text-sm font-medium mb-8 leading-relaxed">
                  {getMotivationalMessage()}
                </p>

                <div className="grid grid-cols-2 gap-4 w-full mb-8">
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Focus Score</p>
                    <p className="text-2xl font-bold syne-font text-focused">{focusScore}%</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mb-1">Time</p>
                    <p className="text-2xl font-bold syne-font">
                      {Math.floor(totalSeconds / 60)}:{totalSeconds % 60 < 10 ? `0${totalSeconds % 60}` : totalSeconds % 60}
                    </p>
                  </div>
                </div>

                <Button 
                  onClick={() => setShowSummary(false)}
                  className="w-full h-12 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold"
                >
                  GOT IT
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
