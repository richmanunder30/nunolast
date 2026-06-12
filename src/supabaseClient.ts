import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://efbcfdaquztzyyxwwxzm.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_hYNowJQii1Uwk02UlCHEKQ_K2zu81MR';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
