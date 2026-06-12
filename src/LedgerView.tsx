import React, { useState, useMemo } from 'react';
import { PlusCircle, SlidersHorizontal, Utensils, ShoppingBag, Car, Banknote, X, Calendar as CalendarIcon, Filter } from 'lucide-react';
import { TRANSACTIONS_DATA } from './data';
import { Transaction } from './types';
import { useToast } from './ToastContext';
import { useData } from './DataContext';
import { saveTransaction, deleteTransaction } from './supabaseUtils';

export default function LedgerView() {
  const { showToast } = useToast();
  const { transactions, setTransactions, language } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const todayStr = new Date().toISOString().split('T')[0];
  const defaultExpenseCategories = language === 'vi' ? ["Nhà ở", "Ăn uống", "Mua sắm", "Đi lại", "Giải trí", "Khác"] : ["Housing", "Food", "Shopping", "Transport", "Entertainment", "Other"];
  const defaultIncomeCategories = language === 'vi' ? ["Lương", "Thưởng", "Đầu tư", "Kinh doanh", "Khác"] : ["Salary", "Bonus", "Investment", "Business", "Other"];
  const [expenseCategories, setExpenseCategories] = useState<string[]>(defaultExpenseCategories);
  const [incomeCategories, setIncomeCategories] = useState<string[]>(defaultIncomeCategories);
  const [isCategorySettingsOpen, setIsCategorySettingsOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categorySettingsType, setCategorySettingsType] = useState<'income' | 'expense'>('expense');

  const [newTx, setNewTx] = useState({ title: '', amount: '', isIncome: false, category: defaultExpenseCategories[0], date: todayStr });

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/[^\d]/g, '');
    if (!rawValue) {
      setNewTx({ ...newTx, amount: '' });
      return;
    }
    const formatted = parseInt(rawValue, 10).toLocaleString('en-US');
    setNewTx({ ...newTx, amount: formatted });
  };

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyFilterType, setHistoryFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [historyFilterDate, setHistoryFilterDate] = useState<string>(''); // YYYY-MM


  const getIcon = (iconName: Transaction['iconName']) => {
    switch (iconName) {
      case 'restaurant': return <Utensils className="w-5 h-5" />;
      case 'shopping_bag': return <ShoppingBag className="w-5 h-5" />;
      case 'directions_car': return <Car className="w-5 h-5" />;
      case 'payments': return <Banknote className="w-5 h-5" />;
      default: return <Banknote className="w-5 h-5" />;
    }
  };

  const handleAddTx = (e: React.FormEvent) => {
    e.preventDefault();
    
    let displayDate = language === 'vi' ? 'Hôm nay' : 'Today';
    if (newTx.date) {
      const selectedDate = new Date(newTx.date);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      
      if (selectedDate.toDateString() === today.toDateString()) {
        displayDate = language === 'vi' ? 'Hôm nay' : 'Today';
      } else if (selectedDate.toDateString() === yesterday.toDateString()) {
        displayDate = language === 'vi' ? 'Hôm qua' : 'Yesterday';
      } else {
        displayDate = language === 'vi' ? `${selectedDate.getDate().toString().padStart(2, '0')} Thg ${selectedDate.getMonth() + 1}` : `${selectedDate.getDate().toString().padStart(2, '0')} ${selectedDate.toLocaleString('en', { month: 'short' })}`;
      }
    }

    const tx: Transaction = {
      id: Date.now().toString(),
      title: newTx.title || (language === 'vi' ? 'Giao dịch không tên' : 'Unnamed Transaction'),
      amount: `${newTx.isIncome ? '+' : '-'}₫${newTx.amount}`,
      isIncome: newTx.isIncome,
      category: `${displayDate} • ${newTx.category}`,
      date: displayDate,
      iconName: newTx.isIncome ? 'payments' : 'shopping_bag',
    };
    saveTransaction(tx);
    setTransactions([tx, ...transactions]);
    setIsModalOpen(false);
    setNewTx({ title: '', amount: '', isIncome: false, category: expenseCategories[0] || (language === 'vi' ? 'Khác' : 'Other'), date: todayStr });
    showToast(language === 'vi' ? 'Đã ghi chép giao dịch lưu chuyển tiền tệ!' : 'Cash flow transaction recorded!', 'success');
  };

  const monthlyData = useMemo(() => {
    let income = 0;
    let expense = 0;
    
    // Default to considering everything in 'transactions' as current month for now,
    // or we can filter by current month.
    // For simplicity, let's sum all transactions since the user just requested "mục thu nhập và chi phí hàng tháng"
    // often this means the summarized data over the filtered transactions or all transactions.
    // Given the initial data, let's sum all of them.
    
    transactions.forEach(tx => {
       const amountValue = parseInt(tx.amount.replace(/[^\d]/g, ''), 10) || 0;
       if (tx.isIncome) {
           income += amountValue;
       } else {
           expense += amountValue;
       }
    });

    return {
      income,
      expense,
      balance: income - expense
    };
  }, [transactions]);

  const topExpenses = useMemo(() => {
    const expensesByCategory: Record<string, number> = {};
    let totalExpense = 0;

    transactions.forEach(tx => {
      if (!tx.isIncome) {
        const amountValue = parseInt(tx.amount.replace(/[^\d]/g, ''), 10) || 0;
        const parts = tx.category.split(' • ');
        const cat = parts.length > 1 ? parts[1] : tx.category;
        
        expensesByCategory[cat] = (expensesByCategory[cat] || 0) + amountValue;
        totalExpense += amountValue;
      }
    });

    if (totalExpense === 0) return [];

    return Object.entries(expensesByCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name, amount]) => ({
        name,
        amount,
        percentage: Math.round((amount / totalExpense) * 100)
      }));
  }, [transactions]);

  const filteredHistory = useMemo(() => {
    return transactions.filter(tx => {
      // Type filter
      if (historyFilterType === 'income' && !tx.isIncome) return false;
      if (historyFilterType === 'expense' && tx.isIncome) return false;
      
      // Date filter (mock date logic since our mock data dates are strings like "Hôm nay", "Hôm qua", "15 Thg 10")
      // If a specific month is selected, we perform basic string matching (In real app, parse Dates)
      if (historyFilterDate) {
        const [year, month] = historyFilterDate.split('-');
        // Just mock filtering: if user selects a date that isn't current month, maybe return empty unless we map it (we'll just do a very basic check)
        // For now, if there's a filter string, we'll try to find 'Thg X' in the date string or if it's 'Hôm nay'/'Hôm qua', we assume current month.
        const d = new Date();
        const cm = (d.getMonth() + 1).toString().padStart(2, '0');
        const cy = d.getFullYear().toString();
        
        if (year === cy && month === cm) {
           // Current month, include "Hôm nay", "Hôm qua", or "Thg {current_month}"
           if (!tx.date.includes('Hôm') && !tx.date.includes(`Thg ${parseInt(month)}`)) {
              return false;
           }
        } else {
           // Some other month
           if (!tx.date.includes(`Thg ${parseInt(month)}`)) return false;
        }
      }

      return true;
    });
  }, [transactions, historyFilterType, historyFilterDate]);

  return (
    <div className="flex-1 w-full max-w-md mx-auto pt-20 pb-28 px-4 flex flex-col gap-6">
      
      {/* Monthly Balance Section */}
      <section className="pt-2">
        <div className="flex flex-col gap-1">
          <span className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Số dư tháng này' : 'Balance this month'}</span>
          <h2 className="font-mono text-[40px] leading-none font-semibold text-primary tracking-tight text-data-tabular w-full break-all">
            {monthlyData.balance < 0 ? '-' : ''}<span className="underline decoration-primary decoration-4 underline-offset-4">đ</span>{Math.abs(monthlyData.balance).toLocaleString('en-US')}
          </h2>
        </div>
        
        <div className="flex gap-3 mt-8">
          {/* Income Summary */}
          <div className="flex-1 bg-surface-container-low p-4 rounded-lg border border-white/5 relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-50 group-hover:opacity-100 transition-opacity"></div>
            <span className="font-sans text-xs font-bold text-on-surface-variant block mb-1 uppercase tracking-widest relative z-10">{language === 'vi' ? 'Thu nhập' : 'Income'}</span>
            <span className="font-mono text-sm font-medium text-data-tabular text-on-surface relative z-10">₫{monthlyData.income.toLocaleString('en-US')}</span>
          </div>
          
          {/* Expense Summary */}
          <div className="flex-1 bg-surface-container-low p-4 rounded-lg border border-white/5 relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-br from-error/5 to-transparent opacity-50 group-hover:opacity-100 transition-opacity"></div>
            <span className="font-sans text-xs font-bold text-on-surface-variant block mb-1 uppercase tracking-widest relative z-10">{language === 'vi' ? 'Chi phí' : 'Expense'}</span>
            <span className="font-mono text-sm font-medium text-data-tabular text-error relative z-10">₫{monthlyData.expense.toLocaleString('en-US')}</span>
          </div>
        </div>
      </section>

      {/* Quick Action Bar */}
      <section>
        <button onClick={() => setIsModalOpen(true)} className="w-full bg-primary-container text-on-primary-container font-sans text-sm font-bold uppercase tracking-widest py-4 px-4 rounded-lg flex items-center justify-center gap-2 hover:opacity-80 active:scale-[0.98] transition-all shadow-[0_0_15px_rgba(212,175,55,0.15)] border border-primary-fixed-dim/30">
          <PlusCircle className="w-5 h-5 fill-on-primary-container text-primary-container" />
          Ghi chép giao dịch mới
        </button>
      </section>

      {/* Visual Chart: Expense Distribution */}
      <section>
        <div className="flex items-center justify-between mb-4 px-1">
          <h3 className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Phân bổ chi tiêu' : 'Expense Distribution'}</h3>
          <button onClick={() => setIsCategorySettingsOpen(true)} className="text-on-surface-variant hover:text-white transition-colors" title="Tuỳ chỉnh danh mục">
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
        
        <div className="bg-surface-container p-4 rounded-lg border border-white/5 flex flex-col gap-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl pointer-events-none"></div>
          
          {topExpenses.length > 0 ? topExpenses.map((expense, i) => (
            <div key={expense.name}>
              <div className="flex justify-between font-mono text-xs font-medium text-data-tabular mb-2">
                <span className="text-on-surface">{expense.name}</span>
                <span className="text-on-surface-variant">{expense.percentage}%</span>
              </div>
              <div className="h-1 w-full bg-surface-variant rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-1000 ${i === 0 ? 'bg-primary' : i === 1 ? 'bg-outline' : 'bg-surface-tint'}`} style={{ width: `${expense.percentage}%` }}></div>
              </div>
            </div>
          )) : (
            <div className="text-center text-sm font-sans text-on-surface-variant py-4 relative z-10">
              Chưa có dữ liệu chi tiêu
            </div>
          )}
        </div>
      </section>

      {/* Recent Transactions */}
      <section>
        <div className="flex items-center justify-between mb-4 px-1">
          <h3 className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Giao dịch gần đây' : 'Recent Transactions'}</h3>
          <button onClick={() => setIsHistoryOpen(true)} className="font-sans text-[10px] font-bold text-primary uppercase tracking-widest hover:opacity-80">{language === 'vi' ? 'Xem tất cả' : 'View all'}</button>
        </div>
        
        <div className="flex flex-col gap-2">
          {transactions.slice(0, 5).map((tx) => (
            <div key={tx.id} onClick={() => showToast(`Chi tiết: ${tx.title}`)} className="flex items-center justify-between bg-surface-container-low p-3 rounded-lg border border-white/5 hover:bg-surface-container transition-colors cursor-pointer group">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-surface-variant flex items-center justify-center text-primary border border-white/5 group-hover:bg-primary/10 transition-colors">
                  {getIcon(tx.iconName)}
                </div>
                <div>
                  <div className="font-sans text-sm text-on-surface font-medium leading-tight">{tx.title}</div>
                  <div className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mt-1.5">{tx.category}</div>
                </div>
              </div>
              <span className={`font-mono text-sm font-medium text-data-tabular ${tx.isIncome ? 'text-primary' : 'text-error'}`}>
                {tx.amount}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Add Transaction Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-sm rounded-xl p-5 flex flex-col gap-5 shadow-2xl border border-white/20 bg-surface-container-low/90">
            <div className="flex justify-between items-center">
              <h3 className="font-sans text-lg font-bold text-on-surface">{language === 'vi' ? 'Ghi chép giao dịch' : 'Record Transaction'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-on-surface-variant hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleAddTx} className="flex flex-col gap-4">
              <div className="flex rounded-lg overflow-hidden border border-white/10">
                <button 
                  type="button" 
                  onClick={() => setNewTx({...newTx, isIncome: false, category: expenseCategories[0]})}
                  className={`flex-1 py-2 text-xs font-bold font-sans uppercase tracking-widest ${!newTx.isIncome ? 'bg-error/20 text-error' : 'bg-surface-container text-on-surface-variant'}`}
                >
                  Khoản Chi
                </button>
                <button 
                  type="button" 
                  onClick={() => setNewTx({...newTx, isIncome: true, category: incomeCategories[0]})}
                  className={`flex-1 py-2 text-xs font-bold font-sans uppercase tracking-widest ${newTx.isIncome ? 'bg-primary/20 text-primary' : 'bg-surface-container text-on-surface-variant'}`}
                >
                  Khoản Thu
                </button>
              </div>

              <div className="flex gap-3">
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Tiêu đề (Lý do)</label>
                  <input 
                    required
                    placeholder="VD: Cà phê sáng"
                    value={newTx.title}
                    onChange={e => setNewTx({...newTx, title: e.target.value})}
                    className="w-full bg-surface-container text-on-surface font-sans text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
                  />
                </div>
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Phân bổ</label>
                  <div className="relative">
                    <select 
                      value={newTx.category}
                      onChange={e => setNewTx({...newTx, category: e.target.value})}
                      className="w-full bg-surface-container text-on-surface font-sans text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary appearance-none cursor-pointer"
                    >
                      {(newTx.isIncome ? incomeCategories : expenseCategories).map(cat => (
                         <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-on-surface-variant">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Số tiền</label>
                  <input 
                    required
                    placeholder="250,000"
                    value={newTx.amount}
                    onChange={handleAmountChange}
                    className="w-full bg-surface-container text-data-tabular font-mono text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
                  />
                </div>
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Ngày tháng</label>
                  <input 
                    type="date"
                    value={newTx.date}
                    onChange={e => setNewTx({...newTx, date: e.target.value})}
                    style={{ colorScheme: 'dark' }}
                    className="w-full bg-surface-container text-on-surface font-sans text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50 appearance-none"
                  />
                </div>
              </div>

              <button 
                type="submit"
                className="w-full mt-2 bg-primary-container text-on-primary-container font-sans text-sm font-bold uppercase tracking-widest py-3 rounded-lg hover:opacity-90 active:scale-[0.98] transition-all shadow-[0_0_15px_rgba(212,175,55,0.15)]"
              >
                Ghi sổ
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Category Settings Modal */}
      {isCategorySettingsOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-sm rounded-xl p-5 flex flex-col gap-5 shadow-2xl border border-white/20 bg-surface-container-low/90">
            <div className="flex justify-between items-center">
              <h3 className="font-sans text-lg font-bold text-on-surface">{language === 'vi' ? 'Tùy chỉnh danh mục' : 'Customize Categories'}</h3>
              <button type="button" onClick={() => setIsCategorySettingsOpen(false)} className="text-on-surface-variant hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="flex rounded-lg overflow-hidden border border-white/10">
              <button 
                type="button" 
                onClick={() => setCategorySettingsType('expense')}
                className={`flex-1 py-2 text-xs font-bold font-sans uppercase tracking-widest ${categorySettingsType === 'expense' ? 'bg-error/20 text-error' : 'bg-surface-container text-on-surface-variant'}`}
              >
                Khoản Chi
              </button>
              <button 
                type="button" 
                onClick={() => setCategorySettingsType('income')}
                className={`flex-1 py-2 text-xs font-bold font-sans uppercase tracking-widest ${categorySettingsType === 'income' ? 'bg-primary/20 text-primary' : 'bg-surface-container text-on-surface-variant'}`}
              >
                Khoản Thu
              </button>
            </div>

            <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
               {(categorySettingsType === 'income' ? incomeCategories : expenseCategories).map(cat => (
                  <div key={cat} className="flex justify-between items-center bg-surface-container px-3 py-2 rounded border border-white/5">
                     <span className="font-sans text-sm text-on-surface">{cat}</span>
                     <button 
                       onClick={() => {
                          if (categorySettingsType === 'income') {
                             setIncomeCategories(prev => prev.filter(c => c !== cat));
                          } else {
                             setExpenseCategories(prev => prev.filter(c => c !== cat));
                          }
                       }}
                       className="text-on-surface-variant hover:text-error transition-colors"
                     >
                       <X className="w-4 h-4" />
                     </button>
                  </div>
               ))}
            </div>

            <div className="flex gap-2">
               <input 
                  placeholder="Thêm mục mới..."
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  onKeyDown={e => {
                     if (e.key === 'Enter' && newCategoryName.trim()) {
                        e.preventDefault();
                        const newCat = newCategoryName.trim();
                        if (categorySettingsType === 'income') {
                           if (!incomeCategories.includes(newCat)) setIncomeCategories([...incomeCategories, newCat]);
                        } else {
                           if (!expenseCategories.includes(newCat)) setExpenseCategories([...expenseCategories, newCat]);
                        }
                        setNewCategoryName('');
                     }
                  }}
                  className="flex-1 bg-surface-container text-on-surface font-sans text-sm rounded-lg border border-white/10 px-3 py-2 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
               />
               <button 
                 onClick={(e) => {
                    e.preventDefault();
                    const newCat = newCategoryName.trim();
                    if (newCat) {
                       if (categorySettingsType === 'income') {
                          if (!incomeCategories.includes(newCat)) setIncomeCategories([...incomeCategories, newCat]);
                       } else {
                          if (!expenseCategories.includes(newCat)) setExpenseCategories([...expenseCategories, newCat]);
                       }
                       setNewCategoryName('');
                    }
                 }}
                 className="bg-primary/20 text-primary px-3 rounded-lg hover:bg-primary/30 transition-colors"
               >
                 <PlusCircle className="w-4 h-4" />
               </button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {isHistoryOpen && (
        <div className="fixed inset-0 z-[100] flex flex-col bg-surface overflow-hidden">
          <div className="flex-1 overflow-y-auto pt-safe pb-24">
            <div className="px-4 pt-6 pb-4 sticky top-0 bg-surface/90 backdrop-blur-md z-10 border-b border-white/5">
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-sans text-xl font-bold text-on-surface tracking-tight">{language === 'vi' ? 'Lịch sử giao dịch' : 'Transaction History'}</h3>
                <button type="button" onClick={() => setIsHistoryOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant hover:text-white transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-col gap-4">
                <div className="flex gap-2 bg-surface-container-low p-1.5 rounded-xl border border-white/5">
                  <button 
                    onClick={() => setHistoryFilterType('all')}
                    className={`flex-1 py-2 rounded-lg font-sans text-xs font-bold uppercase tracking-widest transition-all ${historyFilterType === 'all' ? 'bg-surface-variant text-on-surface shadow-sm' : 'text-on-surface-variant hover:text-on-surface'}`}
                  >
                    Tất cả
                  </button>
                  <button 
                    onClick={() => setHistoryFilterType('income')}
                    className={`flex-1 py-2 rounded-lg font-sans text-xs font-bold uppercase tracking-widest transition-all ${historyFilterType === 'income' ? 'bg-primary/20 text-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface'}`}
                  >
                    Khoản Thu
                  </button>
                  <button 
                    onClick={() => setHistoryFilterType('expense')}
                    className={`flex-1 py-2 rounded-lg font-sans text-xs font-bold uppercase tracking-widest transition-all ${historyFilterType === 'expense' ? 'bg-error/20 text-error shadow-sm' : 'text-on-surface-variant hover:text-on-surface'}`}
                  >
                    Khoản Chi
                  </button>
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                    <CalendarIcon className="w-4 h-4 text-on-surface-variant" />
                  </div>
                  <input
                    type="month"
                    value={historyFilterDate}
                    onChange={(e) => setHistoryFilterDate(e.target.value)}
                    className="w-full bg-surface-container-low text-on-surface text-sm font-sans pl-10 pr-4 py-3 rounded-xl border border-white/5 focus:border-primary focus:outline-none appearance-none"
                    placeholder="Chọn tháng"
                    style={{ colorScheme: 'dark' }}
                  />
                  {!historyFilterDate && (
                     <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                        <span className="text-xs text-on-surface-variant">Tháng này</span>
                     </div>
                  )}
                </div>
              </div>
            </div>

            <div className="px-4 flex flex-col gap-2 pb-8">
              {filteredHistory.length === 0 ? (
                <div className="py-12 text-center flex flex-col items-center justify-center text-on-surface-variant">
                  <Filter className="w-12 h-12 mb-4 opacity-20" />
                  <p className="font-sans text-sm">{language === 'vi' ? 'Không tìm thấy giao dịch nào' : 'No transactions found'}</p>
                </div>
              ) : (
                filteredHistory.map((tx) => (
                  <div key={tx.id} onClick={() => showToast(`Chi tiết: ${tx.title}`)} className="flex items-center justify-between bg-surface-container-low p-3 rounded-lg border border-white/5 hover:bg-surface-container transition-colors cursor-pointer group">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-lg bg-surface-variant flex items-center justify-center text-primary border border-white/5 group-hover:bg-primary/10 transition-colors">
                        {getIcon(tx.iconName)}
                      </div>
                      <div>
                        <div className="font-sans text-sm text-on-surface font-medium leading-tight">{tx.title}</div>
                        <div className="flex gap-2">
                           <div className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mt-1.5">{tx.date}</div>
                           <div className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mt-1.5">•</div>
                           <div className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mt-1.5">{tx.category.split(' • ')[1] || tx.category}</div>
                        </div>
                      </div>
                    </div>
                    <span className={`font-mono text-sm font-medium text-data-tabular ${tx.isIncome ? 'text-primary' : 'text-error'}`}>
                      {tx.amount}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
