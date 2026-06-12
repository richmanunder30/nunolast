import { useMemo, useState } from 'react';
import { MoreHorizontal, Sparkles, Loader2 } from 'lucide-react';
import { useData } from './DataContext';
import { useToast } from './ToastContext';
import { parseNumber, calculateCurrentValueAndInterest } from './utils';
import { ComposedChart, Area, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import Markdown from 'react-markdown';

export default function DashboardView() {
  const { assets, currency, language } = useData();
  const { showToast } = useToast();

  const [categoryNames, setCategoryNames] = useState(() => {
    const stored = localStorage.getItem('categoryNames');
    return stored ? JSON.parse(stored) : {
      crypto: 'Crypto',
      stocks: 'Stocks',
      cash: 'Tiết kiệm',
      other: 'Other'
    };
  });

  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [tempCat, setTempCat] = useState({ name: '', color: '' });

  const handleNameChange = (key: string, name: string) => {
    const newNames = { ...categoryNames, [key]: name };
    setCategoryNames(newNames);
    localStorage.setItem('categoryNames', JSON.stringify(newNames));
  };

  const [categoryColors, setCategoryColors] = useState(() => {
    const stored = localStorage.getItem('categoryColors');
    return stored ? JSON.parse(stored) : {
      crypto: '#f59e0b',
      stocks: '#a1a1aa',
      cash: '#22c55e',
      other: '#3f3f46'
    };
  });

  const handleColorChange = (key: string, color: string) => {
    const newColors = { ...categoryColors, [key]: color };
    setCategoryColors(newColors);
    localStorage.setItem('categoryColors', JSON.stringify(newColors));
  };

  const { totalAssetsVND, totalProfitVND, profitPercentage, totalDebtVND, totalMonthlyProfitVND } = useMemo(() => {
    let totalValue = 0;
    let totalCost = 0;
    let totalDebt = 0;
    let totalMonthlyProfit = 0;
    const usdToVnd = 25400;
    
    assets.forEach(asset => {
       const currency = ['vn-stocks', 'bank', 'debt'].includes(asset.category) ? 'VND' : 'USD';
       const qty = parseNumber(asset.quantity, 'USD');
       const avgCost = parseNumber(asset.avgCost, currency);
       
       let value = calculateCurrentValueAndInterest(asset).total;
       let cost = qty * avgCost;

       if (asset.category === 'debt') {
          totalDebt += Math.abs(value); // or keeping it absolute as standard positive debt
       }

       let monthlyProfit = 0;
       
       if (asset.category === 'bank') {
          if (asset.interestRate) {
             // value for bank is base principal, interest is separated
             monthlyProfit = Math.abs(qty) * (asset.interestRate / 100) / 12;
          }
       } else if (asset.category !== 'debt') {
          if (asset.startDate) {
             const start = new Date(asset.startDate);
             const now = new Date();
             const diffMonths = Math.max(1, (now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24 * 30.44));
             monthlyProfit = (value - cost) / diffMonths;
          } else {
             monthlyProfit = (value - cost) / 12;
          }
       }

       if (currency === 'USD') {
          // Keep base operations simple since value is already computed
          if (asset.category !== 'debt') totalValue += value * usdToVnd;
          totalCost += cost * usdToVnd;
          totalMonthlyProfit += monthlyProfit * usdToVnd;
       } else {
          if (asset.category !== 'debt') totalValue += value;
          totalCost += cost;
          totalMonthlyProfit += monthlyProfit;
       }
    });

    const profit = totalValue - totalCost;
    const pct = totalCost > 0 ? (profit / totalCost) * 100 : 0;
    
    // Convert logic
    const conv = currency === 'USD' ? (1 / usdToVnd) : 1;

    return { 
      totalAssetsVND: totalValue * conv, 
      totalProfitVND: profit * conv, 
      profitPercentage: pct,
      totalDebtVND: totalDebt * conv,
      totalMonthlyProfitVND: totalMonthlyProfit * conv
    };
  }, [assets, currency]);

  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const analyzePortfolio = async () => {
    setIsAnalyzing(true);
    setAiAnalysis(null);
    try {
        const response = await fetch('/api/analyze-portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assets,
          totalValue: totalAssetsVND,
          monthlyProfit: totalMonthlyProfitVND
        })
      });
      const text = await response.text();
      let data;
      try { data = JSON.parse(text); } catch (e) {}
      if (!response.ok) throw new Error(data?.error || (response.status === 503 ? 'Hệ thống AI đang bị quá tải. Vui lòng thử lại sau.' : 'Lỗi kết nối máy chủ'));
      setAiAnalysis(data.analysis);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const allocation = useMemo(() => {
    let crypto = 0;
    let stocks = 0;
    let cash = 0;
    let other = 0;
    const usdToVnd = 25400;
    
    assets.forEach(asset => {
      if (asset.category === 'debt') return;

      const currency = ['vn-stocks', 'bank', 'debt'].includes(asset.category) ? 'VND' : 'USD';
      let val = Math.max(0, calculateCurrentValueAndInterest(asset).total);
      
      if (currency === 'USD') val *= usdToVnd;

      if (asset.category === 'crypto') crypto += val;
      else if (asset.category === 'vn-stocks' || asset.category === 'us-stocks') stocks += val;
      else if (asset.category === 'bank') cash += val;
      else other += val;
    });

    const total = crypto + stocks + cash + other || 1;
    return {
      crypto: crypto / total,
      stocks: stocks / total,
      cash: cash / total,
      other: other / total
    };
  }, [assets]);

  const chartData = useMemo(() => {
    const data = [];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentMonthIndex = new Date().getMonth();
    
    const usdToVnd = 25400;
    const isUSD = currency === 'USD';
    let currentAsset = isUSD ? totalAssetsVND / usdToVnd : totalAssetsVND;
    let currentProfit = isUSD ? totalMonthlyProfitVND / usdToVnd : totalMonthlyProfitVND;
    if (!currentProfit) currentProfit = currentAsset * 0.05;

    for (let i = 11; i >= 0; i--) {
       const mIndex = (currentMonthIndex - i + 12) % 12;
       
       data.unshift({
          name: months[mIndex],
          assets: currentAsset,
          profit: currentProfit
       });
       
       currentAsset = currentAsset - currentProfit;
       currentProfit = currentProfit * (1 - (Math.random() * 0.2 - 0.05));
    }
    
    return data;
  }, [totalAssetsVND, totalMonthlyProfitVND, currency]);

  const topPerformers = useMemo(() => {
    return [...assets]
      .filter(a => a.value && a.price && a.change)
      .sort((a, b) => {
        const parseChange = (ch: string) => parseFloat(ch.replace(/[^0-9.-]+/g, '')) || 0;
        return (parseChange(b.change) * (b.isPositive ? 1 : -1)) - (parseChange(a.change) * (a.isPositive ? 1 : -1));
      })
      .slice(0, 3);
  }, [assets]);

  return (
    <div className="flex-1 w-full max-w-md mx-auto pt-20 pb-28 px-4 flex flex-col gap-4 relative">
      {/* Overview Head */}
      <section className="flex flex-col gap-1 mt-2">
        <p className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest leading-none">
          {language === 'vi' ? 'Tổng Tài Sản' : 'Total Assets'}
        </p>
        <h1 className="font-sans text-[32px] font-bold text-primary tracking-tighter drop-shadow-md leading-none mt-1">
          {currency === 'USD' ? '$' : ''}{totalAssetsVND.toLocaleString('en-US', { minimumFractionDigits: currency === 'USD' ? 2 : 0, maximumFractionDigits: currency === 'USD' ? 2 : 0 })} {currency === 'VND' ? 'VNĐ' : ''}
        </h1>
        <div className="flex items-center gap-2 mt-2">
           <span className={`font-mono text-[11px] font-medium text-data-tabular px-3 py-1 rounded-full border ${totalProfitVND >= 0 ? 'bg-primary-container/20 text-primary border-primary/20' : 'bg-errorContainer/20 text-error border-error/20'}`}>
             {totalProfitVND > 0 ? '+' : ''}{currency === 'USD' ? '$' : ''}{totalProfitVND.toLocaleString('en-US', { minimumFractionDigits: currency === 'USD' ? 2 : 0, maximumFractionDigits: currency === 'USD' ? 2 : 0 })} {currency === 'VND' ? 'VNĐ' : ''} ({profitPercentage.toFixed(2)}%)
           </span>
           <span className="font-sans text-xs text-on-surface-variant">
             {language === 'vi' ? 'Lợi nhuận tổng' : 'Total Profit'}
           </span>
        </div>
      </section>

      {/* Metric Cards */}
      <section className="grid grid-cols-3 gap-3 mt-2">
        <div className="glass-panel p-3 rounded-xl flex flex-col gap-2">
          <span className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest leading-none">{language === 'vi' ? 'Giá trị ròng' : 'Net Worth'}</span>
          <span className="font-mono text-sm font-medium text-data-tabular text-on-surface">{currency === 'USD' ? '$' : ''}{(currency === 'USD' ? totalAssetsVND : totalAssetsVND / 1000000000).toLocaleString('en-US', { minimumFractionDigits: currency === 'USD' ? 0 : 2, maximumFractionDigits: currency === 'USD' ? 0 : 2 })}{currency === 'VND' ? 'B' : ''}</span>
        </div>
        <div className="glass-panel p-3 rounded-xl flex flex-col gap-2">
          <span className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest leading-none">{language === 'vi' ? 'Tổng nợ' : 'Total Debt'}</span>
          <span className="font-mono text-sm font-medium text-data-tabular text-error">{currency === 'USD' ? '$' : ''}{currency === 'USD' ? totalDebtVND.toLocaleString('en-US', {maximumFractionDigits: 0}) : (totalDebtVND >= 1000000000 ? (totalDebtVND / 1000000000).toFixed(2) + 'B' : (totalDebtVND / 1000000).toFixed(0) + 'M')}</span>
        </div>
        <div className="glass-panel p-3 rounded-xl flex flex-col gap-2">
          <span className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest leading-none">{language === 'vi' ? 'Lãi hàng tháng' : 'Monthly Profit'}</span>
          <span className={`font-mono text-sm font-medium text-data-tabular ${totalMonthlyProfitVND >= 0 ? 'text-primary' : 'text-error'}`}>
             {totalMonthlyProfitVND > 0 ? '+' : ''}{currency === 'USD' ? '$' : ''}{currency === 'USD' ? totalMonthlyProfitVND.toLocaleString('en-US', {maximumFractionDigits: 0}) : (totalMonthlyProfitVND > 1000000000 || totalMonthlyProfitVND < -1000000000 ? (totalMonthlyProfitVND / 1000000000).toFixed(2) + 'B' : (totalMonthlyProfitVND / 1000000).toFixed(1) + 'M')}
          </span>
        </div>
      </section>

      {/* AI Analysis Section */}
      <section className="mt-2">
        {!aiAnalysis && !isAnalyzing ? (
          <button 
            onClick={analyzePortfolio}
            className="w-full relative group overflow-hidden glass-panel p-4 rounded-xl flex items-center justify-center gap-2 border-primary/30 hover:border-primary/60 hover:bg-primary/5 transition-all text-primary font-medium text-sm"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-primary/10 to-transparent -translate-x-[100%] group-hover:translate-x-[100%] transition-transform duration-700"></div>
            <Sparkles className="w-4 h-4" />
            {language === 'vi' ? 'AI dự đoán tăng trưởng 5 năm' : 'AI 5-Year Growth Prediction'}
          </button>
        ) : (
          <div className="glass-panel p-4 rounded-xl flex flex-col gap-3 border-primary/20">
            <div className="flex items-center gap-2 text-primary">
              {isAnalyzing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
              <span className="font-sans font-bold text-sm tracking-wide">
                {isAnalyzing ? (language === 'vi' ? "AI đang phân tích danh mục..." : "AI is analyzing portfolio...") : (language === 'vi' ? "Phân tích từ AI" : "AI Analysis")}
              </span>
            </div>
            
            {aiAnalysis && (
              <div className="bg-black/20 rounded-lg p-4 font-sans text-sm text-on-surface-variant leading-relaxed overflow-y-auto max-h-[400px]">
                <div className="markdown-body">
                  <Markdown>{aiAnalysis}</Markdown>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Chart: Net Worth over 12 months */}
      <section className="glass-panel p-4 rounded-xl flex flex-col gap-4 border-white/5 relative overflow-hidden mt-2">
        <div className="flex justify-between items-center z-10">
          <h2 className="font-sans text-[11px] font-bold text-on-surface-variant uppercase tracking-widest leading-none">{language === 'vi' ? 'Biến động TS qua 12 tháng' : 'Net Worth over 12 months'}</h2>
          <MoreHorizontal className="w-4 h-4 text-on-surface-variant" />
        </div>
        
        {/* Chart area */}
        <div className="relative w-full h-48 mt-1 rounded-lg z-10 text-[10px] font-mono">
           <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                 <defs>
                   <linearGradient id="dashboardGradient" x1="0" y1="0" x2="0" y2="1">
                     <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.3" />
                     <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0" />
                   </linearGradient>
                 </defs>
                 <XAxis dataKey="name" stroke="var(--color-on-surface-variant)" opacity={0.5} tickMargin={5} axisLine={false} tickLine={false} />
                 <YAxis yAxisId="left" stroke="var(--color-on-surface-variant)" opacity={0.5} tickFormatter={(v) => currency === 'USD' ? '$' + Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short', maximumFractionDigits: 1 }).format(v) : (v >= 1000000000 ? (v / 1000000000).toFixed(1) + 'B' : (v / 1000000).toFixed(0) + 'M')} axisLine={false} tickLine={false} />
                 <YAxis yAxisId="right" orientation="right" stroke="var(--color-on-surface-variant)" opacity={0.5} tickFormatter={(v) => currency === 'USD' ? '$' + Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short', maximumFractionDigits: 1 }).format(v) : (v >= 1000000000 ? (v / 1000000000).toFixed(1) + 'B' : (v / 1000000).toFixed(0) + 'M')} axisLine={false} tickLine={false} />
                 <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--color-surface-container)', borderColor: 'var(--color-outline)', borderRadius: '8px', color: 'var(--color-on-surface)' }}
                    itemStyle={{ fontSize: '12px', fontFamily: 'var(--font-sans)' }}
                    labelStyle={{ color: 'var(--color-on-surface-variant)', fontFamily: 'var(--font-mono)' }}
                    formatter={(value: number, name: string) => [
                       currency === 'USD' ? '$' + value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : (value >= 1000000000 ? (value / 1000000000).toFixed(2) + 'B' : (value / 1000000).toFixed(1) + 'M'),
                       name === 'assets' ? (language === 'vi' ? 'Tài sản' : 'Assets') : (language === 'vi' ? 'Lợi nhuận/tháng' : 'Monthly Profit')
                    ]}
                 />
                 <Area yAxisId="left" type="monotone" dataKey="assets" stroke="var(--color-primary)" strokeWidth={2} fillOpacity={1} fill="url(#dashboardGradient)" />
                 <Line yAxisId="right" type="monotone" dataKey="profit" stroke="var(--color-green-500, #22c55e)" strokeWidth={2} dot={false} />
              </ComposedChart>
           </ResponsiveContainer>
        </div>
      </section>

      {/* Asset Allocation */}
      <section className="glass-panel p-5 rounded-xl flex flex-col gap-5 border-white/5 mt-1">
        <h2 className="font-sans text-[11px] font-bold text-on-surface-variant uppercase tracking-widest leading-none mb-1">{language === 'vi' ? 'Cơ cấu danh mục' : 'Asset Allocation'}</h2>
        <div className="flex items-center gap-8">
           
           <div className="relative w-24 h-24 flex items-center justify-center shrink-0 ml-2">
             <svg className="w-full h-full transform -rotate-90 absolute inset-0" viewBox="0 0 100 100">
               {/* Background ring */}
               <circle cx="50" cy="50" r="42" fill="none" stroke="var(--color-surface-variant)" strokeOpacity="0.3" strokeWidth="12" />
               {/* Other (grey) */}
               <circle cx="50" cy="50" r="42" fill="none" stroke={categoryColors.other} strokeWidth="12" strokeDasharray="263.89" strokeDashoffset={`${263.89 * (1 - allocation.other)}`} strokeLinecap="square" className="origin-center shadow-md transition-all duration-1000" style={{ transform: `rotate(${(allocation.crypto + allocation.stocks + allocation.cash) * 360}deg)` }} />
               {/* Cash (green) */}
               <circle cx="50" cy="50" r="42" fill="none" stroke={categoryColors.cash} strokeWidth="12" strokeDasharray="263.89" strokeDashoffset={`${263.89 * (1 - allocation.cash)}`} strokeLinecap="square" className="origin-center shadow-md transition-all duration-1000" style={{ transform: `rotate(${(allocation.crypto + allocation.stocks) * 360}deg)` }} />
               {/* Stocks (light grey) */}
               <circle cx="50" cy="50" r="42" fill="none" stroke={categoryColors.stocks} strokeWidth="12" strokeDasharray="263.89" strokeDashoffset={`${263.89 * (1 - allocation.stocks)}`} strokeLinecap="square" className="origin-center shadow-md transition-all duration-1000" style={{ transform: `rotate(${allocation.crypto * 360}deg)` }} />
               {/* Crypto (gold) */}
               <circle cx="50" cy="50" r="42" fill="none" stroke={categoryColors.crypto} strokeWidth="12" strokeDasharray="263.89" strokeDashoffset={`${263.89 * (1 - allocation.crypto)}`} strokeLinecap="square" className="origin-center shadow-md transition-all duration-1000" />
             </svg>
             <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="border border-outline bg-surface-container py-3 w-14 rounded-lg flex flex-col items-center shadow-lg shadow-black/50 z-10">
                   <span className="font-mono text-xs font-semibold text-data-tabular leading-none">100%</span>
                   <div className="w-[1px] h-6 bg-outline mt-1 absolute -bottom-6 -right-3 transform rotate-45"></div>
                </div>
             </div>
           </div>
           
           <div className="flex-1 flex flex-col gap-3 font-mono text-data-tabular">
             {(['crypto', 'stocks', 'cash', 'other'] as const).map(key => {
               const isEditing = editingCat === key;
               return (
                 <div key={key} className="flex justify-between items-center w-full">
                   <div className="flex items-center gap-2">
                     {!isEditing ? (
                       <>
                         <div className="w-3 h-3 rounded-full shadow-sm shadow-black/50" style={{ backgroundColor: categoryColors[key] }}></div>
                         <span className="font-sans text-sm text-on-surface font-medium">{categoryNames[key]}</span>
                       </>
                     ) : (
                       <>
                         <div className="relative w-4 h-4 rounded-full overflow-hidden shadow-sm shadow-black/50 shrink-0 border border-white/20" style={{ backgroundColor: tempCat.color }}>
                           <input type="color" className="absolute -inset-2 opacity-0 w-8 h-8 cursor-pointer" value={tempCat.color} onChange={(e) => setTempCat({...tempCat, color: e.target.value})} />
                         </div>
                         <input
                           autoFocus
                           type="text"
                           value={tempCat.name}
                           onChange={(e) => setTempCat({...tempCat, name: e.target.value})}
                           className="font-sans text-sm text-on-surface bg-black/20 border border-white/20 rounded px-2 py-0.5 w-24 focus:outline-none"
                           onKeyDown={(e) => {
                             if (e.key === 'Enter') {
                               handleNameChange(key, tempCat.name);
                               handleColorChange(key, tempCat.color);
                               setEditingCat(null);
                             }
                           }}
                         />
                       </>
                     )}
                   </div>
                   <div className="flex items-center gap-2">
                     {!isEditing && <span className="text-sm">{Math.round(allocation[key] * 100)}%</span>}
                     {isEditing ? (
                        <button className="text-[10px] text-primary uppercase font-bold tracking-widest px-3 py-1.5 bg-primary/10 rounded-md hover:bg-primary/20 transition-colors" onClick={() => {
                           handleNameChange(key, tempCat.name);
                           handleColorChange(key, tempCat.color);
                           setEditingCat(null);
                        }}>{language === 'vi' ? 'Lưu' : 'Save'}</button>
                     ) : (
                        <button className="p-1.5 hover:bg-white/10 rounded-full text-on-surface-variant hover:text-on-surface transition-colors" onClick={() => {
                          setEditingCat(key);
                          setTempCat({ name: categoryNames[key], color: categoryColors[key] });
                        }}>
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                     )}
                   </div>
                 </div>
               );
             })}
           </div>
        </div>
      </section>

      {/* Top Performers */}
      <section className="glass-panel p-4 rounded-xl flex flex-col gap-3 border-white/5 mt-1">
        <h2 className="font-sans text-[11px] font-bold text-on-surface-variant uppercase tracking-widest leading-none mb-1 px-1">{language === 'vi' ? 'Biến động mạnh nhất' : 'Top Performers'}</h2>
        <div className="w-full">
          {/* Table Header */}
          <div className="flex justify-between items-center border-b border-white/5 pb-2 px-1">
             <span className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest flex-1">{language === 'vi' ? 'Tài sản' : 'Asset'}</span>
             <span className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest flex-1 text-right">{language === 'vi' ? 'Giá' : 'Price'}</span>
             <span className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest w-16 text-right">ROI</span>
          </div>
          
          <div className="flex flex-col gap-0.5 pt-1">
            {topPerformers.map(item => (
               <div key={item.ticker} className="flex justify-between items-center py-2.5 hover:bg-white/5 rounded-lg px-1 transition-colors">
                 <span className="font-sans text-[17px] font-medium text-on-surface flex-1">{item.ticker}</span>
                 <span className="font-mono text-[13px] font-medium text-data-tabular text-on-surface-variant flex-1 text-right">{item.price}</span>
                 <span className={`font-mono text-[13px] font-medium text-data-tabular w-16 text-right ${item.isPositive ? 'text-primary' : 'text-error'}`}>{item.isPositive ? '+' : ''}{item.change}</span>
               </div>
            ))}
            {topPerformers.length === 0 && (
               <div className="text-center text-sm font-sans text-on-surface-variant py-4">{language === 'vi' ? 'Chưa có dữ liệu' : 'No data available'}</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
