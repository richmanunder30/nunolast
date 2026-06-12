import fs from 'fs';

function replaceFile(path) {
    let content = fs.readFileSync(path, 'utf-8');
    
    // Arrays
    content = content.replace(/\['bank', 'cash', 'debt'\]/g, "['cash', 'debt']");
    content = content.replace(/\['vn-stocks', 'cash', 'bank', 'debt'\]/g, "['vn-stocks', 'cash', 'debt']");
    content = content.replace(/\['bank', 'debt'\]/g, "['debt']");
    
    // String literals
    content = content.replace(/'bank': 'Ngân hàng',\s*/g, "");
    content = content.replace(/asset\.category === 'bank' \|\| /g, "");
    content = content.replace(/item\.category === 'bank' \|\| /g, "");
    content = content.replace(/category === 'bank' \|\| /g, "");
    
    content = content.replace(/'vn-stocks', 'us-stocks', 'crypto', 'bank', 'cash', 'debt'/g, "'vn-stocks', 'us-stocks', 'crypto', 'cash', 'debt'");
    content = content.replace(/'vn-stocks' \| 'us-stocks' \| 'crypto' \| 'cash' \| 'bank' \| 'debt'/g, "'vn-stocks' | 'us-stocks' | 'crypto' | 'cash' | 'debt'");
    
    fs.writeFileSync(path, content, 'utf-8');
}

replaceFile('src/AssetsView.tsx');
replaceFile('src/DashboardView.tsx');
replaceFile('src/App.tsx');
replaceFile('src/types.ts');
