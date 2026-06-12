export type AssetCategory = 'vn-stocks' | 'us-stocks' | 'crypto' | 'bank' | 'debt';

export interface Asset {
  id: string;
  ticker: string;
  name: string;
  quantity: string;
  quantitySuffix: string;
  price: string;
  change: string;
  isPositive: boolean;
  value: string;
  avgCost: string;
  category: AssetCategory;
  bgColor: string;
  textColor: string;
  logo: string;
  dailyChangeAbs?: number;
  dailyChangePct?: number;
  startDate?: string;
  termMonths?: number;
  interestRate?: number;
}

export interface Transaction {
  id: string;
  title: string;
  category: string;
  date: string;
  amount: string;
  isIncome: boolean;
  iconName: 'restaurant' | 'shopping_bag' | 'directions_car' | 'payments';
}

export interface Alert {
  id: string;
  type: 'price' | 'payment';
  title: string;
  target?: string;
  condition?: 'above' | 'below';
  date?: string;
  note?: string;
  isActive: boolean;
  notified?: boolean;
}

export interface NewsItem {
  id: string;
  tag: string;
  time: string;
  title: string;
  summary: string;
}
