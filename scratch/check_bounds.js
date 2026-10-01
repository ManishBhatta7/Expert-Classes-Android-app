const fs = require('fs');
const xml = fs.readFileSync('C:/Users/user/.gemini/antigravity/brain/19afee7b-3c84-435e-a1e6-80751dcc90af/jee_dump.xml', 'utf8');
const regex = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g;
let idx = 0;
while ((m = regex.exec(xml)) !== null) {
  const snippet = xml.slice(Math.max(0, m.index - 200), m.index + 100);
  if (snippet.includes('JEE Worksheet')) {
    console.log('Snippet:', snippet);
    console.log('Bounds:', m[1], m[2], m[3], m[4]);
  }
}
