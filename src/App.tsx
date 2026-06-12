import { useState, useEffect } from 'react';
import Header from './Header';
import BottomNav, { TabType } from './BottomNav';
import DashboardView from './DashboardView';
import AssetsView from './AssetsView';
import LedgerView from './LedgerView';
import AdvisorView from './AdvisorView';
import AlertsModal from './AlertsModal';
import AlertsMonitor from './AlertsMonitor';
import SettingsModal from './SettingsModal';
import AuthView from './AuthView';
import { ToastProvider } from './ToastContext';
import { DataProvider } from './DataContext';
import { supabase } from './supabaseClient';
import { User } from '@supabase/supabase-js';

export default function App() {
  const [currentTab, setCurrentTab] = useState<TabType>('dashboard');
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return <div className="min-h-screen bg-black flex items-center justify-center text-on-surface">Loading apps...</div>;
  }

  if (!user) {
    return <AuthView />;
  }

  return (
    <DataProvider>
      <ToastProvider>
        <AlertsMonitor />
        <div className="min-h-screen bg-black text-on-surface font-sans selection:bg-primary-container selection:text-on-primary-container overflow-hidden flex flex-col">
          <Header onOpenAlerts={() => setIsAlertsOpen(true)} onOpenSettings={() => setIsSettingsOpen(true)} />
          
          <main className="flex-1 overflow-y-auto scrollbar-hide relative w-full">
            {currentTab === 'dashboard' && <DashboardView />}
            {currentTab === 'assets' && <AssetsView defaultCategory="vn-stocks" allowedCategories={['vn-stocks', 'us-stocks', 'crypto', 'bank', 'debt']} />}
            {currentTab === 'ledger' && <LedgerView />}
            {currentTab === 'advisor' && <AdvisorView />}
          </main>

          <BottomNav currentTab={currentTab} onChangeTab={setCurrentTab} />
          
          {isAlertsOpen && <AlertsModal onClose={() => setIsAlertsOpen(false)} />}
          <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
        </div>
      </ToastProvider>
    </DataProvider>
  );
}

