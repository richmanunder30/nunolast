import React, { useState } from 'react';
import { X, BellPlus, TrendingUp, TrendingDown, CalendarClock, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useData } from './DataContext';
import { useToast } from './ToastContext';
import { Alert } from './types';
import { saveAlert, deleteAlert as delAlert } from './supabaseUtils';

export default function AlertsModal({ onClose }: { onClose: () => void }) {
  const { alerts, setAlerts, assets, language } = useData();
  const { showToast } = useToast();
  const [isAdding, setIsAdding] = useState(false);
  
  const [newAlertType, setNewAlertType] = useState<'price' | 'payment'>('price');
  const [newAlertTitle, setNewAlertTitle] = useState('');
  const [showAssetSuggestions, setShowAssetSuggestions] = useState(false);
  const [newAlertTarget, setNewAlertTarget] = useState('');

  const filteredAssets = assets.filter(a => 
    newAlertTitle ? 
      (a.ticker.toLowerCase().includes(newAlertTitle.toLowerCase()) || 
       a.name.toLowerCase().includes(newAlertTitle.toLowerCase())) : false
  ).slice(0, 5);
  const [newAlertCondition, setNewAlertCondition] = useState<'above' | 'below'>('above');
  const [newAlertDate, setNewAlertDate] = useState('');
  const [newAlertNote, setNewAlertNote] = useState('');

  const toggleAlert = (id: string) => {
    const updated = alerts.map(a => a.id === id ? { ...a, isActive: !a.isActive } : a);
    setAlerts(updated);
    const target = updated.find(a => a.id === id);
    if (target) saveAlert(target);
  };
  
  const handleAlertTargetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value === '') {
      setNewAlertTarget('');
      return;
    }
    let clean = value.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) {
      clean = parts[0] + '.' + parts.slice(1).join('');
    }
    const p = clean.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    setNewAlertTarget(p.join('.'));
  };

  const deleteAlert = (id: string) => {
    setAlerts(alerts.filter(a => a.id !== id));
    delAlert(id);
    showToast(language === 'vi' ? 'Đã xoá thông báo' : 'Alert deleted', 'success');
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlertTitle || (newAlertType === 'price' && !newAlertTarget) || (newAlertType === 'payment' && !newAlertDate)) {
      showToast(language === 'vi' ? 'Vui lòng điền đủ thông tin' : 'Please fill all fields', 'error');
      return;
    }
    
    const newAlert: Alert = {
      id: Date.now().toString(),
      type: newAlertType,
      title: newAlertTitle,
      note: newAlertNote,
      isActive: true,
      ...(newAlertType === 'price' 
          ? { target: newAlertTarget, condition: newAlertCondition } 
          : { date: newAlertDate })
    };
    
    setAlerts([...alerts, newAlert]);
    saveAlert(newAlert);
    setIsAdding(false);
    setNewAlertTitle('');
    setNewAlertTarget('');
    setNewAlertDate('');
    setNewAlertNote('');
    showToast(language === 'vi' ? 'Đã thêm thông báo mới' : 'Alert added', 'success');
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-background">
      {/* Header */}
      <div className="flex justify-between items-center p-4 border-b border-white/10 shrink-0 bg-background/50 backdrop-blur-md pt-safe">
        <h2 className="font-sans text-lg font-bold text-on-surface uppercase tracking-widest">{language === 'vi' ? 'Trung Tâm Thông Báo' : 'Alerts Center'}</h2>
        <button 
          onClick={onClose} 
          className="w-10 h-10 flex items-center justify-center rounded-full bg-surface-variant text-on-surface-variant hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-6">
        
        {/* Active Alerts List */}
        {!isAdding ? (
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-center">
               <h3 className="font-sans text-sm font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Cảnh báo đang hoạt động' : 'Active Alerts'}</h3>
               <button 
                  onClick={() => setIsAdding(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/20 text-primary font-sans text-xs font-bold uppercase tracking-widest hover:bg-primary/30 transition-colors"
                >
                 <Plus className="w-3.5 h-3.5" />
                 {language === 'vi' ? 'Thêm mới' : 'Add New'}
               </button>
            </div>
            
            {alerts.length === 0 ? (
               <div className="h-40 flex flex-col items-center justify-center text-on-surface-variant/50 gap-3 border border-dashed border-white/10 rounded-xl">
                 <BellPlus className="w-8 h-8 opacity-20" />
                 <p className="font-sans text-sm">{language === 'vi' ? 'Chưa có thông báo nào' : 'No active alerts'}</p>
               </div>
            ) : (
              <div className="flex flex-col gap-3">
                {alerts.map(alert => (
                  <div key={alert.id} className="glass-panel p-4 rounded-xl flex items-center justify-between border-white/5 relative overflow-hidden group">
                    <div className="flex items-center gap-4">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        alert.type === 'price' ? 'bg-primary/10 text-primary' : 'bg-error/10 text-error'
                      }`}>
                        {alert.type === 'price' ? (
                          alert.condition === 'above' ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />
                        ) : (
                           <CalendarClock className="w-5 h-5" />
                        )}
                      </div>
                      <div className="flex flex-col">
                         <div className="font-sans text-base font-semibold text-on-surface">
                           {alert.title}
                         </div>
                         <div className="font-mono text-sm text-on-surface-variant">
                           {alert.type === 'price' ? (
                             <>
                               {alert.condition === 'above' ? '≥' : '≤'} <span className="text-primary">{alert.target}</span>
                             </>
                           ) : (
                              <>{language === 'vi' ? 'Đến hạn:' : 'Due:'} <span className="text-error">{alert.date}</span></>
                           )}
                         </div>
                         {alert.note && (
                           <div className="font-sans text-xs text-on-surface-variant/70 mt-1 italic line-clamp-1">
                             {language === 'vi' ? 'Ghi chú:' : 'Note:'} {alert.note}
                           </div>
                         )}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-3">
                      {/* Toggle */}
                      <button 
                        onClick={() => toggleAlert(alert.id)}
                        className={`w-12 h-6 rounded-full relative transition-colors ${alert.isActive ? 'bg-primary' : 'bg-surface-variant'}`}
                      >
                        <div className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${alert.isActive ? 'translate-x-[26px]' : 'translate-x-1'}`}></div>
                      </button>
                      
                      <button onClick={() => deleteAlert(alert.id)} className="w-8 h-8 flex items-center justify-center text-on-surface-variant/50 hover:text-error transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* Add Alert Form */
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-2 mb-2">
              <button onClick={() => setIsAdding(false)} className="text-on-surface-variant hover:text-white transition-colors">
                 <X className="w-5 h-5" />
              </button>
              <h3 className="font-sans text-sm font-bold text-on-surface uppercase tracking-widest pl-2 border-l border-white/20">{language === 'vi' ? 'Tạo Cảnh Báo Mới' : 'Create New Alert'}</h3>
            </div>
            
            <form onSubmit={handleAdd} className="flex flex-col gap-5">
              {/* Type Selection */}
              <div className="flex bg-surface-container-highest p-1 rounded-lg">
                <button 
                  type="button"
                  onClick={() => setNewAlertType('price')}
                  className={`flex-1 py-2 font-sans text-sm font-semibold rounded-md transition-all ${newAlertType === 'price' ? 'bg-surface shadow text-primary' : 'text-on-surface-variant'}`}
                >
                  {language === 'vi' ? 'Giá Cả (Mua/Bán)' : 'Price (Buy/Sell)'}
                </button>
                <button 
                  type="button"
                  onClick={() => setNewAlertType('payment')}
                  className={`flex-1 py-2 font-sans text-sm font-semibold rounded-md transition-all ${newAlertType === 'payment' ? 'bg-surface shadow text-error' : 'text-on-surface-variant'}`}
                >
                  {language === 'vi' ? 'Lịch Trả Nợ' : 'Payment Schedule'}
                </button>
              </div>

              {/* Form Fields */}
              {newAlertType === 'price' ? (
                <>
                  <div className="flex flex-col gap-2 relative">
                    <label className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Mã Tài Sản / Tên' : 'Asset Symbol / Name'}</label>
                    <input 
                      type="text" 
                      value={newAlertTitle}
                      onChange={(e) => {
                        setNewAlertTitle(e.target.value);
                        setShowAssetSuggestions(true);
                      }}
                      onFocus={() => setShowAssetSuggestions(true)}
                      placeholder="VD: BTC, ACB, Vàng..." 
                      className="bg-surface-container border border-white/10 rounded-lg px-4 py-3 font-sans text-base text-on-surface focus:outline-none focus:border-primary/50"
                    />
                    
                    {/* Autocomplete Dropdown */}
                    {showAssetSuggestions && filteredAssets.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-surface-container-highest border border-white/10 rounded-lg overflow-hidden shadow-2xl z-50">
                        {filteredAssets.map(asset => (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() => {
                              setNewAlertTitle(asset.ticker);
                              setShowAssetSuggestions(false);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-white/5 flex justify-between items-center border-b border-white/5 last:border-0"
                          >
                            <span className="font-sans font-bold text-on-surface">{asset.ticker}</span>
                            <span className="font-sans text-xs text-on-surface-variant line-clamp-1 flex-1 text-right ml-4">{asset.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    <label className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Cảnh Báo Khi Giá' : 'Alert Condition'}</label>
                    <div className="flex gap-2">
                      <select 
                        value={newAlertCondition}
                        onChange={(e) => setNewAlertCondition(e.target.value as any)}
                        className="bg-surface-container border border-white/10 rounded-lg px-4 py-3 font-sans text-base text-on-surface focus:outline-none focus:border-primary/50"
                      >
                         <option value="above">{language === 'vi' ? 'Lớn hơn (≥)' : 'Above (≥)'}</option>
                         <option value="below">{language === 'vi' ? 'Nhỏ hơn (≤)' : 'Below (≤)'}</option>
                      </select>
                      <input 
                        type="text" 
                        value={newAlertTarget}
                        onChange={handleAlertTargetChange}
                        placeholder="VD: 50000, 25000..." 
                        className="flex-1 bg-surface-container border border-white/10 rounded-lg px-4 py-3 font-sans text-base text-on-surface focus:outline-none focus:border-primary/50"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-2">
                    <label className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Tên Khỏan Nợ' : 'Debt Name'}</label>
                    <input 
                      type="text" 
                      value={newAlertTitle}
                      onChange={(e) => setNewAlertTitle(e.target.value)}
                      placeholder="VD: Trả góp xe, Nợ thẻ tín dụng..." 
                      className="bg-surface-container border border-white/10 rounded-lg px-4 py-3 font-sans text-base text-on-surface focus:outline-none focus:border-error/50"
                    />
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    <label className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Ngày Đến Hạn' : 'Due Date'}</label>
                    <input 
                      type="date" 
                      value={newAlertDate}
                      onChange={(e) => setNewAlertDate(e.target.value)}
                      className="bg-surface-container border border-white/10 rounded-lg px-4 py-3 font-sans text-base text-on-surface focus:outline-none focus:border-error/50"
                    />
                  </div>
                </>
              )}

              <div className="flex flex-col gap-2">
                <label className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Ghi Chú Hành Động (Tuỳ Chọn)' : 'Action Note (Optional)'}</label>
                <input 
                  type="text" 
                  value={newAlertNote}
                  onChange={(e) => setNewAlertNote(e.target.value)}
                  placeholder="VD: Cắt lỗ nhanh, Mua thêm 100 cổ, Chốt lời..." 
                  className={`bg-surface-container border border-white/10 rounded-lg px-4 py-3 font-sans text-base text-on-surface focus:outline-none ${newAlertType === 'price' ? 'focus:border-primary/50' : 'focus:border-error/50'}`}
                />
              </div>

              <button 
                type="submit" 
                className={`mt-4 w-full py-4 rounded-lg font-sans text-xs font-bold uppercase tracking-widest text-on-primary-container active:scale-[0.98] transition-all ${
                  newAlertType === 'price' ? 'bg-primary-container hover:bg-primary-container/90' : 'bg-error/20 text-error hover:bg-error/30'
                }`}
              >
                {language === 'vi' ? 'Lưu Thông Báo' : 'Save Alert'}
              </button>
            </form>
          </div>
        )}

      </div>
    </div>
  );
}
