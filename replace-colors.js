import fs from 'fs';

const file = './src/App.tsx';
let content = fs.readFileSync(file, 'utf8');

content = content.replace(/#00FF00/g, 'var(--color-accent)');
content = content.replace(/#00CC00/g, 'var(--color-accent-dark)');

fs.writeFileSync(file, content);
console.log('Replaced colors in App.tsx');
