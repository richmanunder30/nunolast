import fs from 'fs';

function replaceFile(path) {
    let content = fs.readFileSync(path, 'utf-8');
    
    // Arrays
    content = content.replace(/\['cash', 'debt'\]/g, "['bank', 'debt']");
    content = content.replace(/\['vn-stocks', 'cash', 'debt'\]/g, "['vn-stocks', 'bank', 'debt']");
    
    // String literals
    content = content.replace(/'cash': 'Tiền mặt'/g, "'bank': 'Ngân hàng / Tiết kiệm'");
    content = content.replace(/asset\.category === 'cash'/g, "asset.category === 'bank'");
    content = content.replace(/item\.category === 'cash'/g, "item.category === 'bank'");
    content = content.replace(/category === 'cash'/g, "category === 'bank'");
    
    content = content.replace(/'vn-stocks', 'us-stocks', 'crypto', 'cash', 'debt'/g, "'vn-stocks', 'us-stocks', 'crypto', 'bank', 'debt'");
    content = content.replace(/'vn-stocks' \| 'us-stocks' \| 'crypto' \| 'cash' \| 'debt'/g, "'vn-stocks' | 'us-stocks' | 'crypto' | 'bank' | 'debt'");
    
    content = content.replace(/category: 'cash'/g, "category: 'bank'");

    // Update specific strings if needed.
    
    fs.writeFileSync(path, content, 'utf-8');
}

replaceFile('src/AssetsView.tsx');
replaceFile('src/DashboardView.tsx');
replaceFile('src/App.tsx');
replaceFile('src/types.ts');
replaceFile('src/data.ts');
