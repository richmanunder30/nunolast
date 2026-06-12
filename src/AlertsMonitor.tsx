import React, { useEffect } from 'react';
import { useData } from './DataContext';
import { useToast } from './ToastContext';
import { saveAlert } from './supabaseUtils';

export default function AlertsMonitor() {
  const { assets, alerts, setAlerts, language } = useData();
  const { showToast } = useToast();

  useEffect(() => {
    alerts.forEach(alert => {
      if (!alert.isActive || alert.notified) return;

      if (alert.type === 'price' && alert.target) {
        // find asset by title/ticker
        const asset = assets.find(a => a.ticker.toLowerCase() === alert.title.toLowerCase() || a.name.toLowerCase().includes(alert.title.toLowerCase()));
        
        if (asset) {
          const currentPriceNum = parseFloat(asset.price.replace(/[$,đ]/g, '').trim());
          const targetPriceNum = parseFloat(alert.target.replace(/[$,đ]/g, '').trim());

          if (alert.condition === 'above' && currentPriceNum >= targetPriceNum) {
             showToast(language === 'vi' ? `Cảnh báo: ${asset.ticker} vượt ${alert.target} (HT: ${asset.price})${alert.note ? `\nTrọng tâm: ${alert.note}` : ''}` : `Alert: ${asset.ticker} crossed above ${alert.target} (Curr: ${asset.price})${alert.note ? `\nNote: ${alert.note}` : ''}`, 'success');
             const updatedAlert = { ...alert, notified: true, isActive: false };
             setAlerts(prev => prev.map(a => a.id === alert.id ? updatedAlert : a));
             saveAlert(updatedAlert);
          } else if (alert.condition === 'below' && currentPriceNum <= targetPriceNum) {
             showToast(language === 'vi' ? `Cảnh báo: ${asset.ticker} giảm dưới ${alert.target} (HT: ${asset.price})${alert.note ? `\nTrọng tâm: ${alert.note}` : ''}` : `Alert: ${asset.ticker} dropped below ${alert.target} (Curr: ${asset.price})${alert.note ? `\nNote: ${alert.note}` : ''}`, 'error');
             const updatedAlert = { ...alert, notified: true, isActive: false };
             setAlerts(prev => prev.map(a => a.id === alert.id ? updatedAlert : a));
             saveAlert(updatedAlert);
          }
        }
      }
    });
  }, [assets, alerts, setAlerts, showToast, language]);

  return null;
}
