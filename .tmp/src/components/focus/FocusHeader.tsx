import React from 'react';
import { Brain, ShieldCheck } from 'lucide-react';

export const FocusHeader = () => {
  return (
    <header className="w-full py-6 px-8 flex items-center justify-between border-b border-white/5 sticky top-0 z-50 bg-background/80 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-primary/20 rounded-xl">
          <Brain className="w-6 h-6 text-primary animate-pulse" />
        </div>
        <div>
          <h1 className="text-2xl font-bold syne-font tracking-tight bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
            StudyFocus
          </h1>
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest">
            Stay in the zone
          </p>
        </div>
      </div>
      
      <div className="hidden md:flex items-center gap-2 px-4 py-2 bg-white/5 rounded-full border border-white/10">
        <ShieldCheck className="w-4 h-4 text-emerald-400" />
        <span className="text-xs font-medium text-muted-foreground">
          Privacy First: Camera data never leaves your device
        </span>
      </div>
    </header>
  );
};
