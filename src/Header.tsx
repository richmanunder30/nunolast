import { Bell, User } from 'lucide-react';

interface HeaderProps {
  onOpenAlerts: () => void;
  onOpenSettings: () => void;
}

export default function Header({ onOpenAlerts, onOpenSettings }: HeaderProps) {
  return (
    <header className="fixed top-0 w-full z-50 bg-black/60 backdrop-blur-xl border-b border-white/10 flex justify-between items-center px-4 h-16">
      <div className="flex items-center gap-3">
        <button onClick={onOpenSettings} className="w-8 h-8 rounded-full bg-surface-container overflow-hidden border border-white/10 flex items-center justify-center shrink-0 hover:border-white/30 transition-colors cursor-pointer">
          <User className="w-5 h-5 text-on-surface-variant" />
        </button>
        <div className="font-sans text-xl font-bold tracking-tighter text-primary uppercase">
          NUNO WEALTH
        </div>
      </div>
      <button 
        onClick={onOpenAlerts}
        className="w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer hover:opacity-80 active:scale-95 transition-all text-on-surface-variant"
      >
        <Bell className="w-5 h-5" />
      </button>
    </header>
  );
}
