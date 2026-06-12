import React, { useState, useRef, useEffect, useMemo } from 'react';
import { TrendingUp, Newspaper, AlertTriangle, Lightbulb, ChevronRight, Plus, ArrowUp, Loader2, X } from 'lucide-react';
import { NEWS_DATA } from './data';
import { useToast } from './ToastContext';
import { useData } from './DataContext';
import { parseNumber, calculateCurrentValueAndInterest } from './utils';
import Markdown from 'react-markdown';

export default function AdvisorView() {
  const { showToast } = useToast();
  const { assets, language } = useData();
  const [chatMessage, setChatMessage] = useState('');
  const [chatLog, setChatLog] = useState<{ id: string; user: string; text: string }[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const [news, setNews] = useState<{ domestic: any[], global: any[] } | null>(null);
  const [isLoadingNews, setIsLoadingNews] = useState(false);
  const [riskAnalysis, setRiskAnalysis] = useState<string | null>(null);
  const [isAnalyzingRisk, setIsAnalyzingRisk] = useState(false);
  const [recommendation, setRecommendation] = useState<{ recommendation: string, quote: string } | null>(null);
  const [isLoadingRec, setIsLoadingRec] = useState(false);

  const { totalAssetsVND, cryptoPercentage } = useMemo(() => {
    let totalValue = 0;
    let totalDebt = 0;
    let cryptoValue = 0;
    const usdToVnd = 25400;
    
    assets.forEach(asset => {
       const currency = ['vn-stocks', 'bank', 'debt'].includes(asset.category) ? 'VND' : 'USD';
       let value = calculateCurrentValueAndInterest(asset).total;

       const valueVnd = currency === 'USD' ? value * usdToVnd : value;

       if (asset.category === 'debt') {
         totalDebt += Math.abs(valueVnd);
       } else {
         totalValue += valueVnd;
         if (asset.category === 'crypto') {
           cryptoValue += valueVnd;
         }
       }
    });

    const netWorth = totalValue - totalDebt;
    const cryptoPct = totalValue > 0 ? Math.round((cryptoValue / totalValue) * 100) : 0;

    return { totalAssetsVND: netWorth, cryptoPercentage: cryptoPct };
  }, [assets]);

  useEffect(() => {
    const fetchNews = async () => {
      setIsLoadingNews(true);
      try {
        const response = await fetch('/api/news');
        const text = await response.text();
        let data;
        try { data = JSON.parse(text); } catch(e) {}
        if (!response.ok) throw new Error(data?.error || (response.status === 503 ? (language === 'vi' ? 'Hệ thống AI đang bị quá tải (503)' : 'AI system is overloaded (503)') : 'Failed to fetch news'));
        setNews(data);
      } catch (error: any) {
        console.error(error);
        if (error.message?.includes('GEMINI_API_KEY') || error.message?.includes('Gemini API')) {
          showToast(error.message, 'error');
        }
        // Fallback to static if failed
        setNews({ domestic: NEWS_DATA, global: [] });
      } finally {
        setIsLoadingNews(false);
      }
    };
    fetchNews();
  }, [showToast]);

  useEffect(() => {
    const fetchRec = async () => {
      setIsLoadingRec(true);
      try {
        const response = await fetch('/api/recommendation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assets,
            cryptoPercentage
          })
        });
        const text = await response.text();
        let data;
        try { data = JSON.parse(text); } catch(e) {}
        if (!response.ok) throw new Error(data?.error || (response.status === 503 ? 'Hệ thống AI đang bị quá tải (503)' : 'Failed to fetch recommendation'));
        setRecommendation(data);
      } catch (error: any) {
        console.error(error);
        setRecommendation({
          recommendation: "Cân nhắc đa dạng hóa bớt khỏi các tài sản biến động cao và phân bổ thêm vào kênh phòng thủ (Tiết Kiệm/Bất Động Sản).",
          quote: "\"Triết lý cốt lõi: Giảm thiểu tương quan tài sản để bảo vệ nguồn vốn trong môi trường vĩ mô bất định.\" - Ray Dalio"
        });
      } finally {
        setIsLoadingRec(false);
      }
    };
    if (assets.length > 0) {
      fetchRec();
    }
  }, [assets, cryptoPercentage]);

  const analyzeRisk = async () => {
    setIsAnalyzingRisk(true);
    setRiskAnalysis(null);
    try {
      const response = await fetch('/api/analyze-risk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assets,
          cryptoPercentage
        })
      });
      const text = await response.text();
      let data;
      try { data = JSON.parse(text); } catch (e) {}
      if (!response.ok) throw new Error(data?.error || (response.status === 503 ? 'Hệ thống AI đang bị quá tải. Vui lòng thử lại sau.' : 'Lỗi kết nối máy chủ'));
      setRiskAnalysis(data.analysis);
    } catch (e: any) {
      showToast("Lỗi khi phân tích rủi ro: " + e.message, 'error');
    } finally {
      setIsAnalyzingRisk(false);
    }
  };

  const currentWealthFmt = totalAssetsVND >= 1e9 ? (totalAssetsVND / 1e9).toFixed(2) + 'B' : (totalAssetsVND / 1e6).toFixed(1) + 'M';
  const projectedAssets = totalAssetsVND * 1.6;
  const projectedWealthFmt = projectedAssets >= 1e9 ? (projectedAssets / 1e9).toFixed(2) + 'B' : (projectedAssets / 1e6).toFixed(1) + 'M';

  const handleSendChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatMessage.trim()) return;

    setIsChatOpen(true);
    const currentMsg = chatMessage;
    const newMessage = { id: Date.now().toString(), user: 'Me', text: currentMsg };
    const loadingMessageId = (Date.now() + 1).toString();
    
    setChatLog(prev => [...prev, newMessage, { id: loadingMessageId, user: 'NUNO', text: 'Chuyên gia AI đang phân tích dữ liệu thị trường để phản hồi lại câu hỏi của bạn. Vui lòng chờ...' }]);
    setChatMessage('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: currentMsg,
          history: chatLog,
          assets,
          cryptoPercentage
        })
      });
      const text = await response.text();
      let data;
      try { data = JSON.parse(text); } catch (err) {}
      if (!response.ok) throw new Error(data?.error || 'Failed to get chat response');
      
      setChatLog(prev => prev.map(msg => msg.id === loadingMessageId ? { ...msg, text: data.reply } : msg));
    } catch (e: any) {
      showToast(e.message, 'error');
      setChatLog(prev => prev.map(msg => msg.id === loadingMessageId ? { ...msg, text: 'Lỗi: ' + e.message } : msg));
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatLog]);

  return (
    <div className="flex-1 w-full max-w-md mx-auto pt-20 pb-36 px-4 flex flex-col gap-6 relative">
      
      {/* Header Section */}
      <section className="flex flex-col gap-1 mt-4">
        <h1 className="font-sans text-2xl font-medium text-on-surface tracking-tight">{language === 'vi' ? 'Trung tâm Phân tích & Tin tức' : 'Analysis & News Center'}</h1>
        <p className="font-sans text-sm text-on-surface-variant flex items-center gap-2 mt-1">
          <span className="w-1.5 h-1.5 rounded-full bg-primary animate-[pulse_2s_ease-in-out_infinite]"></span>
          {language === 'vi' ? 'Hệ thống đang phân tích danh mục theo thời gian thực...' : 'System is analyzing portfolio in real-time...'}
        </p>
      </section>

      {/* Bento Grid Insights */}
      <section className="flex flex-col gap-4">
        
        {/* Insight: Wealth Projection */}
        <div className="glass-panel rounded-xl p-4 flex flex-col gap-4 relative overflow-hidden">
          <div className="absolute inset-0 gold-glow pointer-events-none opacity-50"></div>
          
          <div className="flex justify-between items-start z-10">
            <div className="flex items-center gap-2 text-primary">
              <TrendingUp className="w-4 h-4" />
              <h2 className="font-sans text-xs font-bold uppercase tracking-widest leading-none">{language === 'vi' ? 'Dự Phóng Tăng Trưởng' : 'Growth Projection'}</h2>
            </div>
            <span className="font-mono text-xs font-medium text-data-tabular text-on-surface-variant">{language === 'vi' ? 'Tầm nhìn 5 năm' : '5-year vision'}</span>
          </div>
          
          <div className="flex-1 flex flex-col justify-end min-h-[160px] z-10 relative mt-2">
            {/* Fake Chart CSS Polygon Area */}
            <div className="absolute inset-0 bottom-10 flex items-end">
              <div 
                className="w-full h-full bg-gradient-to-t from-primary/15 to-transparent" 
                style={{ 
                  clipPath: 'polygon(0 100%, 20% 80%, 40% 85%, 60% 40%, 80% 50%, 100% 10%, 100% 100%)',
                  borderTop: '1.5px solid var(--color-primary)'
                }}
              ></div>
              {/* Stroke overlay representing the line, since clip-path cuts off border */}
              <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100">
                <path d="M0,100 L20,80 L40,85 L60,40 L80,50 L100,10" fill="none" stroke="var(--color-primary)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
            
            <div className="flex justify-between items-end w-full border-t border-outline/20 pt-3 mt-auto z-10">
              <div className="flex flex-col gap-1">
                <span className="font-sans text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">{language === 'vi' ? 'Hiện Tại' : 'Current'}</span>
                <span className="font-mono text-sm font-medium text-data-tabular text-on-surface">₫{currentWealthFmt}</span>
              </div>
              <div className="flex flex-col gap-1 text-right">
                <span className="font-sans text-[10px] font-bold text-primary uppercase tracking-widest">{language === 'vi' ? 'Dự Kiến' : 'Projected'}</span>
                <span className="font-mono text-sm font-medium text-data-tabular text-primary">₫{projectedWealthFmt}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Insight: News */}
        <div className="flex flex-col gap-6 mt-4">
          
          {/* Domestic News */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-primary px-1">
              <Newspaper className="w-4 h-4" />
              <h2 className="font-sans text-xs font-bold uppercase tracking-widest leading-none">{language === 'vi' ? 'Tin tức trong nước' : 'Domestic News'}</h2>
            </div>
            
            <div className="flex flex-col gap-3">
              {isLoadingNews && !news && (
                 <div className="glass-panel rounded-xl p-4 flex justify-center items-center h-24 border-white/5">
                   <div className="w-5 h-5 border-2 border-primary border-t-transparent flex rounded-full animate-spin"></div>
                 </div>
              )}
              {news?.domestic.map((item: any, i: number) => (
                <div key={item.id || i} onClick={() => showToast(`Đang tải tin tức đầy đủ về ${item.title}`)} className="glass-panel rounded-xl p-4 flex flex-col gap-2 border-white/5 hover:border-white/10 transition-colors cursor-pointer group">
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-[10px] font-sans font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full uppercase tracking-widest">{item.tag || '#TàiChính'}</span>
                    <span className="text-[10px] font-mono font-medium text-data-tabular text-on-surface-variant">{item.time}</span>
                  </div>
                  <h3 className="font-sans text-base font-semibold text-on-surface leading-tight">{item.title}</h3>
                  <p className="font-sans text-sm text-on-surface-variant line-clamp-2 leading-relaxed">{item.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Global News */}
          {news?.global && news.global.length > 0 && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-primary px-1">
                <Newspaper className="w-4 h-4" />
                <h2 className="font-sans text-xs font-bold uppercase tracking-widest leading-none">{language === 'vi' ? 'Tin tức thế giới' : 'Global News'}</h2>
              </div>
              
              <div className="flex flex-col gap-3">
                {news.global.map((item: any, i: number) => (
                  <div key={item.id || i} onClick={() => showToast(`Đang tải tin tức đầy đủ về ${item.title}`)} className="glass-panel rounded-xl p-4 flex flex-col gap-2 border-white/5 hover:border-white/10 transition-colors cursor-pointer group">
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-[10px] font-sans font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full uppercase tracking-widest">{item.tag || '#Global'}</span>
                      <span className="text-[10px] font-mono font-medium text-data-tabular text-on-surface-variant">{item.time}</span>
                    </div>
                    <h3 className="font-sans text-base font-semibold text-on-surface leading-tight">{item.title}</h3>
                    <p className="font-sans text-sm text-on-surface-variant line-clamp-2 leading-relaxed">{item.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Insight: Risk Alert */}
        <div className="glass-panel rounded-xl p-4 flex flex-col gap-4 border-error/30 relative overflow-hidden mt-2">
          <div className="absolute top-0 right-0 w-32 h-32 bg-error/10 blur-3xl rounded-full pointer-events-none -mr-10 -mt-10"></div>
          
          <div className="flex items-center gap-2 text-error z-10">
            <AlertTriangle className="w-4 h-4 fill-error/20" />
            <h2 className="font-sans text-xs font-bold uppercase tracking-widest leading-none">{language === 'vi' ? 'Phân Tích & Cảnh Báo Rủi Ro' : 'Risk Analysis & Alert'}</h2>
          </div>
          
          <div className="flex flex-col gap-3 z-10">
            {!riskAnalysis && !isAnalyzingRisk ? (
              <>
                <p className="font-sans text-base text-on-surface leading-snug">
                  Tỷ trọng Crypto đang ở mức <span className="text-error font-mono font-medium text-data-tabular">{cryptoPercentage}%</span>.
                </p>
                <p className="font-sans text-sm text-on-surface-variant leading-relaxed">
                  Mức độ tập trung hiện tại yêu cầu sự chú ý. Bấm nút dưới đây để AI phân tích toàn diện các rủi ro có thể ảnh hưởng đến lợi nhuận của bạn trong dài hạn.
                </p>
              </>
            ) : isAnalyzingRisk ? (
              <div className="flex items-center gap-2 text-on-surface-variant font-sans text-sm py-4">
                <Loader2 className="w-5 h-5 animate-spin text-primary" /> AI đang đánh giá cấu trúc danh mục...
              </div>
            ) : (
              <div className="bg-black/20 rounded-lg p-3 font-sans text-sm text-on-surface-variant leading-relaxed">
                <div className="markdown-body">
                  <Markdown>{riskAnalysis}</Markdown>
                </div>
              </div>
            )}
          </div>
          
          {!riskAnalysis && (
            <div className="mt-2 pt-4 border-t border-error/10 z-10 w-full">
              <button 
                onClick={analyzeRisk} 
                disabled={isAnalyzingRisk}
                className="w-full py-3 px-4 rounded-lg bg-error/10 text-error border border-error/20 font-sans text-xs font-bold uppercase tracking-widest hover:bg-error/20 active:scale-[0.98] transition-all disabled:opacity-50"
              >
                {isAnalyzingRisk ? 'Đang phân tích...' : 'Phân Tích Chi Tiết'}
              </button>
            </div>
          )}
        </div>

        {/* Insight: AI Rebalancing */}
        <div className="glass-panel rounded-xl p-5 flex flex-col gap-5 border-primary/20 relative mt-2">
          <div className="flex flex-col gap-2 relative z-10">
            <div className="flex items-center gap-2 text-primary mb-2">
              <Lightbulb className="w-4 h-4 fill-primary/20" />
              <h2 className="font-sans text-xs font-bold uppercase tracking-widest leading-none">{language === 'vi' ? 'Khuyến Nghị Đầu Tư' : 'Investment Recommendation'}</h2>
            </div>
            
            {isLoadingRec && !recommendation ? (
               <div className="flex justify-center items-center h-20">
                 <div className="w-5 h-5 border-2 border-primary border-t-transparent flex rounded-full animate-spin"></div>
               </div>
            ) : recommendation ? (
              <>
                <p className="font-sans text-base text-on-surface leading-snug">
                  {recommendation.recommendation}
                </p>
                <div className="mt-2 pl-3 border-l-2 border-primary/30">
                  <p className="font-sans text-sm text-on-surface-variant italic leading-relaxed">
                    "{recommendation.quote.includes('-') ? recommendation.quote.substring(0, recommendation.quote.lastIndexOf('-')).replace(/^"|"$/g, '').trim() : recommendation.quote.replace(/^"|"$/g, '').trim()}"
                  </p>
                  {recommendation.quote.includes('-') && (
                    <p className="font-sans text-xs font-bold text-primary uppercase tracking-widest mt-1">
                      — {recommendation.quote.substring(recommendation.quote.lastIndexOf('-') + 1).trim()}
                    </p>
                  )}
                </div>
              </>
            ) : (
               <p className="font-sans text-sm text-on-surface-variant leading-snug">Khuyến nghị hiện không khả dụng.</p>
            )}
          </div>
        </div>

      </section>
      
      {/* Chat Popup Modal */}
      {isChatOpen && (
        <div className="fixed inset-0 z-[60] flex flex-col">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-background/98 backdrop-blur-xl cursor-pointer" 
            onClick={() => { setIsChatOpen(false); chatInputRef.current?.blur(); }}
          ></div>

          <div className="flex-1 flex flex-col overflow-hidden relative z-10 w-full max-w-md mx-auto pointer-events-none">
            <div className="flex justify-between items-center p-4 border-b border-surface-variant bg-background shrink-0 pointer-events-auto">
              <div className="flex items-center gap-2">
                 <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                 <h2 className="font-sans text-sm font-bold text-on-surface uppercase tracking-widest">NUNO AI</h2>
              </div>
              <button 
                type="button" 
                onClick={(e) => { e.preventDefault(); setIsChatOpen(false); chatInputRef.current?.blur(); }} 
                className="w-10 h-10 flex items-center justify-center rounded-full bg-surface-variant text-on-surface-variant hover:text-white hover:bg-error/20 active:scale-95 transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 pointer-events-auto pb-24">
              {chatLog.length === 0 ? (
                 <div className="h-full flex items-center justify-center text-on-surface-variant/50 text-sm font-sans flex-col gap-3">
                   <Lightbulb className="w-10 h-10 opacity-20" />
                   NUNO đã sẵn sàng hỗ trợ bạn
                 </div>
              ) : (
                chatLog.map(msg => (
                   <div key={msg.id} className={`flex flex-col ${msg.user === 'Me' ? 'items-end' : 'items-start'}`}>
                     <span className="font-sans text-[10px] font-bold text-on-surface-variant mb-1 ml-1">{msg.user}</span>
                     <div className={`px-4 py-2.5 rounded-2xl font-sans text-sm max-w-[85%] ${
                       msg.user === 'Me' 
                        ? 'bg-surface-bright text-on-surface rounded-br-sm' 
                        : 'bg-primary/10 border border-primary/20 text-on-surface rounded-bl-sm'
                     }`}>
                       {msg.text}
                     </div>
                   </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>
          </div>
        </div>
      )}

      {/* Chat Input Floating Action */}
      <section className={`fixed left-0 w-full px-4 z-[70] max-w-md mx-auto right-0 flex justify-center transition-all duration-300 ${isChatOpen ? 'bottom-4' : 'bottom-24'}`}>
        <form onSubmit={handleSendChat} className="glass-panel w-full rounded-full flex items-center p-2 pr-3 shadow-2xl border-white/20 bg-surface-container-highest/80 backdrop-blur-2xl pointer-events-auto">
          <button type="button" onClick={() => showToast('Mở tải lên hình ảnh/tài liệu')} className="w-10 h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white transition-colors shrink-0">
            <Plus className="w-5 h-5" />
          </button>
          <input 
            type="text" 
            ref={chatInputRef}
            value={chatMessage}
            onFocus={() => setIsChatOpen(true)}
            onChange={(e) => setChatMessage(e.target.value)}
            placeholder="Hỏi NUNO về chiến lược, cổ phiếu..." 
            className="flex-1 bg-transparent border-none focus:outline-none focus:ring-0 text-on-surface font-sans text-sm placeholder:text-on-surface-variant/50 px-2 min-w-0"
          />
          <button type="submit" disabled={!chatMessage.trim()} className="w-9 h-9 rounded-full bg-primary flex items-center justify-center text-on-primary hover:opacity-90 active:scale-95 transition-all shrink-0 shadow-md shadow-primary/20 disabled:opacity-50 disabled:active:scale-100">
            <ArrowUp className="w-5 h-5" />
          </button>
        </form>
      </section>

    </div>
  );
}
