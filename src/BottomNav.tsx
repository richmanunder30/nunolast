import { LayoutDashboard, Wallet, ReceiptText, Bot, Landmark } from 'lucide-react';
import { useData } from './DataContext';

export type TabType = 'dashboard' | 'assets' | 'ledger' | 'advisor';

interface BottomNavProps {
  currentTab: TabType;
  onChangeTab: (tab: TabType) => void;
}

export default function BottomNav({ currentTab, onChangeTab }: BottomNavProps) {
  const { language } = useData();

  const tabs: { id: TabType; labelVi: string; labelEn: string; icon: any; widthClass?: string }[] = [
    { id: 'dashboard', labelVi: 'Tổng quan', labelEn: 'Dashboard', icon: LayoutDashboard },
    { id: 'assets', labelVi: 'Tài sản', labelEn: 'Assets', icon: Wallet },
    { id: 'ledger', labelVi: 'Sổ cái', labelEn: 'Ledger', icon: ReceiptText },
    { id: 'advisor', labelVi: 'Chuyên gia AI', labelEn: 'AI Advisor', icon: Bot },
  ];

  return (
    <nav className="fixed bottom-0 left-0 w-full flex justify-around items-center h-20 px-4 pb-safe bg-surface-container/80 backdrop-blur-xl border-t border-white/5 shadow-xl z-50 rounded-t-xl">
      {tabs.map((tab) => {
        const isActive = currentTab === tab.id;
        const Icon = tab.icon;
        
        return (
          <button
            key={tab.id}
            onClick={() => onChangeTab(tab.id)}
            className={`flex flex-col items-center justify-center transition-all duration-150 active:scale-90 ${tab.widthClass || 'w-16'} ${
              isActive 
                ? 'text-primary bg-primary/10 rounded-xl px-3 py-1' 
                : 'text-secondary hover:text-primary-fixed-dim'
            }`}
          >
            <Icon className={`w-6 h-6 mb-1 ${isActive ? 'fill-primary/20' : ''}`} strokeWidth={isActive ? 2.5 : 2} />
            <span className="font-sans text-[10px] font-bold tracking-widest uppercase truncate w-full text-center">
              {language === 'vi' ? tab.labelVi : tab.labelEn}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
