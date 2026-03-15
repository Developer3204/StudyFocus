import React from 'react';
import { Clock, BarChart3, AlertTriangle } from 'lucide-react';
import { motion } from 'framer-motion';

interface SessionStatsProps {
  focusedSeconds: number;
  totalSeconds: number;
  distractionCount: number;
}

export const SessionStats: React.FC<SessionStatsProps> = ({ 
  focusedSeconds, 
  totalSeconds, 
  distractionCount 
}) => {
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const focusScore = totalSeconds > 0 ? Math.round((focusedSeconds / totalSeconds) * 100) : 0;

  const StatCard = ({ icon: Icon, label, value, subValue, color }: any) => (
    <div className="flex-1 min-w-[140px] p-5 rounded-2xl glass-panel border border-white/5 relative overflow-hidden group">
      <div className={`absolute -bottom-4 -right-4 w-20 h-20 rounded-full blur-3xl opacity-10 group-hover:opacity-20 transition-opacity ${color}`} />
      
      <div className="flex items-center gap-2 mb-3 text-muted-foreground">
        <Icon className="w-4 h-4" />
        <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
      </div>
      
      <div className="flex flex-col">
        <span className="text-2xl font-bold syne-font tracking-tight mb-0.5">
          {value}
        </span>
        {subValue && (
          <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-tighter">
            {subValue}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-wrap gap-4 w-full mb-8">
      <StatCard 
        icon={Clock} 
        label="Session Time" 
        value={formatTime(totalSeconds)}
        subValue={totalSeconds > 0 ? "Active" : "Ready"}
        color="bg-primary"
      />
      
      <div className="flex-1 min-w-[140px] p-5 rounded-2xl glass-panel border border-white/5 relative overflow-hidden group">
        <div className="absolute -bottom-4 -right-4 w-20 h-20 rounded-full blur-3xl opacity-10 group-hover:opacity-20 transition-opacity bg-focused" />
        
        <div className="flex items-center gap-2 mb-3 text-muted-foreground">
          <BarChart3 className="w-4 h-4" />
          <span className="text-[10px] font-bold uppercase tracking-wider">Focus Score</span>
        </div>
        
        <div className="flex items-center gap-4">
          <span className="text-2xl font-bold syne-font tracking-tight">
            {focusScore}%
          </span>
          <div className="relative w-10 h-10">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="20"
                cy="20"
                r="16"
                stroke="currentColor"
                strokeWidth="4"
                fill="transparent"
                className="text-white/5"
              />
              <motion.circle
                cx="20"
                cy="20"
                r="16"
                stroke="currentColor"
                strokeWidth="4"
                fill="transparent"
                strokeDasharray={100}
                initial={{ strokeDashoffset: 100 }}
                animate={{ strokeDashoffset: 100 - focusScore }}
                className="text-focused"
              />
            </svg>
          </div>
        </div>
      </div>

      <StatCard 
        icon={AlertTriangle} 
        label="Distractions" 
        value={distractionCount}
        subValue="Interruptions"
        color="bg-distracted"
      />
    </div>
  );
};
