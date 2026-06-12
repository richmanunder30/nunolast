import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { Asset, Transaction, Alert } from './types';
import { supabase } from './supabaseClient';
import { ASSETS_DATA, TRANSACTIONS_DATA } from './data';

const INITIAL_ALERTS: Alert[] = [
  { id: '1', type: 'price', title: 'BTC', target: '100000', condition: 'above', isActive: true },
  { id: '2', type: 'payment', title: 'Trả góp HomeCredit', date: '2026-06-15', isActive: true }
];

interface DataContextType {
  assets: Asset[];
  setAssets: React.Dispatch<React.SetStateAction<Asset[]>>;
  transactions: Transaction[];
  setTransactions: React.Dispatch<React.SetStateAction<Transaction[]>>;
  alerts: Alert[];
  setAlerts: React.Dispatch<React.SetStateAction<Alert[]>>;
  currency: 'VND' | 'USD';
  setCurrency: React.Dispatch<React.SetStateAction<'VND' | 'USD'>>;
  language: 'vi' | 'en';
  setLanguage: React.Dispatch<React.SetStateAction<'vi' | 'en'>>;
  isLoading: boolean;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export function DataProvider({ children }: { children: ReactNode }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [currency, setCurrency] = useState<'VND' | 'USD'>('VND');
  const [language, setLanguage] = useState<'vi' | 'en'>('vi');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let unmounted = false;
    
    async function loadData(user: any) {
       setIsLoading(true);
       if (user) {
         try {
           const { data: configRows } = await supabase.from('user_config').select('*').eq('user_id', user.id).single();
           if (configRows) {
               if (configRows.currency) setCurrency(configRows.currency);
               if (configRows.language) setLanguage(configRows.language);
           } else {
             // Create initial
             await supabase.from('user_config').insert({ user_id: user.id, currency: 'VND', language: 'vi' });
           }

           const [assetsRes, transRes, alertsRes] = await Promise.all([
               supabase.from('assets').select('*').eq('user_id', user.id),
               supabase.from('transactions').select('*').eq('user_id', user.id),
               supabase.from('alerts').select('*').eq('user_id', user.id)
           ]);

           if (!unmounted) {
               if (assetsRes.data && assetsRes.data.length > 0) {
                   setAssets(assetsRes.data as any);
               } else if (!assetsRes.error) {
                   setAssets([]);
               }

               if (transRes.data && transRes.data.length > 0) {
                   setTransactions(transRes.data as any);
               } else if (!transRes.error) {
                   setTransactions([]);
               }

               if (alertsRes.data && alertsRes.data.length > 0) {
                   setAlerts(alertsRes.data as any);
               } else if (!alertsRes.error) {
                   setAlerts([]);
               }
           }
         } catch (err) {
            console.error('Error loading Supabase data', err);
         } finally {
            if (!unmounted) setIsLoading(false);
         }
       } else {
         setAssets([]);
         setTransactions([]);
         setAlerts([]);
         setIsLoading(false);
       }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
       loadData(session?.user);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
       loadData(session?.user);
    });

    return () => {
      unmounted = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    // Simulated prices removed because we use real prices or Firebase
  }, []);

  return (
    <DataContext.Provider value={{ assets, setAssets, transactions, setTransactions, alerts, setAlerts, currency, setCurrency, language, setLanguage, isLoading }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
}
