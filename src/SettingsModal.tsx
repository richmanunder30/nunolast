import { useEffect, useState } from 'react';
import { X, Languages, DollarSign, LogOut, ChevronRight } from 'lucide-react';
import { useData } from './DataContext';
import { useToast } from './ToastContext';
import { supabase } from './supabaseClient';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { currency, setCurrency, language, setLanguage } = useData();
  const { showToast } = useToast();
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
  }, []);

  if (!isOpen) return null;

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      showToast(language === 'vi' ? 'Đã đăng xuất' : 'Logged out', 'success');
      onClose();
    } catch (e) {
      showToast('Error logging out', 'error');
    }
  };

  const handleCurrencyChange = async (newCurrency: 'VND'|'USD') => {
    setCurrency(newCurrency);
    if (user) {
       await supabase.from('user_config').upsert({ user_id: user.id, currency: newCurrency, language });
    }
  };

  const handleLanguageChange = async (newLanguage: 'vi'|'en') => {
    setLanguage(newLanguage);
    if (user) {
       await supabase.from('user_config').upsert({ user_id: user.id, currency, language: newLanguage });
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose}></div>
      <div className="w-full max-w-md bg-surface-container-high rounded-t-3xl sm:rounded-3xl shadow-2xl relative flex flex-col max-h-[90vh] border border-white/10 animate-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0 sm:zoom-in-95">
        
        {/* Drag handle for mobile */}
        <div className="w-full flex justify-center pt-3 pb-1 sm:hidden">
           <div className="w-12 h-1.5 bg-white/20 rounded-full"></div>
        </div>

        <div className="flex justify-between items-center px-6 py-4 border-b border-white/5 shrink-0">
          <h2 className="font-sans text-xl font-bold tracking-tight">{language === 'vi' ? 'Cá nhân' : 'Profile & Settings'}</h2>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center text-on-surface-variant hover:text-white transition-colors bg-white/5 hover:bg-white/10 rounded-full">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-6 flex flex-col gap-8">
          
          {/* User Profile Summary */}
          <div className="flex items-center gap-4 bg-surface-container border border-white/5 rounded-2xl p-4">
             <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-primary to-primary-container flex items-center justify-center text-on-primary font-bold text-2xl shadow-lg ring-4 ring-primary/20">
               {user?.email?.charAt(0).toUpperCase() || 'U'}
             </div>
             <div className="flex flex-col">
                <span className="font-sans text-lg font-bold tracking-tight">{user?.email?.split('@')[0] || 'User'}</span>
                <span className="font-sans text-sm text-on-surface-variant">{user?.email || ''}</span>
             </div>
          </div>

          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest pl-2">{language === 'vi' ? 'Tùy chọn hiển thị' : 'Display Options'}</h3>
              <div className="bg-surface-container border border-white/5 rounded-2xl overflow-hidden flex flex-col">
                
                {/* Language Setting */}
                <div className="flex items-center justify-between p-4 border-b border-white/5">
                   <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
                        <Languages className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col">
                         <span className="font-sans text-sm font-bold">{language === 'vi' ? 'Ngôn ngữ' : 'Language'}</span>
                         <span className="font-sans text-xs text-on-surface-variant">{language === 'vi' ? 'Anh / Việt' : 'English / Vietnamese'}</span>
                      </div>
                   </div>
                   <div className="flex bg-surface-container-highest rounded-lg p-1">
                      <button 
                        onClick={() => handleLanguageChange('vi')}
                        className={`px-3 py-1.5 rounded-md font-sans text-xs font-bold transition-all ${language === 'vi' ? 'bg-primary text-on-primary shadow-md' : 'text-on-surface-variant hover:text-white'}`}
                      >
                        VIE
                      </button>
                      <button 
                        onClick={() => handleLanguageChange('en')}
                        className={`px-3 py-1.5 rounded-md font-sans text-xs font-bold transition-all ${language === 'en' ? 'bg-primary text-on-primary shadow-md' : 'text-on-surface-variant hover:text-white'}`}
                      >
                        ENG
                      </button>
                   </div>
                </div>

                {/* Currency Setting */}
                <div className="flex items-center justify-between p-4">
                   <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-green-500/10 text-green-500 flex items-center justify-center">
                        <DollarSign className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col">
                         <span className="font-sans text-sm font-bold">{language === 'vi' ? 'Tiền tệ chính' : 'Base Currency'}</span>
                         <span className="font-sans text-xs text-on-surface-variant">{language === 'vi' ? 'Quy đổi tổng tài sản' : 'Converted values'}</span>
                      </div>
                   </div>
                   <div className="flex bg-surface-container-highest rounded-lg p-1">
                      <button 
                        onClick={() => handleCurrencyChange('VND')}
                        className={`px-3 py-1.5 rounded-md font-sans text-xs font-bold transition-all ${currency === 'VND' ? 'bg-primary text-on-primary shadow-md' : 'text-on-surface-variant hover:text-white'}`}
                      >
                        VND
                      </button>
                      <button 
                        onClick={() => handleCurrencyChange('USD')}
                        className={`px-3 py-1.5 rounded-md font-sans text-xs font-bold transition-all ${currency === 'USD' ? 'bg-primary text-on-primary shadow-md' : 'text-on-surface-variant hover:text-white'}`}
                      >
                        USD
                      </button>
                   </div>
                </div>

              </div>
            </div>

            <div className="flex flex-col gap-2">
               <h3 className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest pl-2">{language === 'vi' ? 'Tài khoản' : 'Account'}</h3>
               <div className="bg-surface-container border border-white/5 rounded-2xl overflow-hidden flex flex-col">
                 <button onClick={() => showToast(language === 'vi' ? 'Tính năng đang phát triển' : 'Feature in development', 'info')} className="flex items-center justify-between p-4 border-b border-white/5 hover:bg-white/5 transition-colors">
                    <span className="font-sans text-sm font-bold">{language === 'vi' ? 'Xóa dữ liệu giao dịch' : 'Clear transaction data'}</span>
                    <ChevronRight className="w-4 h-4 text-on-surface-variant" />
                 </button>
                 <button onClick={handleLogout} className="flex items-center gap-3 p-4 hover:bg-error/10 transition-colors w-full text-left group">
                    <div className="w-8 h-8 rounded-lg bg-error/10 text-error flex items-center justify-center group-hover:bg-error group-hover:text-white transition-colors">
                      <LogOut className="w-4 h-4" />
                    </div>
                    <span className="font-sans text-sm font-bold text-error">{language === 'vi' ? 'Đăng xuất' : 'Logout'}</span>
                 </button>
               </div>
            </div>
            
          </div>
          
        </div>
      </div>
    </div>
  );
}
