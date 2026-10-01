async function check() {
  try {
    const res = await fetch('https://app.supertutor.in/syllabus?chapter_id=8895&subject_id=1605&subscription_id=117711&tab_name=study_notes');
    const html = await res.text();
    
    // Find stylesheets
    const links = [...html.matchAll(/href="([^"]+\.css[^"]*)"/g)].map(m => m[1]);
    console.log("CSS:", links);

    // Find script tags (src or inline)
    const scriptTags = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    console.log("Found script tags:", scriptTags.length);
    scriptTags.forEach((s, idx) => {
      if (s[0].includes("src=")) {
        console.log(`Script ${idx} src:`, s[0].match(/src="([^"]+)"/)?.[1]);
      } else {
        console.log(`Script ${idx} inline length:`, s[1].length, s[1].substring(0, 150).replace(/\n/g, ' '));
      }
    });
  } catch (e) {
    console.error(e);
  }
}
check();
