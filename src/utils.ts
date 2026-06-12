export const parseNumber = (str: string | number, currency: string = 'USD') => {
  if (typeof str === 'number') return str;
  if (!str || str === 'Chưa cập nhật') return 0;
  
  let s = str.toString().trim().toLowerCase();
  
  // Handle suffixes loosely
  let multiplier = 1;
  if (s.endsWith('k')) {
      s = s.replace(/k$/, '');
      s = s.replace(/,/g, '.');
      multiplier = 1000;
  } else if (s.endsWith('tr') || s.endsWith('m')) {
      s = s.replace(/tr$/, '').replace(/m$/, '');
      s = s.replace(/,/g, '.');
      multiplier = 1000000;
  } else if (s.endsWith('b') || s.endsWith('tỉ') || s.endsWith('ty')) {
      s = s.replace(/b$/, '').replace(/tỉ$/, '').replace(/ty$/, '');
      s = s.replace(/,/g, '.');
      multiplier = 1000000000;
  }
  
  if (currency === 'VND') {
     const digitStr = s.replace(/[^\d.-]/g, '');
     // if multiple dots or commas, they are thousands separators. Just strip them.
     const cleanStr = digitStr.replace(/[.,]/g, '');
     return (parseFloat(cleanStr) || 0) * multiplier;
  } else {
     // Remove currency symbols and spaces
     s = s.replace(/[^\d.,-]/g, '');
     
     if (s.includes('.') && s.includes(',')) {
         const lastDot = s.lastIndexOf('.');
         const lastComma = s.lastIndexOf(',');
         if (lastComma > lastDot) {
             s = s.replace(/\./g, '').replace(/,/g, '.');
         } else {
             s = s.replace(/,/g, '');
         }
     } else if (s.includes(',')) {
         const parts = s.split(',');
         if (parts.length > 2) {
             s = s.replace(/,/g, '');
         } else if (parts[parts.length - 1].length !== 3) {
             s = s.replace(/,/g, '.'); // it's a decimal comma
         } else {
             s = s.replace(/,/g, ''); // 1,000
         }
     } else if (s.includes('.')) {
         const parts = s.split('.');
         if (parts.length > 2) {
             s = s.replace(/\./g, '');
         } else if (parts[1].length === 3 && parts[0] !== '0' && parts[0] !== '-0') {
             s = s.replace(/\./g, ''); // it's a thousand dot
         }
     }
     
     return (parseFloat(s) || 0) * multiplier;
  }
};

export const calculateCurrentValueAndInterest = (item: import('./types').Asset) => {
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
