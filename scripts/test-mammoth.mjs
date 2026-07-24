import mammoth from 'mammoth';
import fs from 'fs';

const buf = fs.readFileSync('/mnt/d/obsidian/Dillon/工作流程SOP/FDE工程师工作SOP.docx');
const result = await mammoth.convertToMarkdown({ buffer: buf });
console.log(result.value.slice(0, 2000));
console.log('\n--- messages ---');
console.log(result.messages);
