import fs from 'fs';
let content = fs.readFileSync('src/AssetsView.tsx', 'utf-8');
content = content.replace(/\['debt'\]/g, "['bank', 'debt']");
fs.writeFileSync('src/AssetsView.tsx', content, 'utf-8');
