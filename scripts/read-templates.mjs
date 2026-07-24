import mammoth from 'mammoth';
import fs from 'fs';
import path from 'path';

const dir = 'D:\\obsidian\\Dillon\\工作流程SOP';
const outDir = 'C:\\Users\\dillon\\AppData\\Local\\Temp\\template_reads';
fs.mkdirSync(outDir, { recursive: true });

const files = fs.readdirSync(dir).filter(f => f.startsWith('模板') && f.endsWith('.docx'));

for (const f of files) {
  const buf = fs.readFileSync(path.join(dir, f));
  const result = await mammoth.convertToMarkdown({ buffer: buf });
  const outPath = path.join(outDir, f.replace('.docx', '.md'));
  fs.writeFileSync(outPath, result.value);
  console.log(`${f} -> ${result.value.length} chars, ${result.messages.length} msgs`);
}