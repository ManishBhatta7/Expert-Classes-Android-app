(function() {
    console.log('[Expert Classes] Bookmarklet script started...');
    var htmlContent = '';
    var chapterTitle = document.title || 'Knowledgeboat Chapter';
    var courseName = 'Knowledgeboat Import';

    // --- STRATEGY 1: Check Redux Store ---
    try {
        if (window.__NEXT_REDUX_STORE__) {
            var reduxState = window.__NEXT_REDUX_STORE__.getState();
            if (reduxState && reduxState.courseCockpit && reduxState.courseCockpit.lessonAssets) {
                var la = reduxState.courseCockpit.lessonAssets;
                if (la.narration) {
                    htmlContent = la.narration;
                    chapterTitle = la.title || chapterTitle;
                }
            }
        }
    } catch(e) {}

    // --- STRATEGY 2: Check __NEXT_DATA__ Script ---
    if (!htmlContent) {
        try {
            var nd = document.getElementById('__NEXT_DATA__');
            if (nd) {
                var data = JSON.parse(nd.textContent);
                var cc = data.props && data.props.initialState && data.props.initialState.courseCockpit;
                if (cc && cc.lessonAssets && cc.lessonAssets.narration) {
                    htmlContent = cc.lessonAssets.narration;
                    chapterTitle = cc.lessonAssets.title || chapterTitle;
                }
            }
        } catch(e) {}
    }

    // --- STRATEGY 3: Live DOM Body Fallback ---
    if (!htmlContent) {
        htmlContent = document.body ? document.body.innerHTML : '';
    }

    // --- SUPER UNIVERSAL PARSER ---
    function parseSuperUniversalHtml(rawHtml) {
        var html = rawHtml || '';
        html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');

        var sections = html.split(/(?=<h2[\s>])/i);
        var questions = [];

        for (var s = 0; s < sections.length; s++) {
            var secHtml = sections[s];
            var secTitleMatch = secHtml.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
            var secTitle = secTitleMatch ? secTitleMatch[1].replace(/<[^>]+>/g, '').trim() : 'General';
            if (secTitle.includes('KnowledgeBoat') || secTitle.includes('Solutions')) secTitle = 'General';

            var qSplits = secHtml.split(/(?=<h[34][\s>]|<p[^>]*>\s*<strong[^>]*>\s*(?:Question|Q\d+|\d+[\.\)]))/i);

            for (var i = 1; i < qSplits.length; i++) {
                var qChunk = qSplits[i];

                var headerMatch = qChunk.match(/<(?:h[34]|p)[^>]*>([\s\S]*?)<\/(?:h[34]|p)>/i);
                if (!headerMatch) continue;
                var headerText = headerMatch[1].replace(/<[^>]+>/g, '').trim();
                if (!headerText.match(/^(Question|Q\d+|\d+[\.\)])/i) && !qChunk.includes('user-content-question-')) continue;

                var parts = qChunk.split(/<p>\s*<em[^>]*>\s*<strong[^>]*>\s*(?:Answer|Solution|Ans)\b[\s\S]*?<\/p>|<p>\s*<strong[^>]*>\s*(?:Answer|Solution|Ans)\b[\s\S]*?<\/p>|<p>\s*(?:Answer|Solution|Ans)\b[\s\S]*?<\/p>|(?:Answer|Solution|Ans):/i);
                var qHtml = parts[0] || '';
                var aHtml = parts.slice(1).join('\n') || '';

                var rawQText = qHtml.replace(/<h[34][^>]*>[\s\S]*?<\/h[34]>/i, '');

                var options = [];
                var olMatch = rawQText.match(/<ol[^>]*>([\s\S]*?)<\/ol>/i) || rawQText.match(/<ul[^>]*>([\s\S]*?)<\/ul>/i);
                if (olMatch) {
                    var liMatches = olMatch[1].match(/<li[^>]*>([\s\S]*?)<\/li>/gi);
                    if (liMatches) {
                        for (var l = 0; l < liMatches.length; l++) {
                            options.push(liMatches[l].replace(/<[^>]+>/g, '').trim());
                        }
                    }
                }

                var qText = rawQText.replace(/<ol[\s\S]*?<\/ol>/gi, '').replace(/<ul[\s\S]*?<\/ul>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                var aText = aHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

                if (!qText && options.length === 0) qText = headerText;
                var qType = options.length > 0 ? 'mcq' : (qText.includes('...') || qText.includes('___') ? 'fill-in' : (/write a (program|method|class)|design a class/i.test(qText) ? 'program' : 'subjective'));

                questions.push({
                    sNo: questions.length + 1,
                    section: secTitle,
                    header: headerText,
                    text: qText,
                    options: options.length > 0 ? options : undefined,
                    answer: aText,
                    type: qType
                });
            }
        }
        return questions;
    }

    var questions = parseSuperUniversalHtml(htmlContent);

    // --- CHECK IF 0 QUESTIONS ---
    if (questions.length === 0) {
        var currentUrl = window.location.href.toLowerCase();
        if (currentUrl.endsWith('/content') || currentUrl.includes('#class-') || !currentUrl.includes('/solutions/')) {
            alert('[Expert Classes] You are currently on a Table of Contents / Index page.\n\nPlease click on a specific chapter link (e.g. "Chapter 1: Force") to open its solutions page first, then click this bookmarklet again!');
        } else {
            alert('[Expert Classes] Could not extract questions automatically.\n\nTip: You can select text on the page, copy (Ctrl+C), and paste into Knowledgeboat Importer in generator.html!');
        }
        return;
    }

    // --- PAYLOAD & WINDOW.NAME DATA TRANSFER (Avoids 414 URI Too Long) ---
    var payload = {
        source: 'knowledgeboat-bookmarklet',
        timestamp: Date.now(),
        course: courseName,
        chapter: chapterTitle,
        pageUrl: window.location.href,
        questions: questions
    };

    var payloadJson = JSON.stringify(payload);
    var targetUrl = 'https://expert-classes-rourkela.web.app/generator.html?kb_import=window_name';

    // Store payload in window.name memory
    window.name = payloadJson;

    // Show floating banner on Knowledgeboat page
    var oldBanner = document.getElementById('expertKbBanner');
    if (oldBanner) oldBanner.remove();

    var banner = document.createElement('div');
    banner.id = 'expertKbBanner';
    banner.style.cssText = 'position:fixed; top:16px; left:50%; transform:translateX(-50%); z-index:999999; background:#0F1117; color:#E2E8F0; border:2px solid #10B981; border-radius:12px; padding:16px 24px; box-shadow:0 10px 30px rgba(0,0,0,0.5); font-family:sans-serif; text-align:center; min-width:340px;';
    banner.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:center; gap:10px; margin-bottom:8px;">
            <span style="background:#10B981; color:white; width:28px; height:28px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:bold;">✓</span>
            <strong style="color:#10B981; font-size:1.05rem;">Extracted ${questions.length} Questions!</strong>
        </div>
        <p style="margin:0 0 12px 0; font-size:0.85rem; color:#94A3B8;">${chapterTitle.replace(/</g, '&lt;')}</p>
        <div style="display:flex; gap:10px; justify-content:center;">
            <button id="expertKbNewTabBtn" style="background:linear-gradient(135deg,#10B981,#059669); color:white; font-weight:bold; padding:8px 16px; border:none; border-radius:6px; font-size:0.85rem; cursor:pointer;">
                Open Generator in New Tab →
            </button>
            <button id="expertKbThisTabBtn" style="background:#1A1D2E; color:#E2E8F0; border:1px solid #2A2D3E; padding:8px 14px; border-radius:6px; font-size:0.85rem; cursor:pointer;">
                Open in This Tab
            </button>
        </div>
    `;
    document.body.appendChild(banner);

    document.getElementById('expertKbNewTabBtn').onclick = function() {
        var newWin = window.open(targetUrl, '_blank');
        if (newWin) {
            newWin.name = payloadJson;
        } else {
            // Fallback if popup blocked
            window.name = payloadJson;
            window.location.href = targetUrl;
        }
    };

    document.getElementById('expertKbThisTabBtn').onclick = function() {
        window.name = payloadJson;
        window.location.href = targetUrl;
    };
})();
