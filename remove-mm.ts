import fs from 'fs';
const lines = fs.readFileSync('src/App.tsx', 'utf8').split('\n');
const start = lines.findIndex(l => l.includes('type MMTeam = {'));
const end = lines.findIndex(l => l.includes('const AskAIView = React.memo(function AskAIView'));
if (start !== -1 && end !== -1) {
  fs.writeFileSync('src/App.tsx', lines.slice(0, start).join('\n') + '\n' + lines.slice(end).join('\n'));
}
