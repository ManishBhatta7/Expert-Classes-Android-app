const fs = require('fs');

async function dump() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch('https://app.supertutor.in/syllabus?chapter_id=8895&subject_id=1605&subscription_id=117711&tab_name=study_notes', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      signal: controller.signal
    });
    const html = await res.text();
    fs.writeFileSync('scratch/supertutor_dump.html', html, 'utf8');
    console.log("Saved HTML! Size:", html.length);
  } catch (err) {
    console.error("Fetch error:", err.message);
  } finally {
    clearTimeout(timeout);
  }
}
dump();
