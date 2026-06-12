import { supabase } from './supabaseClient';
import { Asset, Transaction, Alert } from './types';

export const saveAsset = async (asset: Asset) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  await supabase.from('assets').upsert({
    ...asset,
    user_id: session.user.id
  });
};

export const deleteAsset = async (assetId: string) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  await supabase.from('assets').delete().eq('id', assetId).eq('user_id', session.user.id);
};

export const saveTransaction = async (transaction: Transaction) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  await supabase.from('transactions').upsert({
    ...transaction,
    user_id: session.user.id
  });
};

export const deleteTransaction = async (transactionId: string) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  await supabase.from('transactions').delete().eq('id', transactionId).eq('user_id', session.user.id);
};

export const saveAlert = async (alert: Alert) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  await supabase.from('alerts').upsert({
    ...alert,
    user_id: session.user.id
  });
};

export const deleteAlert = async (alertId: string) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;
  await supabase.from('alerts').delete().eq('id', alertId).eq('user_id', session.user.id);
};
