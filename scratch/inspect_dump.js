const fs = require('fs');

const html = fs.readFileSync('scratch/supertutor_dump.html', 'utf8');
console.log('Title:', html.match(/<title>([^<]+)<\/title>/i)?.[1]);
console.log('Includes study_notes?', html.includes('study_notes'));
console.log('Includes syllabus?', html.includes('syllabus'));
console.log('Includes chapter?', html.includes('chapter'));
console.log('Includes accordion?', html.includes('accordion'));
console.log('Includes tab?', html.includes('tab'));

const ids = [...new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]))];
console.log('All IDs (' + ids.length + '):', ids.slice(0, 40));

const classes = [...new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/)))];
console.log('All Classes (' + classes.length + '):', classes.slice(0, 60));

// Check any scripts or JSON data in HTML
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
console.log('Found scripts:', scripts.length);
scripts.forEach((s, idx) => {
  if (s[1] && s[1].length > 0 && !s[0].includes('src=')) {
    console.log(`\n--- Inline Script ${idx} (len: ${s[1].length}) ---`);
    console.log(s[1].substring(0, 300));
  }
});
