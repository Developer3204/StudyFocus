import React from 'react';
import { DistractionEvent } from '@/hooks/useFocusDetection';
import { Zap, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface DistractionLogProps {
  events: DistractionEvent[];
}

export const DistractionLog: React.FC<DistractionLogProps> = ({ events }) => {
  return (
    <div className="w-full rounded-2xl glass-panel border border-white/5 flex flex-col overflow-hidden max-h-[300px]">
      <div className="p-4 border-b border-white/5 flex items-center justify-between bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-distracted" />
          <h3 className="text-xs font-bold uppercase tracking-widest syne-font">Distraction Log</h3>
        </div>
        <span className="text-[10px] text-muted-foreground font-medium px-2 py-0.5 rounded-full bg-white/5">
          {events.length} Events
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        <AnimatePresence initial={false}>
          {events.length === 0 ? (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center py-8 text-center"
            >
              <div className="w-10 h-10 rounded-full bg-focused/10 flex items-center justify-center mb-3">
                <Info className="w-5 h-5 text-focused/60" />
              </div>
              <p className="text-sm text-muted-foreground font-medium">No distractions detected yet.</p>
              <p className="text-[10px] text-muted-foreground/60 uppercase tracking-tighter mt-1">Great concentration!</p>
            </motion.div>
          ) : (
            events.map((event, index) => (
              <motion.div
                key={`${event.timestamp}-${index}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center gap-4 p-3 rounded-xl bg-white/5 border border-white/5 group hover:bg-white/[0.08] transition-colors"
              >
                <div className="text-[10px] font-mono text-muted-foreground whitespace-nowrap bg-black/40 px-2 py-1 rounded">
                  {event.timestamp}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-white/90">{event.reason}</p>
                </div>
                <div className="w-1.5 h-1.5 rounded-full bg-distracted" />
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
