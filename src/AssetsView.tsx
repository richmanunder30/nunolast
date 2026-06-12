import React, { useState, useRef, useMemo, useEffect } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { TrendingUp, ArrowUpDown, Filter, Plus, X, Search, Loader2, RefreshCw, GripVertical } from 'lucide-react';
import { ASSETS_DATA } from './data';
import { AssetCategory, Asset } from './types';
import { useToast } from './ToastContext';
import { useData } from './DataContext';
import { parseNumber } from './utils';
import { saveAsset, deleteAsset } from './supabaseUtils';

interface AssetsViewProps {
  defaultCategory?: AssetCategory;
  allowedCategories?: AssetCategory[];
}

export default function AssetsView({ defaultCategory = 'vn-stocks', allowedCategories = ['vn-stocks', 'us-stocks', 'crypto', 'bank', 'debt'] }: AssetsViewProps) {
  const [activeCategory, setActiveCategory] = useState<AssetCategory>(defaultCategory);
  
  // ensure activeCategory is reset if defaultCategory changes
  useEffect(() => {
    setActiveCategory(defaultCategory);
  }, [defaultCategory]);

  const { assets, setAssets, language, currency } = useData();
  const [tradeMode, setTradeMode] = useState<'buy' | 'sell'>('buy');
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [sortParam, setSortParam] = useState<'none' | 'name' | 'value'>('none');
  const { showToast } = useToast();
  const [newAsset, setNewAsset] = useState<Partial<Asset>>({
    category: defaultCategory,
    ticker: '',
    name: '',
    quantity: '',
    price: ''
  });
  
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchTimeout = useRef<NodeJS.Timeout | null>(null);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [profitMode, setProfitMode] = useState<'total' | 'daily'>('total');

  const assetsRef = useRef(assets);
  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  const refreshPrices = async (silent = false) => {
    setIsRefreshing(true);
    // Capture the assets to fetch from current scope
    const assetsToFetch = [...assetsRef.current];
    
    // We will collect results and apply them to the LATEST state
    type PriceUpdate = { ticker: string; formattedPrice: string; change?: number; changePercent?: number };
    const fetchedResults: PriceUpdate[] = [];

    await Promise.all(assetsToFetch.filter(a => !['bank', 'debt'].includes(a.category)).map(async (asset) => {
       try {
         let query = asset.ticker;
         if (asset.category === 'crypto' && !query.includes('-USD') && !query.includes('-')) {
             query = `${query}-USD`;
         } else if (asset.category === 'vn-stocks' && !query.includes('.')) {
             query = `${query}.VN`;
         }
         const res = await fetch(`/api/quote?symbol=${query}`);
         if (res.ok) {
           const data = await res.json();
           if (data.price) {
             let fetchedPriceNum = data.price;
             // Yahoo Finance sometimes returns VN stocks in thousands
             if (query.endsWith('.VN') || data.currency === 'VND' || asset.category === 'vn-stocks') {
                 if (fetchedPriceNum < 1000) {
                    fetchedPriceNum = fetchedPriceNum * 1000;
                 }
             }

             let formattedPrice = fetchedPriceNum.toString();
             if (data.currency === 'VND') {
               formattedPrice = `${fetchedPriceNum.toLocaleString('en-US')} đ`;
             } else if (data.currency === 'USD') {
               formattedPrice = `$${fetchedPriceNum.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: asset.category === 'crypto' ? 4 : 2})}`;
             } else if (asset.category === 'vn-stocks' || asset.category === 'bank') {
               formattedPrice = `${fetchedPriceNum.toLocaleString('en-US')} đ`;
             }
             
             fetchedResults.push({
                 ticker: asset.ticker,
                 formattedPrice,
                 change: data.change,
                 changePercent: data.changePercent
             });
           }
         }
       } catch (err) {
         console.warn(`Failed to update price for ${asset.ticker}`, err);
       }
    }));
    
    if (fetchedResults.length > 0) {
       setAssets(prev => {
          let modified = false;
          const nextAssets = prev.map(a => {
             const update = fetchedResults.find(r => r.ticker === a.ticker);
             if (update) {
                 if (a.price !== update.formattedPrice || (update.change !== undefined && (a.dailyChangeAbs !== update.change))) {
                     modified = true;
                     
                     const newPriceNum = parseNumber(update.formattedPrice, ['vn-stocks', 'bank', 'debt'].includes(a.category) ? 'VND' : 'USD');
                     const qtyNum = parseNumber(a.quantity, 'USD');
                     const valNum = qtyNum * newPriceNum;
                     const valStr = ['vn-stocks', 'bank', 'debt'].includes(a.category)
                         ? `${valNum.toLocaleString('en-US')} đ`
                         : `$${valNum.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

                     return { 
                        ...a, 
                        price: update.formattedPrice, 
                        dailyChangeAbs: update.change, 
                        dailyChangePct: update.changePercent,
                        value: valStr
                     };
                 }
             }
             return a;
          });
          
          if (!modified) {
             // Let the outer code handle no-updates, though we can't trigger toast easily from inside here without a ref.
             // We'll just return prev to avoid re-renders.
             return prev;
          }
          nextAssets.forEach(a => {
             const oldA = prev.find(p => p.id === a.id);
             if (oldA && oldA.price !== a.price) {
                saveAsset(a);
             }
          });
          return nextAssets;
       });
       if (!silent) showToast("Đã cập nhật giá thị trường", "success");
    } else {
       if (!silent) showToast("Giá đang là mới nhất", "info");
    }
    setIsRefreshing(false);
  };

  useEffect(() => {
    refreshPrices(true);
    const interval = setInterval(() => {
      refreshPrices(true);
    }, 120000); // Auto-refresh every 2 minutes
    return () => clearInterval(interval);
  }, []);

  const calculateCurrentValueAndInterest = (item: Asset) => {
     let base = parseNumber(item.quantity, 'USD');
     let interestAmount = 0;
     let maturityInterest = 0;
     if (item.startDate && item.interestRate !== undefined && ['bank', 'debt'].includes(item.category)) {
        const start = new Date(item.startDate);
        const now = new Date();
        const diffTime = Math.max(0, now.getTime() - start.getTime());
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        const rateFactor = item.category === 'debt' ? -1 : 1; 
        interestAmount = (Math.abs(base) * (item.interestRate / 100) * diffDays) / 365;
        
        if (item.termMonths && item.termMonths > 0) {
           maturityInterest = (Math.abs(base) * (item.interestRate / 100) * (item.termMonths / 12)) * rateFactor;
        }

        return { total: base + (interestAmount * rateFactor), interest: interestAmount * rateFactor, maturityInterest };
     }
     return { total: base * parseNumber(item.price, ['vn-stocks', 'bank', 'debt'].includes(item.category) ? 'VND' : 'USD'), interest: 0, maturityInterest: 0 };
  };

  const filteredAssets = useMemo(() => {
    let filtered = assets.filter(asset => asset.category === activeCategory).map(asset => {
       const currency = ['vn-stocks', 'bank', 'debt'].includes(asset.category) ? 'VND' : 'USD';
       const qty = parseNumber(asset.quantity, 'USD');
       
       const price = parseNumber(asset.price, currency);
       const avgCostNum = parseNumber(asset.avgCost, currency);
       const isCrypto = asset.category === 'crypto';

       const { total: totalValue, interest: computedInterest, maturityInterest: computedMaturityInterest } = calculateCurrentValueAndInterest(asset);
       const basePrincipal = qty;

       
       // Calculate true absolute and percentage Profit/Loss
       const absolutePnL = (qty > 0 && avgCostNum > 0) ? (price - avgCostNum) * qty : 0;
       const pnlPercentage = avgCostNum > 0 ? ((price - avgCostNum) / avgCostNum) * 100 : 0;
       
       let pnlAbsStr = '';
       let finalIsPositive = true;
       let changeStr = '';

       if (profitMode === 'total') {
         finalIsPositive = absolutePnL >= 0;
         if (currency === 'VND') {
           pnlAbsStr = `${finalIsPositive ? '+' : ''}${absolutePnL.toLocaleString('en-US')} đ`;
         } else {
           pnlAbsStr = `${finalIsPositive ? '+$' : '-$'}${Math.abs(absolutePnL).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
         }
         changeStr = `${pnlAbsStr} (${pnlPercentage >= 0 ? '+' : ''}${pnlPercentage.toFixed(2)}%)`;
       } else {
         const dailyAbs = (asset.dailyChangeAbs || 0) * qty;
         const dailyPct = asset.dailyChangePct || 0;
         finalIsPositive = dailyAbs >= 0;
         if (currency === 'VND') {
           pnlAbsStr = `${finalIsPositive ? '+' : ''}${dailyAbs.toLocaleString('en-US')} đ`;
         } else {
           pnlAbsStr = `${finalIsPositive ? '+$' : '-$'}${Math.abs(dailyAbs).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
         }
         changeStr = `${pnlAbsStr} (${dailyPct >= 0 ? '+' : ''}${dailyPct.toFixed(2)}%)`;
       }

       let valStr = '';
       if (currency === 'VND') {
         valStr = `${totalValue.toLocaleString('en-US')} đ`;
       } else {
         valStr = `$${totalValue.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
       }
       
       let priceStr = asset.price;
       if (!priceStr.includes('đ') && !priceStr.includes('$')) {
         if (currency === 'VND') priceStr = `${price.toLocaleString('en-US')} đ`;
         else priceStr = `$${price.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: isCrypto ? 4 : 2})}`;
       }

       return { ...asset, value: valStr, change: changeStr, isPositive: finalIsPositive, price: priceStr, computedInterest, computedMaturityInterest, totalValue, basePrincipal };
    });

    if (sortParam === 'name') {
      filtered.sort((a, b) => a.ticker.localeCompare(b.ticker));
    } else if (sortParam === 'value') {
      filtered.sort((a, b) => {
        const valA = parseFloat(a.value.replace(/[^0-9.-]+/g, ''));
        const valB = parseFloat(b.value.replace(/[^0-9.-]+/g, ''));
        return valB - valA; // Descending
      });
    }
    return filtered;
  }, [assets, activeCategory, sortParam]);

  const { totalPortfolioValueVND, totalPortfolioProfitVND, totalPortfolioPercentage } = useMemo(() => {
    let totalValue = 0;
    let totalCost = 0;
    const usdToVnd = 25400; // Mockup exchange rate
    
    assets.forEach(asset => {
       const currency = ['vn-stocks', 'bank', 'debt'].includes(asset.category) ? 'VND' : 'USD';
       const qty = parseNumber(asset.quantity, 'USD');
       const avgCost = parseNumber(asset.avgCost, currency);
       
       let value = calculateCurrentValueAndInterest(asset).total;
       let cost = qty * avgCost;
       
       if (currency === 'USD') {
          totalValue += value * usdToVnd;
          totalCost += cost * usdToVnd;
       } else {
          totalValue += value;
          totalCost += cost;
       }
    });

    const profit = totalValue - totalCost;
    const pct = totalCost > 0 ? (profit / totalCost) * 100 : 0;

    return { 
      totalPortfolioValueVND: totalValue, 
      totalPortfolioProfitVND: profit,
      totalPortfolioPercentage: pct 
    };
  }, [assets]);

  const activeCategoryTotal = useMemo(() => {
    let total = 0;
    
    assets.filter(a => a.category === activeCategory).forEach(asset => {
       const currency = ['vn-stocks', 'bank', 'debt'].includes(activeCategory) ? 'VND' : 'USD';
       let value = calculateCurrentValueAndInterest(asset).total;
       total += value;
    });
    return total;
  }, [assets, activeCategory]);

  const toggleSort = () => {
    setSortParam(curr => curr === 'none' ? 'value' : curr === 'value' ? 'name' : 'none');
    showToast(`Đã sắp xếp danh mục (Chế độ: ${sortParam === 'none' ? 'Giá trị' : sortParam === 'value' ? 'Tên (A-Z)' : 'Mặc định'})`, 'info');
  };

  const handleTickerChange = (value: string) => {
    const currentCategory = newAsset.category || activeCategory;
    const isNonMarket = ['bank', 'debt'].includes(currentCategory);
    
    setNewAsset(prev => ({...prev, ticker: value, category: isNonMarket ? currentCategory : undefined}));
    
    if (!value || isNonMarket) {
      setSearchResults([]);
      return;
    }
    
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const query = value;
        const res = await fetch(`/api/search?q=${query}`);
        let data = await res.json();
        let finalData = data || [];
        
        if (value && !value.includes('.') && !value.includes('-')) {
            try {
              const vnRes = await fetch(`/api/search?q=${value}.VN`);
              const vnData = await vnRes.json();
              if (vnData && vnData.length > 0) finalData = [...vnData, ...finalData];
            } catch (e) {}
            try {
              const cryptoRes = await fetch(`/api/search?q=${value}-USD`);
              const cryptoData = await cryptoRes.json();
              if (cryptoData && cryptoData.length > 0) finalData = [...cryptoData, ...finalData];
            } catch (e) {}
        }

        const seen = new Set();
        const safeData = Array.isArray(finalData) ? finalData : [];
        finalData = safeData.filter((item: any) => {
           if (!item || !item.symbol) return false;
           if (seen.has(item.symbol)) return false;
           seen.add(item.symbol);
           return true;
        });

        setSearchResults(finalData.slice(0, 10));
      } catch (err) {
        console.error(err);
      }
      setIsSearching(false);
    }, 500);
  };

  const selectSuggestion = async (sym: any) => {
    let detectedCategory: AssetCategory = 'us-stocks';
    if (sym.quoteType === 'CRYPTOCURRENCY' || sym.symbol.includes('-USD')) {
        detectedCategory = 'crypto';
    } else if (sym.symbol.endsWith('.VN') || sym.exchange === 'VN' || sym.exchange === 'VNM' || sym.exchange === 'HOSE' || sym.exchange === 'HNX') {
        detectedCategory = 'vn-stocks';
    }

    setNewAsset(prev => ({...prev, ticker: sym.symbol, name: sym.shortname, category: detectedCategory}));
    setSearchResults([]);
    setIsSearching(true);
    try {
      const res = await fetch(`/api/quote?symbol=${sym.symbol}`);
      if (res.ok) {
        const data = await res.json();
        // Format price properly
        let fetchedPriceNum = data.price;
        if (sym.symbol.endsWith('.VN') || data.currency === 'VND' || detectedCategory === 'vn-stocks') {
            if (fetchedPriceNum < 1000) fetchedPriceNum = fetchedPriceNum * 1000;
        }

        let formattedPrice = fetchedPriceNum.toString();
        if (data.currency === 'VND' || detectedCategory === 'vn-stocks') {
           formattedPrice = `${fetchedPriceNum.toLocaleString('en-US')} đ`;
        } else if (data.currency === 'USD') {
           formattedPrice = `$${fetchedPriceNum.toLocaleString('en-US')}`;
        }
        
        setNewAsset(prev => ({
          ...prev, 
          ticker: data.symbol, 
          name: data.name || sym.shortname, 
          price: formattedPrice
        }));
      }
    } catch(err) {
       console.error(err);
       showToast("Không thể tải chi tiết giá.", "error");
    }
    setIsSearching(false);
  };

  const openTradeModal = (mode: 'buy' | 'sell') => {
    setTradeMode(mode);
    setIsTradeModalOpen(true);
    setNewAsset({ category: activeCategory, ticker: '', name: '', quantity: '', price: '', startDate: new Date().toISOString().split('T')[0] });
  };

  const handleNumberInput = (field: 'quantity' | 'price', value: string) => {
    if (value === '') {
      setNewAsset({ ...newAsset, [field]: '' });
      return;
    }
    let clean = value.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) {
      clean = parts[0] + '.' + parts.slice(1).join('');
    }
    const p = clean.split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    setNewAsset({ ...newAsset, [field]: p.join('.') });
  };

  const handleTrade = (e: React.FormEvent) => {
    e.preventDefault();
    
    const ticker = newAsset.ticker?.toUpperCase() || '';
    let category = newAsset.category as AssetCategory || activeCategory;

    if (tradeMode === 'sell') {
       const existingAsset = assets.find(a => a.ticker === ticker);
       if (existingAsset) category = existingAsset.category;
    }
    
    const currency = ['vn-stocks', 'bank', 'debt'].includes(category) ? 'VND' : 'USD';
    
    const isCashLikeCategory = ['bank', 'debt'].includes(category);
    
    // Thường quantity dùng dạng dấu phẩy (, cho phần nghìn), ta parse như chuẩn USD
    const tradeQty = parseNumber(newAsset.quantity || '0', isCashLikeCategory ? 'VND' : 'USD');
    
    // Handle custom input parsing to prevent low value VND calculation
    let parsedPrice = 0;
    if (isCashLikeCategory) {
        parsedPrice = 1;
    } else {
        const rawPrice = newAsset.price || '0';
        if (category === 'vn-stocks') {
            const rawFloat = parseFloat(rawPrice.toString().replace(/,/g, '.'));
            if (!isNaN(rawFloat) && rawFloat > 0 && rawFloat < 1000) {
               // they input values like 28.1, 28.100, 28,100
               parsedPrice = rawFloat * 1000;
            } else {
               parsedPrice = parseNumber(rawPrice, currency);
            }
        } else {
            parsedPrice = parseNumber(rawPrice, currency);
        }
    }
    
    const tradePrice = parsedPrice;

    if (tradeQty <= 0 || tradePrice <= 0) {
       showToast("Số lượng và giá phải lớn hơn 0", "error");
       return;
    }
    
    const existingAssetIndex = assets.findIndex(a => a.ticker === ticker && a.category === category);
    
    if (tradeMode === 'sell') {
       if (existingAssetIndex < 0) {
           showToast(`Không tìm thấy tài sản ${ticker} trong danh mục`, "error");
           return;
       }
       const newAssets = [...assets];
       const existing = {...newAssets[existingAssetIndex]};
       const existingQtyNum = parseNumber(existing.quantity, 'USD');
       
       if (tradeQty > existingQtyNum) {
           showToast(`Số lượng bán vượt quá số lượng hiện có (${existingQtyNum})`, "error");
           return;
       }
       
       const totalQty = existingQtyNum - tradeQty;
       
       if (totalQty === 0) {
          deleteAsset(existing.id);
          newAssets.splice(existingAssetIndex, 1);
          setAssets(newAssets);
          showToast(`Đã bán toàn bộ ${ticker}`, 'success');
       } else {
          existing.quantity = totalQty.toLocaleString('en-US');
          saveAsset(existing);
          newAssets[existingAssetIndex] = existing;
          setAssets(newAssets);
          showToast(`Đã bán ${tradeQty.toLocaleString('en-US')} ${ticker}`, 'success');
       }
       
       setIsTradeModalOpen(false);
       setNewAsset({ category: undefined, ticker: '', name: '', quantity: '', price: '' });
       return;
    }

    if (existingAssetIndex >= 0) {
      const newAssets = [...assets];
      const existing = {...newAssets[existingAssetIndex]};
      
      const existingQtyNum = parseNumber(existing.quantity, 'USD');
      let existingAvgCostNum = existing.avgCost === 'Chưa cập nhật' || !existing.avgCost ? parseNumber(existing.price, currency) : parseNumber(existing.avgCost, currency);
      if (existingAvgCostNum === 0) existingAvgCostNum = parseNumber(existing.price, currency);
      
      const totalQty = existingQtyNum + tradeQty;
      const totalCost = (existingQtyNum * existingAvgCostNum) + (tradeQty * tradePrice);
      const newAvgCost = totalQty > 0 ? totalCost / totalQty : 0;

      existing.quantity = totalQty.toLocaleString('en-US');
      
      if (currency === 'VND') {
        existing.avgCost = `${newAvgCost.toLocaleString('en-US')} đ`;
      } else {
        existing.avgCost = `$${newAvgCost.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 4})}`;
      }
      
      // Update term and interest if provided
      if (newAsset.startDate) existing.startDate = newAsset.startDate;
      if (newAsset.termMonths !== undefined) existing.termMonths = newAsset.termMonths;
      if (newAsset.interestRate !== undefined) existing.interestRate = newAsset.interestRate;

      saveAsset(existing);
      newAssets[existingAssetIndex] = existing;
      setAssets(newAssets);
      showToast(`Đã cập nhật ${tradeMode === 'buy' ? 'thêm' : 'rút'} cho ${ticker}`, 'success');
    } else {
      let avgCostStr = '';
      let priceStr = '';

      if (currency === 'VND') {
         avgCostStr = `${tradePrice.toLocaleString('en-US')} đ`;
         priceStr = `${tradePrice.toLocaleString('en-US')} đ`;
      } else {
         avgCostStr = `$${tradePrice.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 4})}`;
         priceStr = `$${tradePrice.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 4})}`;
      }

      const isCashLike = ['bank', 'debt'].includes(category);
      const isBankOrDebt = category === 'bank' || category === 'debt';

      const asset: Asset = {
        id: Date.now().toString(),
        ticker: ticker,
        name: newAsset.name || '',
        quantity: tradeQty.toLocaleString('en-US'),
        quantitySuffix: category === 'crypto' ? ticker : (category === 'vn-stocks' ? 'CP' : isCashLike ? '' : 'Shares'),
        price: priceStr || (newAsset.price || '$0.00'),
        change: '+0.00%',
        isPositive: true,
        value: '0',
        avgCost: avgCostStr || '0',
        category: category,
        bgColor: 'bg-surface-variant',
        textColor: 'text-on-surface',
        logo: ticker.charAt(0).toUpperCase() || '?',
        startDate: isBankOrDebt ? newAsset.startDate : undefined,
        termMonths: isBankOrDebt ? newAsset.termMonths : undefined,
        interestRate: isBankOrDebt ? newAsset.interestRate : undefined,
      };
      saveAsset(asset);
      setAssets([asset, ...assets]);
      showToast(`Đã thêm tài sản ${ticker} vào danh mục`, 'success');
      
      // Fetch latest market price for newly added asset
      setTimeout(() => refreshPrices(true), 500);
    }

    setIsTradeModalOpen(false);
    setNewAsset({ category: undefined, ticker: '', name: '', quantity: '', price: '' });
  };

  const onDragEnd = (result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index) return;
    if (sortParam !== 'none') return; // Only allow drag-and-drop in manual sort mode

    const activeAssets = assets.filter(a => a.category === activeCategory);
    
    const sourceIdx = result.source.index;
    const destIdx = result.destination.index;
    
    // Create new array to reorder
    const reorderedActiveAssets = Array.from(activeAssets);
    const [movedAsset] = reorderedActiveAssets.splice(sourceIdx, 1);
    reorderedActiveAssets.splice(destIdx, 0, movedAsset);

    // Re-insert back into the global assets array exactly where activeCategory items were
    const categoryIndices: number[] = [];
    assets.forEach((a, i) => {
      if (a.category === activeCategory) categoryIndices.push(i);
    });

    const newAssets = [...assets];
    categoryIndices.forEach((idx, i) => {
      newAssets[idx] = reorderedActiveAssets[i];
    });

    setAssets(newAssets);
  };

  return (
    <div className="flex-1 w-full max-w-md mx-auto pt-20 pb-28 px-4 flex flex-col gap-6 relative">
      {/* Ambient Glow */}
      <div className="absolute top-0 left-0 w-full h-96 gold-glow -z-10 pointer-events-none opacity-50"></div>

      {/* Portfolio Overview Header */}
      <section className="flex flex-col items-center justify-center py-6 text-center">
        <p className="font-sans text-xs font-bold text-on-surface-variant uppercase mb-2 tracking-widest">{language === 'vi' ? `Tổng Tài Sản (${currency})` : `Total Assets (${currency})`}</p>
        <h1 className="font-sans text-4xl font-bold text-primary mb-1 text-data-tabular tracking-tighter">
          {currency === 'USD' ? '$' : ''}{currency === 'USD' ? (totalPortfolioValueVND / 25400).toLocaleString('en-US', {maximumFractionDigits: 0}) : totalPortfolioValueVND.toLocaleString('en-US')} {currency === 'VND' ? 'đ' : ''}
        </h1>
        <p className="font-mono text-sm text-secondary-fixed-dim tracking-tight">{language === 'vi' ? 'Tổng Tài Sản' : 'Total Portfolio'}</p>
        <div className={`mt-4 flex items-center gap-2 px-3 py-1 rounded-full text-data-tabular text-sm font-medium border ${totalPortfolioProfitVND >= 0 ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-red-500/10 text-red-500 border-red-500/20'}`}>
          <TrendingUp className={`w-4 h-4 ${totalPortfolioProfitVND >= 0 ? '' : 'rotate-180 transform'}`} />
          {totalPortfolioProfitVND > 0 ? '+' : ''}{totalPortfolioPercentage.toFixed(2)}% ({language === 'vi' ? 'Mọi lúc' : 'All time'})
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 w-full touch-pan-x snap-x">
        {allowedCategories.map((cat) => {
          const isActive = activeCategory === cat;
          return (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`shrink-0 px-4 py-2 rounded-full font-sans text-xs font-bold uppercase whitespace-nowrap transition-colors snap-start ${
                isActive 
                  ? 'bg-primary text-black shadow-lg shadow-primary/20' 
                  : 'bg-surface-container-high text-on-surface-variant border border-white/10 hover:bg-surface-bright'
              }`}
            >
              {
                {
                  'vn-stocks': language === 'vi' ? 'Chứng khoán VN' : 'VN Stocks',
                  'us-stocks': language === 'vi' ? 'Chứng khoán Mỹ' : 'US Stocks',
                  'crypto': 'Crypto',
                  'bank': language === 'vi' ? 'Ngân hàng / Tiết kiệm' : 'Bank / Savings',
                  'debt': language === 'vi' ? 'Nợ' : 'Debt',
                  
                }[cat]
              }
            </button>
          );
        })}
      </div>

      {/* Category Specific Total */}
      <div className="bg-surface-container-low rounded-xl p-4 border border-white/5 shadow-sm relative overflow-hidden flex items-center justify-between">
         <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl pointer-events-none"></div>
         <div className="flex flex-col gap-1 relative z-10">
           <p className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
              {(language === 'vi' ? 'Tổng ' : 'Total ') + ({
                  'vn-stocks': language === 'vi' ? 'Chứng khoán VN' : 'VN Stocks',
                  'us-stocks': language === 'vi' ? 'Chứng khoán Mỹ' : 'US Stocks',
                  'crypto': 'Crypto',
                  'bank': language === 'vi' ? 'Ngân hàng / Tiết kiệm' : 'Bank / Savings',
                  'debt': language === 'vi' ? 'Nợ' : 'Debt',
                  
              }[activeCategory] || activeCategory)}
           </p>
           <h2 className="font-mono text-xl font-bold text-primary text-data-tabular">
              {['vn-stocks', 'bank', 'debt'].includes(activeCategory)
                 ? activeCategoryTotal.toLocaleString('en-US') + ' đ' 
                 : '$' + activeCategoryTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
           </h2>
         </div>
      </div>

      {/* Market Status / Quick Actions */}
      <div className="flex gap-4 justify-between items-center bg-surface-container-low rounded-xl p-2 border border-white/5">
        <div 
           onClick={() => !isRefreshing && refreshPrices(false)}
           className={`flex items-center gap-2 px-2 cursor-pointer transition-opacity select-none ${isRefreshing ? 'opacity-50' : 'hover:opacity-80'}`}
        >
          <div className="w-2 h-2 rounded-full bg-green-500 animate-[pulse_2s_ease-in-out_infinite]"></div>
          <span className="font-sans text-xs font-bold text-green-500 tracking-widest uppercase">{language === 'vi' ? 'Giá Trực Tiếp' : 'Live Market'}</span>
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-primary' : 'text-on-surface-variant'}`} />
        </div>
        <div className="flex gap-2">
          <button 
            onClick={() => openTradeModal('sell')} 
            className="bg-error/10 text-error border border-error/30 rounded-lg px-3 py-1.5 font-sans text-xs font-bold uppercase tracking-widest hover:bg-error/20 transition-colors"
          >
            {['bank', 'debt'].includes(activeCategory) ? (language === 'vi' ? 'RÚT BỚT' : 'WITHDRAW') : (language === 'vi' ? 'BÁN' : 'SELL')}
          </button>
          <button 
            onClick={() => openTradeModal('buy')}
            className="bg-primary/10 text-primary border border-primary/30 rounded-lg px-3 py-1.5 font-sans text-xs font-bold uppercase tracking-widest hover:bg-primary/20 transition-colors"
          >
            {['bank', 'debt'].includes(activeCategory) ? (language === 'vi' ? 'THÊM MỚI' : 'DEPOSIT') : (language === 'vi' ? 'MUA' : 'BUY')}
          </button>
        </div>
      </div>

      {/* Holdings List */}
      <section className="flex flex-col gap-2 mt-4">
        <div className="flex justify-between items-center mb-2 px-2">
          <h2 className="font-sans text-xs font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Danh mục' : 'Holdings'} {sortParam !== 'none' && `(${sortParam})`}</h2>
          <div className="flex gap-3">
            <button onClick={toggleSort} className={`${sortParam !== 'none' ? 'text-primary' : 'text-on-surface-variant'} hover:text-white transition-colors`}>
              <ArrowUpDown className="w-4 h-4" />
            </button>
            <button onClick={() => showToast('Bộ lọc mở rộng đang được phát triển')} className="text-on-surface-variant hover:text-white transition-colors">
              <Filter className="w-4 h-4" />
            </button>
          </div>
        </div>

        <DragDropContext onDragEnd={onDragEnd}>
          <Droppable droppableId="holdings-list">
            {(provided) => (
              <div 
                {...provided.droppableProps} 
                ref={provided.innerRef}
                className="flex flex-col gap-2"
              >
                {filteredAssets.map((asset: any, index: number) => {
                  let interestBlock = null;
                  let isBankOrDebt = asset.category === 'bank' || asset.category === 'debt';

                  if (isBankOrDebt) {
                     return (
                        <Draggable key={asset.id} draggableId={asset.id} index={index} isDragDisabled={sortParam !== 'none'}>
                          {(provided, snapshot) => (
                             <div 
                               ref={provided.innerRef}
                               {...provided.draggableProps}
                               className={`rounded-2xl p-5 flex flex-col gap-4 transition-all relative overflow-hidden group ${snapshot.isDragging ? 'opacity-90 scale-105 z-50 shadow-2xl ring-2 ring-primary/50' : 'hover:border-white/20'}`}
                               style={{
                                 background: 'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.01) 100%)',
                                 border: '1px solid rgba(255,255,255,0.08)'
                               }}
                             >
                                {/* Card visual elements */}
                                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-3xl -z-10 -mr-10 -mt-10"></div>
                                
                                <div className="flex justify-between items-start relative">
                                  <div className="flex items-center gap-3">
                                     <div 
                                       {...provided.dragHandleProps} 
                                       className={`w-6 h-10 flex items-center justify-center shrink-0 opacity-30 hover:opacity-100 cursor-grab active:cursor-grabbing ${sortParam !== 'none' ? 'invisible' : ''}`}
                                     >
                                       <GripVertical className="w-5 h-5 text-on-surface-variant" />
                                     </div>
                                     <div className={`w-12 h-12 rounded-xl ${asset.bgColor || 'bg-blue-500/20'} flex items-center justify-center shrink-0 border border-white/10 shadow-inner`}>
                                       <span className={`font-sans text-2xl font-black ${asset.textColor || 'text-blue-500'}`}>{asset.ticker.charAt(0).toUpperCase()}</span>
                                     </div>
                                     <div>
                                       <p className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{asset.ticker}</p>
                                       <h3 className="font-sans text-lg font-bold text-white tracking-tight">{asset.name || (language === 'vi' ? 'Tài khoản' : 'Account')}</h3>
                                     </div>
                                  </div>
                                </div>

                                <div>
                                  <p className="font-sans text-[10px] font-medium text-on-surface-variant uppercase tracking-widest mb-1">
                                    {asset.category === 'debt' ? (language === 'vi' ? 'Tổng dư nợ' : 'Total Debt') : (language === 'vi' ? 'Số dư hiện tại' : 'Current Balance')}
                                  </p>
                                  <div className="flex items-baseline gap-2">
                                    <p className="font-mono text-2xl font-bold text-primary tracking-tight">{asset.value}</p>
                                  </div>
                                </div>

                                {asset.startDate && asset.interestRate !== undefined && (() => {
                                   let maturityRow = null;
                                   if (asset.termMonths) {
                                      try {
                                        const start = new Date(asset.startDate);
                                        const maturity = new Date(start);
                                        maturity.setMonth(maturity.getMonth() + asset.termMonths);
                                        maturityRow = (
                                          <div>
                                            <p className="text-[10px] text-on-surface-variant">{language === 'vi' ? 'Ngày đáo hạn' : 'Maturity Date'}</p>
                                            <p className="font-mono text-xs font-bold text-white">{maturity.toISOString().split('T')[0]}</p>
                                          </div>
                                        );
                                      } catch (e) {}
                                   }

                                   return (
                                     <div className="flex justify-between items-end bg-black/20 rounded-lg p-3 border border-white/5 font-sans mt-1">
                                       <div className="space-y-2">
                                         <div>
                                           <p className="text-[10px] text-on-surface-variant">{language === 'vi' ? 'Lãi suất' : 'Interest Rate'}</p>
                                           <p className="font-mono text-xs font-bold text-white">{asset.interestRate}% / {language === 'vi' ? 'năm' : 'year'}</p>
                                         </div>
                                         <div>
                                           <p className="text-[10px] text-on-surface-variant">{language === 'vi' ? 'Kỳ hạn' : 'Term'}</p>
                                           <p className="font-mono text-xs font-bold text-white">{asset.termMonths ? `${asset.termMonths} ${language === 'vi' ? 'tháng' : 'months'}` : (language === 'vi' ? 'Không kỳ hạn' : 'No term')}</p>
                                         </div>
                                       </div>
                                       <div className="text-right space-y-2">
                                         <div className="flex justify-end gap-4">
                                           <div>
                                             <p className="text-[10px] text-on-surface-variant">{language === 'vi' ? 'Ngày ghi nhận' : 'Start Date'}</p>
                                             <p className="font-mono text-xs font-bold text-white">{asset.startDate}</p>
                                           </div>
                                           {maturityRow}
                                         </div>
                                         <div>
                                           <p className="text-[10px] text-on-surface-variant">{language === 'vi' ? 'Lãi tạm tính hiện tại' : 'Current Interest'}</p>
                                           <p className={`font-mono text-sm font-bold ${asset.category === 'debt' ? 'text-error' : 'text-green-500'}`}>
                                              {asset.category === 'debt' ? '' : '+'}{Math.round(asset.computedInterest).toLocaleString('en-US')} đ
                                           </p>
                                         </div>
                                         {asset.termMonths ? (
                                           <div>
                                             <p className="text-[10px] text-on-surface-variant">{language === 'vi' ? 'Lãi nhận khi đáo hạn' : 'Interest at Maturity'}</p>
                                             <p className={`font-mono text-sm font-bold ${asset.category === 'debt' ? 'text-error' : 'text-green-500'}`}>
                                                {asset.category === 'debt' ? '' : '+'}{Math.round(asset.computedMaturityInterest).toLocaleString('en-US')} đ
                                             </p>
                                           </div>
                                         ) : null}
                                       </div>
                                     </div>
                                   );
                                })()}

                                <div className="flex gap-2 mt-2 w-full justify-end">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTradeMode('buy');
                                      setIsTradeModalOpen(true);
                                      setNewAsset({ category: asset.category, ticker: asset.ticker, name: asset.name, quantity: '', price: '1', startDate: new Date().toISOString().split('T')[0] });
                                    }}
                                    className="px-4 py-2 bg-primary/10 hover:bg-primary/20 rounded-lg font-sans text-xs font-bold text-primary uppercase tracking-widest transition-colors flex-1 text-center"
                                  >
                                    {language === 'vi' ? 'Nạp / Gửi' : 'Deposit'}
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setTradeMode('sell');
                                      setIsTradeModalOpen(true);
                                      setNewAsset({ category: asset.category, ticker: asset.ticker, name: asset.name, quantity: '', price: '1', startDate: new Date().toISOString().split('T')[0] });
                                    }}
                                    className="px-4 py-2 bg-error/10 hover:bg-error/20 rounded-lg font-sans text-xs font-bold text-error uppercase tracking-widest transition-colors flex-1 text-center"
                                  >
                                    {language === 'vi' ? 'Rút / Thanh toán' : 'Withdraw / Pay'}
                                  </button>
                                </div>

                             </div>
                          )}
                        </Draggable>
                     );
                  }

                  return (
                    <Draggable key={asset.id} draggableId={asset.id} index={index} isDragDisabled={sortParam !== 'none'}>
                      {(provided, snapshot) => (
                        <div 
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          className={`glass-panel rounded-xl p-4 flex flex-col gap-4 transition-all relative overflow-hidden group hover:border-white/20 ${snapshot.isDragging ? 'opacity-80 scale-105 z-50 shadow-2xl border-primary/50' : ''}`}
                        >
                          {/* Subtle background glow based on asset type if needed */}
                          {asset.category === 'us-stocks' && <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -z-10 -mr-10 -mt-10"></div>}
                          {asset.category === 'crypto' && <div className="absolute bottom-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-2xl -z-10 -mr-5 -mb-5"></div>}
                        
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-3">
                            <div 
                               {...provided.dragHandleProps} 
                               className={`w-6 h-10 flex items-center justify-center shrink-0 opacity-50 hover:opacity-100 cursor-grab active:cursor-grabbing ${sortParam !== 'none' ? 'invisible' : ''}`}
                            >
                               <GripVertical className="w-4 h-4 text-on-surface-variant" />
                            </div>
                            <div className={`w-10 h-10 rounded-lg ${asset.bgColor} flex items-center justify-center shrink-0 shadow-inner`}>
                              <span className={`font-sans text-xl font-bold ${asset.textColor}`}>{asset.logo}</span>
                            </div>
                            <div>
                              <h3 className="font-sans text-lg font-medium text-on-surface tracking-tight leading-tight">{asset.ticker}</h3>
                              <p className="font-sans text-sm text-on-surface-variant leading-tight mt-0.5">{asset.name}</p>
                            </div>
                          </div>
                          
                            <div className="text-right cursor-pointer" onClick={(e) => { e.stopPropagation(); setProfitMode(m => m === 'total' ? 'daily' : 'total'); }}>
                              <p className="font-mono text-lg font-medium text-on-surface text-data-tabular">{asset.price}</p>
                              <div className="flex flex-col items-end gap-1">
                                 <p className={`font-mono text-[10px] font-medium text-data-tabular rounded px-1.5 py-0.5 inline-block ${
                                   asset.isPositive ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                                 }`}>
                                   {profitMode === 'total' ? (language === 'vi' ? 'TỔNG: ' : 'TOTAL: ') : (language === 'vi' ? 'H.NAY: ' : 'TODAY: ')} {asset.change}
                                 </p>
                              </div>
                            </div>
                          
                        </div>
                        
                        <div className="flex justify-between items-end border-t border-white/5 pt-3 mt-1">
                          <div>
                            <p className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mb-1">{language === 'vi' ? 'Số lượng / Vị thế' : 'Quantity / Position'}</p>
                            <p className="font-mono text-sm font-medium text-on-surface text-data-tabular">
                               {`${asset.quantity} ${asset.quantitySuffix}`}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest mb-1">
                              {language === 'vi' ? 'Giá trị' : 'Value'}
                            </p>
                            <p className="font-mono text-sm font-medium text-primary text-data-tabular">{asset.value}</p>
                            <p className="font-mono text-[10px] font-medium text-secondary-fixed-dim text-data-tabular mt-0.5">{asset.avgCost} Avg</p>
                          </div>
                        </div>

                        </div>
                      )}
                    </Draggable>
                  );
                })}
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        </DragDropContext>
        {filteredAssets.length === 0 && (
          <div className="text-center py-8 text-on-surface-variant font-sans text-sm">
            No assets found in this category.
          </div>
        )}
      </section>

      {/* Trade Modal */}
      {isTradeModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-sm rounded-xl p-5 flex flex-col gap-5 shadow-2xl border border-white/20 bg-surface-container-low/90">
            <div className="flex justify-between items-center">
              <h3 className="font-sans text-lg font-bold text-on-surface">
                {['bank', 'debt'].includes(activeCategory) ? (tradeMode === 'buy' ? (language === 'vi' ? 'Thêm giao dịch' : 'Add Transaction') : (language === 'vi' ? 'Rút tiền' : 'Withdraw')) : (tradeMode === 'buy' ? (language === 'vi' ? 'Mua / Thêm Tài Sản' : 'Buy / Add Asset') : (language === 'vi' ? 'Bán Tài Sản' : 'Sell Asset'))}
              </h3>
              <button type="button" onClick={() => setIsTradeModalOpen(false)} className="text-on-surface-variant hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleTrade} className="flex flex-col gap-4">
              {/* Phân loại được xác định tự động thông qua selectSuggestion hoặc existing assets */}
              {newAsset.category && !['bank', 'debt'].includes(newAsset.category) && (
                 <div className="flex items-center gap-2 mb-[-10px]">
                    <span className="inline-block px-2 py-1 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest rounded">
                      {newAsset.category === 'vn-stocks' ? (language === 'vi' ? 'Chứng khoán VN' : 'VN Stocks') : (newAsset.category === 'us-stocks' ? (language === 'vi' ? 'Chứng khoán Mỹ' : 'US Stocks') : newAsset.category === 'crypto' ? 'Crypto' : (language === 'vi' ? 'Tiền mặt' : 'Cash'))}
                    </span>
                    <span className="text-[10px] text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Phân loại tự động' : 'Auto categorized'}</span>
                 </div>
              )}

              <div className="flex flex-col md:flex-row gap-3">
                <div className="flex flex-col gap-1.5 flex-1 relative">
                  <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                    {['bank', 'debt'].includes(newAsset.category || activeCategory) ? (language === 'vi' ? 'Tên Ngân Hàng / Tổ Chức' : 'Bank / Institution Name') : (language === 'vi' ? 'Mã (Ticker)' : 'Ticker')}
                  </label>
                  <div className="relative">
                    <input 
                      required
                      placeholder={['bank', 'debt'].includes(newAsset.category || activeCategory) ? "VD: VCB, TpBank..." : "VD: FPT"}
                      value={newAsset.ticker}
                      onChange={e => handleTickerChange(e.target.value)}
                      className={`w-full bg-surface-container text-on-surface font-sans text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary uppercase ${!['bank', 'debt'].includes(newAsset.category || activeCategory) ? 'pr-8' : ''}`}
                    />
                    {!['bank', 'debt'].includes(newAsset.category || activeCategory) && (
                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                        {isSearching ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Search className="w-4 h-4 text-on-surface-variant" />}
                      </div>
                    )}
                  </div>
                  
                  {/* Autocomplete Dropdown */}
                  {searchResults.length > 0 && (
                    <div className="absolute top-full left-0 right-0 bg-surface-container-high border border-white/10 rounded-lg shadow-xl overflow-hidden z-50">
                      {searchResults.map((sym, idx) => (
                        <div 
                          key={idx} 
                          onClick={() => selectSuggestion(sym)}
                          className="px-3 py-2 border-b border-light/5 hover:bg-white/5 cursor-pointer flex flex-col"
                        >
                          <div className="flex justify-between items-center">
                            <span className="font-sans text-sm font-bold text-primary">{sym.symbol}</span>
                            <span className="font-sans text-[10px] text-on-surface-variant uppercase">{sym.exchange}</span>
                          </div>
                          <span className="font-sans text-xs text-on-surface-variant truncate">{sym.shortname}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                    {['bank', 'debt'].includes(newAsset.category || activeCategory) ? (language === 'vi' ? 'Tên Sổ / Khoản Vay' : 'Account / Loan Name') : (language === 'vi' ? 'Tên tài sản' : 'Asset Name')}
                  </label>
                  <input 
                    required={tradeMode === 'buy'}
                    placeholder={['bank', 'debt'].includes(newAsset.category || activeCategory) ? "VD: Tiết kiệm 6th" : "VD: FPT Group"}
                    value={newAsset.name}
                    onChange={e => setNewAsset({...newAsset, name: e.target.value})}
                    className="w-full bg-surface-container text-on-surface font-sans text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
                  />
                </div>
              </div>

              <div className="flex flex-col md:flex-row gap-3">
                <div className="flex flex-col gap-1.5 flex-1">
                  <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                    {['bank', 'debt'].includes(newAsset.category || '') ? (language === 'vi' ? 'Số tiền' : 'Amount') : (language === 'vi' ? `Số lượng ${tradeMode === 'sell' ? '(Bán)' : ''}` : `Quantity ${tradeMode === 'sell' ? '(Sell)' : ''}`)}
                  </label>
                  <input 
                    required
                    placeholder="0"
                    value={newAsset.quantity}
                    onChange={e => handleNumberInput('quantity', e.target.value)}
                    className="w-full bg-surface-container text-data-tabular font-mono text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
                  />
                </div>
                {!['bank', 'debt'].includes(newAsset.category || '') ? (
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">
                       {language === 'vi' ? 'Giá mua/bán ước tính' : 'Estimated Price'}
                    </label>
                    <input 
                      required
                      placeholder="VD: 8,000,000"
                      value={newAsset.price}
                      onChange={e => handleNumberInput('price', e.target.value)}
                      className="w-full bg-surface-container text-data-tabular font-mono text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
                    />
                  </div>
                ) : (
                  tradeMode === 'buy' && (
                    <div className="flex flex-col gap-1.5 flex-1">
                      <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Ngày bắt đầu' : 'Start Date'}</label>
                      <input 
                        type="date"
                        value={newAsset.startDate || new Date().toISOString().split('T')[0]}
                        onChange={e => setNewAsset({...newAsset, startDate: e.target.value})}
                        className="w-full bg-surface-container text-on-surface font-sans text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary"
                      />
                    </div>
                  )
                )}
              </div>

              {['bank', 'debt'].includes(newAsset.category || '') && tradeMode === 'buy' && (
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Kỳ hạn (Tháng)' : 'Term (Months)'}</label>
                    <input 
                      type="number"
                      min="0"
                      placeholder={language === 'vi' ? 'Không kỳ hạn' : 'No term'}
                      value={newAsset.termMonths ?? ''}
                      onChange={e => setNewAsset({...newAsset, termMonths: e.target.value === '' ? undefined : parseInt(e.target.value)})}
                      className="w-full bg-surface-container text-on-surface font-mono text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Lãi suất (%/năm)' : 'Interest Rate (%/year)'}</label>
                    <input 
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={newAsset.interestRate ?? ''}
                      onChange={e => setNewAsset({...newAsset, interestRate: e.target.value === '' ? undefined : parseFloat(e.target.value)})}
                      className="w-full bg-surface-container text-on-surface font-mono text-sm rounded-lg border border-white/10 px-3 py-2.5 focus:outline-none focus:border-primary placeholder:text-on-surface-variant/50"
                    />
                  </div>
                </div>
              )}

              <button 
                type="submit"
                className={`w-full mt-2 font-sans text-sm font-bold uppercase tracking-widest py-3 rounded-lg hover:opacity-90 active:scale-[0.98] transition-all shadow-[0_0_15px_rgba(212,175,55,0.15)] ${
                  tradeMode === 'buy' 
                    ? 'bg-primary-container text-on-primary-container' 
                    : 'bg-error text-white shadow-error/20'
                }`}
              >
                {['bank', 'debt'].includes(newAsset.category || '') ? (tradeMode === 'buy' ? (language === 'vi' ? 'Xác nhận nạp/gửi' : 'Confirm Deposit') : (language === 'vi' ? 'Xác nhận rút' : 'Confirm Withdrawal')) : (tradeMode === 'buy' ? (language === 'vi' ? 'Xác nhận mua' : 'Confirm Buy') : (language === 'vi' ? 'Xác nhận bán' : 'Confirm Sell'))}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
