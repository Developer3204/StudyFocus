import React from 'react';
import { FocusHeader } from '@/components/focus/FocusHeader';
import { WebcamFeed } from '@/components/focus/WebcamFeed';
import { FocusStatus } from '@/components/focus/FocusStatus';
import { SessionStats } from '@/components/focus/SessionStats';
import { SessionControls } from '@/components/focus/SessionControls';
import { DistractionLog } from '@/components/focus/DistractionLog';
import { useFocusDetection } from '@/hooks/useFocusDetection';
import { motion } from 'framer-motion';

const Index = () => {
  const {
    isModelLoaded,
    focusState,
    distractionReason,
    sessionActive,
    focusedSeconds,
    totalSeconds,
    distractionEvents,
    startSession,
    pauseSession,
    resumeSession,
    endSession,
    processVideoFrame
  } = useFocusDetection();

  return (
    <div className="min-h-screen bg-navy-950 text-white flex flex-col selection:bg-primary/30">
      <FocusHeader />

      <main className="flex-1 container max-w-6xl mx-auto py-8 px-4 md:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Visual & Controls */}
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="lg:col-span-5 xl:col-span-5 space-y-8"
          >
            <div className="space-y-2 mb-6">
              <h3 className="syne-font text-lg font-bold tracking-tight text-white/90">Vision Tracker</h3>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">Live concentration monitoring</p>
            </div>
            
            <WebcamFeed 
              isModelLoaded={isModelLoaded}
              focusState={focusState}
              processVideoFrame={processVideoFrame}
              sessionActive={sessionActive}
            />
            
            <SessionControls 
              sessionActive={sessionActive}
              onStart={startSession}
              onPause={pauseSession}
              onResume={resumeSession}
              onEnd={endSession}
              isModelLoaded={isModelLoaded}
              totalSeconds={totalSeconds}
              focusedSeconds={focusedSeconds}
              distractionCount={distractionEvents.length}
            />

            <div className="p-6 rounded-2xl bg-primary/5 border border-primary/10 mt-8">
              <h4 className="syne-font text-xs font-bold text-primary uppercase tracking-widest mb-3">Pro Tip</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Position your camera directly in front of you and ensure your face is well-lit for the most accurate tracking.
              </p>
            </div>
          </motion.div>

          {/* Right Column: Status & Analytics */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="lg:col-span-7 xl:col-span-7 flex flex-col"
          >
            <div className="space-y-2 mb-6">
              <h3 className="syne-font text-lg font-bold tracking-tight text-white/90">Focus Intelligence</h3>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">Real-time session analytics</p>
            </div>

            <FocusStatus 
              focusState={focusState}
              reason={distractionReason}
            />

            <SessionStats 
              focusedSeconds={focusedSeconds}
              totalSeconds={totalSeconds}
              distractionCount={distractionEvents.length}
            />

            <DistractionLog 
              events={distractionEvents}
            />
          </motion.div>
        </div>
      </main>

      <footer className="py-8 px-8 border-t border-white/5 mt-12">
        <div className="container max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.2em]">
            &copy; {new Date().getFullYear()} StudyFocus • Stay Sharp
          </p>
          <div className="flex gap-6">
            <a href="#" className="text-[10px] text-muted-foreground hover:text-white font-bold uppercase tracking-widest transition-colors">Documentation</a>
            <a href="#" className="text-[10px] text-muted-foreground hover:text-white font-bold uppercase tracking-widest transition-colors">Privacy Policy</a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
