const fs=require('fs');
const path=require('path');
const root=path.join(__dirname,'..');
const manifest = JSON.parse(fs.readFileSync(path.join(root,'src/manifest.json'),'utf8'));
const header = "// AUTO-GENERATED tu src/* - KHONG sua truc tiep.\n// Sua file trong src/ roi chay: node tools/build-game.js\n";
const body = manifest.map(f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n')).join('\n');
fs.writeFileSync(path.join(root,'game.js'), header + body, 'utf8');
console.log('built', (header+body).split('\n').length, 'lines from', manifest.length, 'parts');
