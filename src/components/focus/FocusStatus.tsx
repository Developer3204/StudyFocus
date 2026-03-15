import React from 'react';
import { FocusState } from '@/hooks/useFocusDetection';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, ZapOff, UserX, MousePointer2 } from 'lucide-react';

interface FocusStatusProps {
  focusState: FocusState;
  reason: string | null;
}

export const FocusStatus: React.FC<FocusStatusProps> = ({ focusState, reason }) => {
  const getStatusConfig = () => {
    switch (focusState) {
      case 'focused':
        return {
          icon: <Target className="w-6 h-6 text-focused" />,
          title: "In the Zone",
          color: "text-focused",
          bg: "bg-focused/10",
          border: "border-focused/20",
          message: "Keep it up! You're making great progress. 🎯"
        };
      case 'distracted':
        return {
          icon: <ZapOff className="w-6 h-6 text-distracted" />,
          title: "Lost Focus",
          color: "text-distracted",
          bg: "bg-distracted/10",
          border: "border-distracted/20",
          message: reason || "You've drifted away. Come back to the task!"
        };
      case 'no-face':
        return {
          icon: <UserX className="w-6 h-6 text-slate-400" />,
          title: "Away",
          color: "text-slate-400",
          bg: "bg-slate-400/10",
          border: "border-slate-400/20",
          message: "No face detected. Ready when you are!"
        };
      default:
        return {
          icon: <MousePointer2 className="w-6 h-6 text-muted-foreground" />,
          title: "Waiting...",
          color: "text-muted-foreground",
          bg: "bg-white/5",
          border: "border-white/10",
          message: "Start a session to begin your focus journey."
        };
    }
  };

  const config = getStatusConfig();

  return (
    <div className="w-full mb-8">
      <AnimatePresence mode="wait">
        <motion.div
          key={focusState}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
          className={`relative p-6 rounded-3xl border ${config.border} ${config.bg} overflow-hidden`}
        >
          {/* Animated glow background */}
          <div className={`absolute -top-24 -right-24 w-48 h-48 rounded-full blur-[80px] opacity-20 ${focusState === 'focused' ? 'bg-focused' : (focusState === 'distracted' ? 'bg-distracted' : 'bg-primary')}`} />
          
          <div className="flex items-start gap-5 relative z-10">
            <div className={`p-4 rounded-2xl bg-black/20 border border-white/5 shadow-xl`}>
              {config.icon}
            </div>
            
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-1">
                <h2 className={`text-2xl font-bold syne-font tracking-tight ${config.color}`}>
                  {config.title.toUpperCase()}
                </h2>
                {focusState === 'focused' && (
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-focused opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-focused"></span>
                  </span>
                )}
              </div>
              <p className="text-muted-foreground text-sm font-medium leading-relaxed">
                {config.message}
              </p>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
