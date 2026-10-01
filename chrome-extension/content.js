/**
 * ──────────────────────────────────────────────────────────────
 * KnowledgeBoat Exporter — Content Script
 * 
 * Features:
 *  1. Precision Question Extractor: Parses question statement,
 *     clean options (A, B, C, D), marks, numbers, diagrams/figures,
 *     and categories without timer noise or sidebar leaks.
 *  2. Timer & Score Stripper: Completely discards live countdowns (00:01)
 *     and score counters (0/1, 0/).
 *  3. Duplicate Prevention: Deduplicates options and questions using
 *     normalized fingerprinting.
 *  4. Live Screen Observer: Automatically adds questions from view
 *     one by one into active Question Basket.
 *  5. Sequential Auto-Next Scraper: Advances through questions using
 *     KnowledgeBoat navigation.
 *  6. Floating Collector Dock: Movable / draggable anywhere on screen.
 *  7. 1-Click DOCX & Studio Exporter: Packages questions into universal DOCX.
 * ──────────────────────────────────────────────────────────────
 */

(function () {
  "use strict";

  if (window.__KB_COLLECTOR_INJECTED__) return;
  window.__KB_COLLECTOR_INJECTED__ = true;

  // ─── Current Site Detection ──────────────────────────────────
  function isPyqNetwork(host) {
    return (
      host.includes("icseonline.com") ||
      host.includes("pyqonline.com") ||
      host.includes("cbseonline.com") ||
      host.includes("cbseboardonline.com") ||
      host.includes("cbse.online") ||
      host.includes("boardonline.com") ||
      host.includes("study.com") ||
      host.includes("board.com") ||
      host.includes("bsebstudy.com") ||
      host.includes("niosstudy.com") ||
      host.includes("jkboseonline.com") ||
      host.includes("rbseonline.com") ||
      host.includes("wbbseonline.com") ||
      host.includes("jacstudy.com") ||
      host.includes("gsebstudy.com")
    );
  }

  const CURRENT_SITE = (() => {
    const host = window.location.hostname.toLowerCase();
    if (host.includes("supertutor.in")) return "supertutor";
    if (host.includes("embibe.com")) return "embibe";
    if (host.includes("miro.com")) return "miro";
    if (host.includes("selfstudys.com")) return "selfstudys";
    if (host.includes("scribd.com")) return "scribd";
    if (host.includes("notopedia.com")) return "notopedia";
    if (host.includes("edurev.in")) return "edurev";
    if (host.includes("solutiongyan.com")) return "solutiongyan";
    if (host.includes("learncbse.in")) return "learncbse";
    if (isPyqNetwork(host)) return "pyq_group";
    return "knowledgeboat";
  })();

  function getSuperTutorActiveTab() {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get("tab_name") || urlParams.get("tab") || "";
      if (tabParam) return tabParam.toLowerCase();

      const activeNavLink = document.querySelector(
        ".nav-tabs .nav-link.active, .nav-pills .nav-link.active, [role='tab'][aria-selected='true'], .nav-item.active a"
      );
      if (activeNavLink) {
        const text = (activeNavLink.textContent || "").trim().toLowerCase();
        if (text.includes("study") || text.includes("note")) return "study_notes";
        if (text.includes("summary")) return "summary";
        if (text.includes("flash")) return "flashcards";
        if (text.includes("practice") || text.includes("quiz")) return "practice";
      }
    } catch (e) {}
    return "";
  }

  // ─── State ──────────────────────────────────────────────────
  let basket = [];
  let autoCollectEnabled = true;
  let isAutoCycling = false;
  let lastCapturedKey = "";

  // ─── Selectors ──────────────────────────────────────────────
  const SELECTORS = {
    contentContainer: '.quiz-three-screen, .quiz-second-screen, .quiz-dashboard, .main-quiz-area, .ques-num, .question-ans-box, .question-area, .quiz-main-box, .document_scroller, .document_column, .document_page_list, .outer_page_container, .entry-content, .post-content, .td-post-content, main, #__next main, article, [role="main"], [class*="contentArea"], [class*="leftColumn"], [class*="questionContainer"], #content, .quiz-container, form[action*="quiz"], .ed_container, .qsn_no_cnt, .questionmaindata, #pdfContainer, .content_ib, .geem_details, .ques-list, form#quiz, .question-box, .mcq-test, .pdf-content, .PDFFlip, #PDFF, .test-container, .session-container, .mock-test-container, [class*="testSession"], [class*="TestSession"], [class*="test-screen"], [class*="testScreen"], .cbt-container, [class*="cbt-"], .custom-test, .customTest, [class*="customTest"], [class*="CustomTest"], [class*="takeTest"], [class*="TakeTest"], [class*="testTaker"], [class*="test-engine"], [class*="testEngine"], [class*="test-pane"], [class*="testPane"], [class*="questionPane"], [class*="question-pane"], [class*="exam-container"], .question-container, [class*="questionContainer"], [data-testid*="question-container"], [data-testid*="test-container"], #canvas-container, [data-testid*="canvas"], .board-container, [class*="boardWrapper"], [class*="canvasWrapper"], canvas',
    questionCard: '.question-area, [class*="question-area"], [class*="questionCard"], [class*="QuestionCard"], [class*="testQuestion"], [class*="quizQuestion"], .question-card, [data-testid="question"], [data-testid*="question-card"], [data-testid*="test-question"], [data-testid*="quiz-question"], [data-testid*="question-view"], [data-testid*="question-container"], [data-testid*="question-box"], [data-testid*="question-item"], [data-testid^="question-"]:not([data-testid*="text"]):not([data-testid*="content"]):not([data-testid*="header"]):not([data-testid*="number"]):not([data-testid*="title"]):not([data-testid*="option"]):not([data-testid*="choice"]):not([data-testid*="footer"]):not([data-testid*="palette"]):not([data-testid*="solution"]):not([data-testid*="explanation"]):not([data-testid*="nav"]), [class*="custom-question"], [class*="customQuestion"], [class*="test-question"], [class*="cbt-question"], .question-view, [class*="questionView"], [class*="QuestionView"], [class*="questionContainer"], [class*="QuestionContainer"], [class*="question-container"], [class*="question_container"], .MuiCard-root, [class*="MuiPaper-root"], [class*="solutionItem"], [class*="SolutionItem"], [class*="qaItem"], [class*="questionItem"], [class*="QuestionItem"], [class*="questionWrapper"], [class*="QuestionWrapper"], [class*="question-wrapper"], [class*="contentBlock"], [class*="solution-card"], [class*="exerciseQuestion"], .question, div.question, .quiz-question, .ed_question, div.ed_question, [class*="ed_question"], .questionBox, div.questionBox, [class*="questionBox"], [class*="question-box"], .case_study, .case-study, [class*="case-study"], [class*="case_study"], .ed_passage_box, .case_container, [class*="case_container"], .ed_sub_qsn, [class*="ed_sub_qsn"], .sub-question, .subQuestion, [class*="subQuestion"], [class*="sub-question"], [class*="sub_question"], .ib_page, section.ib_page, ul.ques-list > li, li[id^="question-"], .question-box li, .board-container [data-element-type="sticker"], .board-container [data-testid*="sticky"], .sticky-note, .canvas-sticky-note, [class*="sticky-note"], .board-container [data-element-type="card"], .board-container [data-testid*="card"], .board-container [data-element-type="shape"], .board-container [data-testid*="shape"], .board-container [data-element-type="text"], .board-container [data-testid*="text"], .board-container [data-element-type="frame"], .board-container [data-testid*="frame"], [class*="board-item"]',
    ignoreElements: '.page_blur_promo, .autogen_class_views_pdfs_page_blur_promo, .between_page_ads, .page_missing_explanation_inner, [class*="promo_button"], .page-blur-promo, aside, nav, header:not(.entry-header):not(.post-header), footer, aside[class*="sidebar"], div.sidebar, div#sidebar, [id*="sidebar"]:not(body), .sidebar-area, .widget-area, .sidebar-container, .secondary-sidebar, aside.sidebar, [class*="drawer"], [class*="Drawer"], [class*="bookmark"], [class*="Bookmark"], [class*="profile"], [class*="Profile"], [class*="userMenu"], [class*="navbar"], .site-header, #masthead, [role="banner"], .widget, .advertisement, [class*="ad-"], [id*="ad-"], .code-block, .comments-area, #comments, .qz_ind_sol_hdr, [class*="qz_ind_sol"], .qsn_no_cnt_btn, [class*="svbtnqz"], .breadcrumrightpartdiv, [class*="contantoptionfooterbuttons"], .svbtnqz_a, #myModalRegister, .header_area, .footer, .cde_share_bookma, #otBGOverlaySubMat, #otSubMatFormMain, #otSubMatFormSuccess, #myModal, .solution, .solution-content, .solution-login-overlay, .submit-btn, .submitTest, .loginForQuiz, .quizTime-banner, .modal-new',
    optionElements: '.card-radio-btn, .card-radio-group label, .mcq-options label, .card.card-body, [class*="MuiFormControlLabel"], [class*="option-card"], [class*="optionCard"], [class*="option-box"], [class*="optionBox"], [class*="option"]:not([class*="container"]):not([class*="wrapper"]):not([class*="list"]):not([class*="group"]):not([class*="grid"]):not([class*="Grid"]):not([class*="index"]):not([class*="Index"]):not([class*="label"]):not([class*="Label"]):not([class*="text"]):not([class*="Text"]):not([class*="title"]):not([class*="desc"]), [class*="Option"]:not([class*="Container"]):not([class*="Wrapper"]):not([class*="List"]):not([class*="Group"]):not([class*="Grid"]):not([class*="Index"]):not([class*="Label"]):not([class*="Text"]):not([class*="Title"]):not([class*="Desc"]), [class*="choice"], [class*="Choice"], [class*="choice-item"], [class*="choiceItem"], [class*="optionItem"], [class*="OptionItem"], [class*="option-item"], [class*="option_item"], [class*="test-option"], [class*="testOption"], [data-testid*="test-option"], [data-testid*="question-option"], [class*="answer-option"], [class*="answerOption"], [data-testid*="option"]:not([data-testid*="container"]):not([data-testid*="wrapper"]):not([data-testid*="list"]):not([data-testid*="group"]):not([data-testid*="grid"]), [data-testid*="choice"], .option-row, [class*="optionRow"], [role="radio"], label:has(input[type="radio"]), label:has(input[type="checkbox"]), .question label, .answerList li, ul.answerList li, [class*="answerList"] li, label.control--radio, .optionsList li, [class*="optionsList"] li, .qsn_options li, [class*="qsn_options"] li, [class*="ans_list"] li, [class*="option_list"] li, .form-group .form-check-label, .form-group label, .form-check-label',
    nextButton: '.yellow-btn-arrow.btn.next, .question-area .btn-box .yellow-btn-arrow, .yellow-btn-arrow.btn, .btn-box .next, a[href*="/solutions/"]:not([href*="prev"]), a:has(span:contains("Next")), [class*="nextButton"], [class*="nextLink"], a.next, button[data-testid*="save-next"], [data-testid*="next-button"], [data-testid*="next"], button[class*="saveAndNext"], button[class*="save-next"], [class*="saveNext"], [class*="btnSaveNext"], .save-next-btn, .btn-save-next, .next-btn, [class*="nextBtn"]',
    nextData: '#__NEXT_DATA__',
  };

  const supMap = {
    '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹',
    '+':'⁺','-':'⁻','=':'⁼','(':'⁽',')':'⁾',
    'a':'ᵃ','b':'ᵇ','c':'ᶜ','d':'ᵈ','e':'ᵉ','f':'ᶠ','g':'ᵍ','h':'ʰ','i':'ⁱ','j':'ʲ','k':'ᵏ','l':'ˡ','m':'ᵐ','n':'ⁿ','o':'ᵒ','p':'ᵖ','r':'ʳ','s':'ˢ','t':'ᵗ','u':'ᵘ','v':'ᵛ','w':'ʷ','x':'ˣ','y':'ʸ','z':'ᶻ',
    'A':'ᴬ','B':'ᴮ','D':'ᴰ','E':'ᴱ','G':'ᴳ','H':'ᴴ','I':'ᴵ','J':'ᴶ','K':'ᴷ','L':'ᴸ','M':'ᴹ','N':'ᴺ','O':'ᴼ','P':'ᴾ','R':'ᴿ','T':'ᵀ','U':'ᵁ','V':'ⱽ','W':'ᵂ'
  };
  const subMap = {
    '0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉',
    '+':'₊','-':'₋','=':'₌','(':'₍',')':'₎',
    'a':'ₐ','e':'ₑ','h':'ₕ','i':'ᵢ','j':'ⱼ','k':'ₖ','l':'ₗ','m':'ₘ','n':'ₙ','o':'ₒ','p':'ₚ','r':'ᵣ','s':'ₛ','t':'ₜ','u':'ᵤ','v':'ᵥ','x':'ₓ'
  };

  function extractBraces(str, startIdx) {
    if (str[startIdx] !== '{') return null;
    let depth = 0;
    for (let i = startIdx; i < str.length; i++) {
      if (str[i] === '{') depth++;
      else if (str[i] === '}') {
        depth--;
        if (depth === 0) {
          return { content: str.substring(startIdx + 1, i), endIdx: i };
        }
      }
    }
    return null;
  }

  function resolveFractions(str) {
    let s = str;
    let match;
    let count = 0;
    while ((match = /\\(?:d|c)?frac\s*\{/.exec(s)) !== null && count < 20) {
      count++;
      const startIdx = match.index;
      const brace1Start = s.indexOf('{', startIdx);
      const arg1 = extractBraces(s, brace1Start);
      if (!arg1) break;
      
      let brace2Start = -1;
      for (let i = arg1.endIdx + 1; i < s.length; i++) {
        if (s[i] === '{') { brace2Start = i; break; }
        else if (!/\s/.test(s[i])) break;
      }
      if (brace2Start === -1) break;
      const arg2 = extractBraces(s, brace2Start);
      if (!arg2) break;

      const num = cleanMathAndText(arg1.content);
      const den = cleanMathAndText(arg2.content);
      s = s.substring(0, startIdx) + `(${num} / ${den})` + s.substring(arg2.endIdx + 1);
    }
    s = s.replace(/\\(?:d|c)?frac\s*([a-zA-Z0-9])\s*([a-zA-Z0-9])/g, '($1 / $2)');
    return s;
  }

  /**
   * Convert LaTeX/KaTeX math equations and chemistry reactions into universal formatted Unicode
   */
  function cleanMathAndText(text) {
    if (!text) return "";
    let str = String(text);

    // 1. Line breaks & spacing macros
    str = str.replace(/\\\\(?:\[[^\]]*\])?/g, "\n");
    str = str.replace(/\\(newline|break)\b/g, "\n");
    str = str.replace(/\\quad\b|\\qquad\b/g, " ");
    str = str.replace(/\\[,;:! ]/g, " ");

    // 2. Unpack environments
    str = str.replace(/\\begin\{[^{}]+\}/g, "");
    str = str.replace(/\\end\{[^{}]+\}/g, "");
    str = str.replace(/&/g, " ");

    // 3. Resolve fractions (nested fractions supported)
    str = resolveFractions(str);

    // 4. Text macros unwrap: \text{...}, \mathrm{...}, \mathbf{...}, \ce{...}
    for (let i = 0; i < 4; i++) {
      str = str.replace(/\\(text|mathrm|mathbf|mathit|textbf|textrm|textit|ce)\s*\{([^{}]+)\}/g, "$2");
    }
    str = str.replace(/\\(text|mathrm|mathbf|mathit|textbf|textrm|textit|ce)\s+([a-zA-Z0-9]+)/g, "$2");

    // 5. Clean brackets
    str = str.replace(/\\left\s*\(/g, "(").replace(/\\right\s*\)/g, ")");
    str = str.replace(/\\left\s*\[/g, "[").replace(/\\right\s*\]/g, "]");
    str = str.replace(/\\left\s*\\\{/g, "{").replace(/\\right\s*\\\}/g, "}");
    str = str.replace(/\\left\s*\|/g, "|").replace(/\\right\s*\|/g, "|");

    // 6. Chemical Reaction Arrows & conditions
    str = str.replace(/\\xrightarrow\s*\[([^\]]*)\]\s*\{([^{}]*)\}/g, "—[$1, $2]→");
    str = str.replace(/\\xrightarrow\s*\{([^{}]*)\}/g, "—[$1]→");
    str = str.replace(/\\rightarrow\b|\\to\b/g, " → ");
    str = str.replace(/\\rightleftharpoons\b/g, " ⇌ ");
    str = str.replace(/\\uparrow\b/g, "↑");
    str = str.replace(/\\downarrow\b/g, "↓");

    // 7. Scientific & Mathematical Symbols
    const symbols = [
      [/\\propto\b/g, " ∝ "],
      [/\\times\b/g, " × "],
      [/\\div\b/g, " ÷ "],
      [/\\pm\b/g, " ± "],
      [/\\mp\b/g, " ∓ "],
      [/\\le(q)?\b/g, " ≤ "],
      [/\\ge(q)?\b/g, " ≥ "],
      [/\\neq\b|\\ne\b/g, " ≠ "],
      [/\\approx\b/g, " ≈ "],
      [/\\infty\b/g, "∞"],
      [/\\degree\b|\\circ\b/g, "°"],
      [/\\Delta\b/g, "Δ"],
      [/\\pi\b/g, "π"],
      [/\\theta\b/g, "θ"],
      [/\\lambda\b/g, "λ"],
      [/\\mu\b/g, "μ"],
      [/\\rho\b/g, "ρ"],
      [/\\sigma\b/g, "σ"],
      [/\\Omega\b/g, " Ω"],
      [/\\omega\b/g, "ω"],
      [/\\alpha\b/g, "α"],
      [/\\beta\b/g, "β"],
      [/\\gamma\b/g, "γ"],
      [/\\cdot\b/g, "·"]
    ];
    symbols.forEach(([regex, sym]) => { str = str.replace(regex, sym); });

    // 8. Square roots
    str = str.replace(/\\sqrt\s*\[([^{}]+)\]\s*\{([^{}]+)\}/g, "$1√($2)");
    str = str.replace(/\\sqrt\s*\{([^{}]+)\}/g, "√($1)");
    str = str.replace(/\\sqrt\s*([a-zA-Z0-9])/g, "√$1");

    // 9. Superscripts
    str = str.replace(/\^\{([0-9+\-=()nxi]+)\}/g, (_, chars) => chars.split('').map(c => supMap[c] || c).join(''));
    str = str.replace(/\^([0-9nxi])/g, (_, c) => supMap[c] || c);

    // 10. Subscripts
    str = str.replace(/_\{([0-9+\-=()a-z]+)\}/g, (_, chars) => chars.split('').map(c => subMap[c] || c).join(''));
    str = str.replace(/_([0-9])/g, (_, c) => subMap[c] || c);

    // 11. Physics variables with numbers: F1 -> F₁, F2 -> F₂, r1 -> r₁, r2 -> r₂
    str = str.replace(/\b([FfrvIImMNkTq])([1-9])\b/g, (_, v, d) => v + (subMap[d] || d));

    // 12. Chemistry compound formulas: H2O -> H₂O, CO2 -> CO₂, H2SO4 -> H₂SO₄, CaCO3 -> CaCO₃
    str = str.replace(/\b([A-Z][a-z]?)(\d+)\b/g, (_, elem, digits) => elem + digits.split('').map(d => subMap[d] || d).join(''));

    // 13. Strip leftover TeX noise
    str = str.replace(/\$+/g, "");
    str = str.replace(/\\([a-zA-Z]+)/g, "$1");
    str = str.replace(/[\{\}]/g, "");

    return str.split("\n").map(l => l.replace(/[ \t]+/g, " ").trim()).join("\n").trim();
  }

  /**
   * Pre-processes KaTeX, MathJax, and HTML math tags (sup/sub) to avoid duplication and format formulas
   */
  function transformMathElements(container) {
    if (!container) return;

    // HTML <sup> and <sub> tags (frequently used in ICSE / CBSE / PYQ Online math & physics quizzes)
    container.querySelectorAll('sup').forEach(el => {
      const text = el.textContent.trim();
      const mapped = text.split('').map(c => supMap[c] || c).join('');
      el.replaceWith(document.createTextNode(mapped));
    });
    container.querySelectorAll('sub').forEach(el => {
      const text = el.textContent.trim();
      const mapped = text.split('').map(c => subMap[c] || c).join('');
      el.replaceWith(document.createTextNode(mapped));
    });

    // KaTeX
    container.querySelectorAll('.katex').forEach(el => {
      const annotation = el.querySelector('annotation');
      let tex = "";
      if (annotation && annotation.textContent.trim()) {
        tex = annotation.textContent.trim();
      } else {
        const htmlSpan = el.querySelector('.katex-html');
        tex = htmlSpan ? (htmlSpan.innerText || htmlSpan.textContent) : (el.innerText || el.textContent);
      }
      const formatted = cleanMathAndText(tex);
      el.replaceWith(document.createTextNode(" " + formatted + " "));
    });

    // MathJax & MathML
    container.querySelectorAll('.MathJax, mjx-container, math, script[type*="math/tex"]').forEach(el => {
      const annotation = el.querySelector('annotation');
      let tex = "";
      if (annotation && annotation.textContent.trim()) {
        tex = annotation.textContent.trim();
      } else {
        tex = el.getAttribute('data-latex') || el.getAttribute('aria-label') || el.innerText || el.textContent;
      }
      const formatted = cleanMathAndText(tex);
      el.replaceWith(document.createTextNode(" " + formatted + " "));
    });
  }

  /**
   * Strip solution and explanation blocks from question statements
   */
  function stripSolutionAndReason(text) {
    if (!text) return "";
    let s = String(text);
    // Strip Answer / Solution / Explanation / Reason blocks while preserving question content
    s = s.replace(/\s*(?:\b(?:Answer|Ans|Solution|Sol|Explanation)\s*[:.—-]|Reason\s*[—–-]|Correct\s*(?:Option|Answer)\s*[:.—-]).*$/is, "");
    // Also strip standalone Solution or Explanation headers at boundary
    s = s.replace(/\n\s*(?:Solution|Explanation|Answer)\b.*$/is, "");
    return s.trim();
  }

  /**
   * Strip timers, score counters, live countdowns, and marks badges from text
   */
  function cleanExtractedText(raw) {
    if (!raw) return "";
    let str = String(raw);
    // Strip timers (e.g. 00:01, 12:34:56)
    str = str.replace(/[•\s]*\d{1,2}:\d{2}(:\d{2})?[•\s]*/g, " ");
    // Strip score counters (e.g. 0/1, 0/, 1/1)
    str = str.replace(/^[•\s|]*\d+\s*\/\s*\d+[•\s|]*/g, " ");
    str = str.replace(/^[•\s|]*\d+\s*\/[•\s|]*/g, " ");
    // Strip marks badge (e.g. •1 Mark•, 2 Marks)
    str = str.replace(/[•\s]*\d+\s*Marks?[•\s]*/gi, " ");
    // Strip leading pipes, bullets, dashes
    str = str.replace(/^[•|\s-]+/g, " ");
    // Clean LaTeX & math
    str = cleanMathAndText(str);
    return str.trim();
  }

  /**
   * Compute a normalized fingerprint from question text (ignoring timers & symbols)
   */
  function getNormalizedKey(body, qNum = "", options = []) {
    if (!body) return "";
    const clean = body.toLowerCase().replace(/[^a-z0-9]/g, "");
    const prefix = clean.substring(0, 80);
    const tail = clean.length > 80 ? clean.substring(clean.length - 40) : "";
    const numPart = qNum ? `_q${qNum}` : "";
    const optPart = (options && options.length > 0)
      ? `_opt${options[0].toLowerCase().replace(/[^a-z0-9]/g, "").substring(0, 15)}`
      : "";
    return `${prefix}_${tail}${numPart}${optPart}`;
  }

  function isQuestionTypeLabel(text) {
    if (!text) return false;
    const clean = text.trim();
    return /^(?:Subjective(?:\s*Answer)?|Fill\s*in\s*(?:The|the)?\s*Blanks?|Single\s*Choice(?:\s*Question)?|Multiple\s*Choice(?:\s*Question)?|MCQ|Numerical(?:\s*(?:Value|Answer|Question))?|Matrix\s*Match|Assertion\s*(?:and|&)?\s*Reason(?:ing)?|True\s*(?:or|\/)\s*False|Integer\s*Type|Comprehension(?:\s*Type)?)$/i.test(clean);
  }

  /**
   * Validate if an extracted item is a genuine question
   */
  function isValidQuestion(q) {
    if (!q) return false;
    // Allow study notes and key concept summaries
    if (q.category === "note") {
      if (q.hasImage && (q.imageUrl || q.imageData)) return true;
      return !!((q.body && q.body.trim().length >= 8) || (q.title && q.title.trim().length >= 5));
    }
    // Allow image questions (diagrams, cropped scans, Notopedia/PDF pages)
    if (q.hasImage && (q.imageUrl || q.imageData)) return true;
    if (!q.body) return false;
    const body = q.body.trim();

    // Reject pure question type labels mistakenly treated as question statements
    if (isQuestionTypeLabel(body)) return false;

    const clean = body.toLowerCase().replace(/[^a-z0-9]/g, "");

    // Must contain at least 15 characters of real question text, OR at least 6 characters if options or math are present
    const hasMathOrOptions = (q.options && q.options.length >= 2) || /[²³⁰⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉√±×÷≠≤≥∞πθαβγλμΩ⇌→]/.test(body) || /[a-z0-9]\s*=\s*[a-z0-9]/i.test(body);
    const minLength = hasMathOrOptions ? 6 : 15;
    if (clean.length < minLength) return false;

    // Reject pure metadata pills like "Q1(xv) 1 Mark"
    if (/^q\d+(\([a-z0-9]+\))?mark\d*$/i.test(clean)) return false;

    // Reject navigation cards, user bookmarks, profiles, sidebar items
    if (/bookmarks|my bookmarks|profile|account|logout|dashboard|navigation|sidebar|user menu|course list|download app/i.test(body)) {
      return false;
    }

    // Reject if it contains user info like "|My BookmarksMManish Bha9th ICSE"
    if (/my\s*bookmark/i.test(body) || /manish\s*bha/i.test(body)) {
      return false;
    }

    return true;
  }

  /**
   * Extract image / diagram from question card and cache as Base64 Data URL
   */
  function extractImageFromCard(card) {
    const imgs = Array.from(card.querySelectorAll("img"));
    for (const img of imgs) {
      let src = img.getAttribute("data-src") || img.getAttribute("data-lazy-src") || img.getAttribute("data-actualsrc") || img.getAttribute("data-original") || img.src || "";
      if ((!src || src.startsWith("data:image/gif") || src.startsWith("data:image/svg")) && img.getAttribute("srcset")) {
        const firstSrc = img.getAttribute("srcset").split(",")[0].trim().split(" ")[0];
        if (firstSrc) src = firstSrc;
      }
      const cls = ((img.className || "") + " " + (img.alt || "")).toLowerCase();

      // Exclude avatars, navigation icons, UI logos, stars, badges
      if (/avatar|icon|logo|badge|star|arrow|chevron|bookmark|user|profile/i.test(cls) ||
          /avatar|icon|logo|star|badge/i.test(src)) {
        continue;
      }
      if (src.endsWith(".svg") && !src.includes("diagram") && !src.includes("figure") && !src.includes("formula")) {
        continue;
      }

      // Check for valid image
      let resolvedUrl = src;
      try {
        resolvedUrl = new URL(src, window.location.href).href;
      } catch (e) {}

      // Try capturing base64 from rendered canvas
      let dataUrl = null;
      try {
        if (img.naturalWidth > 10 && img.naturalHeight > 10) {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0);
          dataUrl = canvas.toDataURL("image/png");
        }
      } catch (e) {}

      return {
        hasImage: true,
        imageUrl: resolvedUrl,
        imageData: dataUrl
      };
    }

    return { hasImage: false, imageUrl: null, imageData: null };
  }

  /**
   * Extract visible, deduplicated options from a question card
   */
  function extractOptionsFromCard(card) {
    const rawEls = Array.from(card.querySelectorAll(SELECTORS.optionElements));
    card.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach(inp => {
      const lbl = inp.closest("label") || inp.parentElement;
      if (lbl && !rawEls.includes(lbl)) rawEls.push(lbl);
    });

    // 1. Filter visible elements only (eliminates hidden responsive/mobile duplicate trees)
    let visibleEls = rawEls.filter(el => {
      return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
    });
    if (visibleEls.length === 0 && rawEls.length > 0) {
      visibleEls = rawEls.filter(el => !el.classList.contains("hidden") && el.style?.display !== "none");
    }

    // 2. Remove multi-option container elements (grids, wrappers, groups containing 2+ other option items)
    const singleOptionCandidateEls = visibleEls.filter(el => {
      const childMatches = visibleEls.filter(other => other !== el && el.contains(other));
      return childMatches.length < 2;
    });

    // 3. Remove child option elements if parent is already an individual option item
    const topOptionEls = singleOptionCandidateEls.filter(el => !singleOptionCandidateEls.some(other => other !== el && other.contains(el)));

    const options = [];
    const seenTexts = new Set();
    const letters = ["a", "b", "c", "d", "e", "f"];

    topOptionEls.forEach(el => {
      const optClone = el.cloneNode(true);
      optClone.querySelectorAll(".optionIndex, [class*='optionIndex'], .option-index, .option-label, [class*='optionLabel'], [class*='option_label'], input[type='radio'], input[type='checkbox']").forEach(oi => oi.remove());
      transformMathElements(optClone);

      // Direct text extraction if .content_head or option-text container is present (SuperTutor, Embibe, styled radio cards)
      const contentHead = optClone.querySelector(".content_head, [class*='content_head'], .option-text, [class*='optionText'], [class*='option-text'], [class*='option_text']");
      let rawText = contentHead ? (contentHead.innerText || contentHead.textContent || "") : (optClone.innerText || optClone.textContent || "");
      let optText = cleanExtractedText(rawText);

      // Strip any option prefix: (a), (1), a), 1), A., a., (A), (7), etc. without breaking decimal numbers like 0.05
      optText = optText.replace(/^\([a-zA-Z0-9]{1,3}\)\s*/, "");
      optText = optText.replace(/^\([a-zA-Z0-9]{1,3}\)\s*/, "");
      optText = optText.replace(/^[a-zA-Z][).:]\s+/, "");
      optText = optText.replace(/^\d{1,2}[):]\s+/, "");
      optText = optText.replace(/^\d{1,2}\.\s+(?!\d)/, "");
      optText = optText.trim();

      // Normalize option text for deduplication: preserve numbers, signs (+/-), and mapped sub/superscripts
      const norm = optText.toLowerCase()
        .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, c => ({'⁰':'0','¹':'1','²':'2','³':'3','⁴':'4','⁵':'5','⁶':'6','⁷':'7','⁸':'8','⁹':'9'}[c] || c))
        .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, c => ({'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9'}[c] || c))
        .replace(/[^a-z0-9+\-/\\]/g, "");
      if (norm.length > 0 && !seenTexts.has(norm) && options.length < 5) {
        seenTexts.add(norm);
        options.push(`(${letters[options.length] || "a"}) ${optText}`);
      }
    });

    return options;
  }

  const CASE_PASSAGE_SELECTORS = [
    '.directionText', '.direction_text', '.directionBox', '.direction-box', '[class*="directionText"]', '[class*="direction_text"]',
    '.case_study_text', '.case_study', '.case-study', '[class*="case_study"]', '[class*="case-study"]',
    '.caseText', '[class*="caseText"]', '.case_box', '[class*="case_box"]',
    '.passageText', '[class*="passageText"]', '.passage_text', '[class*="passage_text"]',
    '.passageContainer', '[class*="passageContainer"]', '.passage-box', '[class*="passage-box"]',
    '.ed_passage', '[class*="ed_passage"]', '.qsn_passage', '[class*="qsn_passage"]',
    '.common_data_text', '.paragraph_text', '.comprehension_text', '.reading-passage'
  ].join(', ');

  const CASE_PASSAGE_REGEX = /case\s*study|case\s*based|read\s+the\s+(?:following|given|above)?\s*(?:passage|text|case|paragraph|information|data|source)|read\s+the\s+source\s+below|based\s+on\s+the\s+(?:following|above|given)\s+(?:passage|case|text|information|paragraph|source)|answer\s+the\s+questions\s+that\s+follow|direction(?:s)?\s*:|common\s+data\s+for\s+questions/i;

  /**
   * Find and extract case study / passage text and diagram associated with a card
   */
  function getPassageForCard(card) {
    if (!card) return null;

    const extractPassageData = (el) => {
      if (!el) return null;
      const clone = el.cloneNode(true);
      clone.querySelectorAll('button, svg, [class*="badge"], [class*="chip"], .marks, [class*="timer"], [class*="solution"], [class*="Solution"]').forEach(x => x.remove());
      // Remove any embedded question bodies or options if they were nested inside
      clone.querySelectorAll('.questionBtext, [class*="questionBtext"], ' + SELECTORS.optionElements).forEach(x => x.remove());
      transformMathElements(clone);
      const text = cleanExtractedText(clone.innerText || clone.textContent || "");
      if (text.length < 10) return null;
      const imgInfo = extractImageFromCard(el);
      return { text, element: el, imgInfo };
    };

    // 1. Check if card itself contains an internal passage element
    const internalPassage = card.querySelector(CASE_PASSAGE_SELECTORS);
    if (internalPassage) {
      const data = extractPassageData(internalPassage);
      if (data) return data;
    }

    // 2. Check preceding siblings of the card
    let sibling = card.previousElementSibling;
    let steps = 0;
    while (sibling && steps < 10) {
      const matchEl = (sibling.matches && sibling.matches(CASE_PASSAGE_SELECTORS)) ? sibling : sibling.querySelector?.(CASE_PASSAGE_SELECTORS);
      if (matchEl) {
        const data = extractPassageData(matchEl);
        if (data) return data;
      }
      if (sibling.textContent && CASE_PASSAGE_REGEX.test(sibling.textContent)) {
        if (!sibling.querySelector(SELECTORS.optionElements)) {
          const data = extractPassageData(sibling);
          if (data) return data;
        }
      }
      // If we encounter a section boundary or non-case heading, stop looking back
      if (/^h[1-3]$/i.test(sibling.tagName) || sibling.classList?.contains("section-title")) {
        const headingText = (sibling.textContent || "").toLowerCase();
        if (!headingText.includes("case") && !headingText.includes("passage") && !headingText.includes("comprehension") && !headingText.includes("section e")) {
          break;
        }
      }
      sibling = sibling.previousElementSibling;
      steps++;
    }

    // 3. Check parent's preceding siblings (e.g. passage is before a questions list wrapper)
    let parent = card.parentElement;
    let pLevels = 0;
    while (parent && parent !== document.body && pLevels < 3) {
      let pSibling = parent.previousElementSibling;
      let pSteps = 0;
      while (pSibling && pSteps < 5) {
        const matchEl = (pSibling.matches && pSibling.matches(CASE_PASSAGE_SELECTORS)) ? pSibling : pSibling.querySelector?.(CASE_PASSAGE_SELECTORS);
        if (matchEl) {
          const data = extractPassageData(matchEl);
          if (data) return data;
        }
        if (pSibling.textContent && CASE_PASSAGE_REGEX.test(pSibling.textContent)) {
          if (!pSibling.querySelector(SELECTORS.optionElements)) {
            const data = extractPassageData(pSibling);
            if (data) return data;
          }
        }
        pSibling = pSibling.previousElementSibling;
        pSteps++;
      }
      parent = parent.parentElement;
      pLevels++;
    }

    return null;
  }

  /**
   * Filter and resolve question cards, properly decomposing multi-question group/case wrappers
   */
  function resolveTopQuestionCards(validCards) {
    if (!validCards || validCards.length === 0) return [];

    // Group containers (e.g. Case Study containers) contain 2 or more distinct question cards
    const isGroupContainer = (card) => {
      const childCount = validCards.filter(other => other !== card && card.contains(other)).length;
      return childCount >= 2;
    };

    // Filter out group containers so their child questions can be processed individually
    const nonGroupCards = validCards.filter(card => !isGroupContainer(card));

    // For single-wrapper nestings (e.g., wrapper containing exactly 1 card),
    // keep the outermost non-group container so options, badges, and full context are preserved
    const resolved = nonGroupCards.filter(c => !nonGroupCards.some(other => other !== c && other.contains(c)));

    return resolved.length > 0 ? resolved : validCards;
  }

  /**
   * Detect category (MCQ, VSA, SA, LA, CASE) from preceding page headings or card markers
   */
  function detectQuestionCategory(card) {
    let curr = card;
    while (curr && curr !== document.body) {
      let prev = curr.previousElementSibling;
      while (prev) {
        if (/^h[1-6]$/i.test(prev.tagName) || (prev.classList && prev.classList.contains("section-title")) || prev.getAttribute("role") === "heading" || (prev.classList && (prev.classList.contains("heading") || prev.classList.contains("directionText") || prev.classList.contains("case_study") || prev.classList.contains("passageContainer") || prev.classList.contains("direction_text")))) {
          const text = (prev.textContent || "").trim().toLowerCase();
          if (text.includes("multiple choice") || text.includes("mcq")) return "mcq";
          if (text.includes("very short")) return "vsa";
          if (text.includes("short answer")) return "sa";
          if (text.includes("long answer")) return "la";
          if (text.includes("case") || text.includes("passage") || text.includes("comprehension") || text.includes("section e") || text.includes("value") || text.includes("structured")) return "case";
        }
        prev = prev.previousElementSibling;
      }
      curr = curr.parentElement;
    }

    const cardText = (card.innerText || card.textContent || "").toLowerCase();
    if (
      cardText.includes("case study") ||
      cardText.includes("case based") ||
      cardText.includes("case-based") ||
      cardText.includes("passage based") ||
      cardText.includes("passage-based") ||
      cardText.includes("read the source") ||
      cardText.includes("read the following source") ||
      cardText.includes("read the following passage") ||
      cardText.includes("read the given passage") ||
      cardText.includes("read the following text") ||
      cardText.includes("read the given text") ||
      cardText.includes("value based") ||
      cardText.includes("value-based") ||
      cardText.includes("structured question") ||
      cardText.includes("based on the following paragraph") ||
      cardText.includes("common data for question") ||
      /read\s+the\s+(?:following|given|above)?\s*(?:passage|text|case|paragraph|source)/i.test(cardText) ||
      /answer\s+the\s+questions\s+that\s+follow/i.test(cardText)
    ) {
      return "case";
    }

    if (card.querySelector && card.querySelector(CASE_PASSAGE_SELECTORS)) {
      return "case";
    }

    if (cardText.includes("multiple choice") || cardText.includes("mcq")) return "mcq";
    if (cardText.includes("very short")) return "vsa";
    if (cardText.includes("short answer")) return "sa";
    if (cardText.includes("long answer")) return "la";

    return null;
  }

  /**
   * Parse question components (number, marks, body, options, images, category) from card
   */
  function parseCardElement(card) {
    // Special handling for Notopedia document / PDF pages (.ib_page)
    if ((card.classList && card.classList.contains("ib_page")) || (card.tagName === "SECTION" && card.querySelector(".lazy-img, img"))) {
      const img = card.querySelector("img");
      const src = img?.getAttribute("data-src") || img?.getAttribute("src") || "";
      if (src && !src.includes("placeholder")) {
        const pageId = card.id || "";
        const pageNum = pageId ? (parseInt(pageId) + 1) : (basket.length + 1);
        return {
          id: `np-page-${card.id || pageNum}`,
          number: String(pageNum),
          marks: 1,
          category: "sa",
          body: `Question Paper Page ${pageNum}`,
          text: `Question Paper Page ${pageNum}`,
          options: [],
          hasImage: true,
          imageUrl: src,
          imageData: null
        };
      }
    }

    // 1. Extract image
    let imgInfo = extractImageFromCard(card);

    // 1b. Check for Case-Study / Passage container (internal or preceding sibling)
    const passage = getPassageForCard(card);
    if (!imgInfo.hasImage && passage && passage.imgInfo && passage.imgInfo.hasImage) {
      imgInfo = passage.imgInfo;
    }

    // 2. Extract options
    let options = extractOptionsFromCard(card);

    // 3. Clone card to extract pure body without options, solutions, timer chips
    const clone = card.cloneNode(true);
    
    // Remove solution / explanation / reason blocks (without removing elements containing the question statement)
    clone.querySelectorAll('[class*="solution"], [class*="Solution"], [class*="explanation"], [class*="Explanation"], [class*="reason"], [class*="Reason"], [class*="answer-box"], [class*="answerBox"], [class*="correctAnswer"], [class*="correct-answer"], [class*="hint"], [class*="Hint"], [data-testid*="solution"], [data-testid*="answer"], .qz_ind_sol_hdr, [class*="qz_ind_sol"], .qsn_no_cnt_btn, [class*="svbtnqz"], .questionStext, [class*="questionStext"]').forEach(el => {
      if (el.matches && el.matches('[class*="questionText"], [class*="question-text"], [class*="questionContent"], [class*="question-content"], [class*="questionStatement"], [class*="question_statement"], [data-testid*="question-text"], [data-testid*="question-content"], .solution-question-text, [class*="solution-question"], [class*="solutionQuestion"]')) {
        return;
      }
      if (el.querySelector && el.querySelector('[class*="questionText"], [class*="question-text"], [class*="questionContent"], [class*="question-content"], [class*="questionStatement"], [class*="question_statement"], [data-testid*="question-text"], [data-testid*="question-content"], .solution-question-text, [class*="solution-question"], [class*="solutionQuestion"]')) {
        return;
      }
      el.remove();
    });
    
    // Remove options from clone
    clone.querySelectorAll(SELECTORS.optionElements).forEach(el => el.remove());
    clone.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach(r => {
      const lbl = r.closest("label") || r.parentElement;
      if (lbl && clone.contains(lbl)) lbl.remove();
      else if (clone.contains(r)) r.remove();
    });
    clone.querySelectorAll('hr').forEach(el => el.remove());

    // Remove buttons, badges, timer pills, icons, images, question numbers, and question type headers
    clone.querySelectorAll('button, .que-num, .ques-num, .question-count, [class*="que-num"], [class*="ques-num"], [class*="chip"], [class*="badge"], [class*="timer"], [class*="clock"], [class*="time"], svg, img, [class*="question-type"], [class*="questionType"], [class*="q-type"], [class*="qType"], [class*="question_type"], [class*="type-badge"], [class*="typeBadge"], [class*="question-title"], [class*="questionTitle"], [class*="type-tag"], [class*="typeTag"], [class*="status-badge"], [class*="statusBadge"]').forEach(el => {
      if (el.tagName === 'BUTTON' || el.tagName === 'SVG' || el.tagName === 'IMG' || isQuestionTypeLabel(el.textContent) || /chip|badge|timer|clock|time|que-num|ques-num|status/i.test(el.className || '')) {
        el.remove();
      }
    });

    // Pre-process KaTeX, MathJax, MathML before innerText to eliminate duplicate representations
    transformMathElements(clone);

    let rawBody = clone.innerText || clone.textContent || "";
    let cleanBody = cleanExtractedText(rawBody);

    // EduRev direct question text container support (e.g. .questionBtext)
    const edurevTextEl = card.querySelector(".questionBtext, [class*='questionBtext']");
    if (edurevTextEl) {
      const qb = edurevTextEl.cloneNode(true);
      transformMathElements(qb);
      const edurevClean = cleanExtractedText(qb.innerText || qb.textContent || "");
      if (edurevClean.length > 5) cleanBody = edurevClean;
    }

    // SelfStudys direct question text container (.solQuesDiv or .qhscrol)
    const ssTextEl = card.querySelector(".solQuesDiv, [class*='solQuesDiv']");
    if (ssTextEl) {
      const qb = ssTextEl.cloneNode(true);
      transformMathElements(qb);
      const ssClean = cleanExtractedText(qb.innerText || qb.textContent || "");
      if (ssClean.length > 5) cleanBody = ssClean;
    } else if (card.id?.startsWith("question-") || card.closest?.("ul.ques-list")) {
      const qh = card.querySelector(".qhscrol");
      if (qh) {
        const qb = qh.cloneNode(true);
        qb.querySelectorAll(SELECTORS.optionElements).forEach(el => el.remove());
        transformMathElements(qb);
        const ssClean = cleanExtractedText(qb.innerText || qb.textContent || "");
        if (ssClean.length > 5) cleanBody = ssClean;
      }
    }

    // SuperTutor direct question text container (.que, .question-formatted)
    const stTextEl = card.querySelector(".question-area .que, .que:not(.que-num):not([class*='que-num']), .question-formatted");
    if (stTextEl) {
      const qb = stTextEl.cloneNode(true);
      qb.querySelectorAll(SELECTORS.optionElements).forEach(el => el.remove());
      qb.querySelectorAll('button, .multi-correct, [class*="multi-correct"], [class*="badge"], [class*="timer"], [class*="clock"], svg, img').forEach(el => el.remove());
      transformMathElements(qb);
      const stClean = cleanExtractedText(qb.innerText || qb.textContent || "");
      if (stClean.length > 5) cleanBody = stClean;
    }

    // Embibe direct question text container
    const ebTextEl = card.querySelector(
      '.question-text, [class*="questionText"], [class*="question-text"], [class*="questionContent"], [class*="question-content"], [class*="questionStatement"], [class*="question_statement"], [data-testid*="question-text"], [data-testid*="question-content"], .solution-question-text, [class*="solution-question"], [class*="solutionQuestion"], .question_desc, [class*="questionDesc"], .question-body, [class*="questionBody"], [class*="question-body"], .question-details, [class*="questionDetails"], [data-testid*="question-description"], [class*="question-desc"], [class*="test-question-body"], [class*="testQuestionBody"]'
    );
    if (ebTextEl) {
      const qb = ebTextEl.cloneNode(true);
      qb.querySelectorAll(SELECTORS.optionElements).forEach(el => el.remove());
      qb.querySelectorAll('button, .multi-correct, [class*="multi-correct"], [class*="badge"], [class*="timer"], [class*="clock"], svg, img, [class*="question-type"], [class*="questionType"], [class*="question-title"], [class*="questionTitle"]').forEach(el => el.remove());
      transformMathElements(qb);
      const ebClean = cleanExtractedText(qb.innerText || qb.textContent || "");
      if (ebClean.length > 5 && !isQuestionTypeLabel(ebClean)) cleanBody = ebClean;
    }

    // Strip inline Solution / Explanation / Reason blocks from question statement
    cleanBody = stripSolutionAndReason(cleanBody);

    // Fallback parser if no options detected via DOM
    if (options.length === 0) {
      const isSubjectiveMarks = (card.innerText || "").match(/([3-9]|\d{2,})\s*Marks?/i);
      if (!isSubjectiveMarks) {
        const parsed = parseRawTextFallback(card.innerText || card.textContent || "");
        if (parsed.options.length > 0) {
          options = parsed.options;
          cleanBody = parsed.body;
        }
      }
    }

    // Strip score counters (e.g. 0/1 or 0/) and pipes
    cleanBody = cleanBody.replace(/^(\d+\s*\/\s*\d+|\d+\s*\/|\|\s*)+/i, "").trim();
    // Strip leading question number from cleanBody (e.g. "Q. 1", "Question 1:", "1. ", "1)")
    cleanBody = cleanBody.replace(/^(?:(?:Q\.?\s*|Question\s*)|\b)(\d+(?:\([a-zA-Z0-9]+\))?)[.:•\s]+/i, "").trim();
    cleanBody = cleanBody.replace(/^(\d+\s*\/\s*\d+|\d+\s*\/|\|\s*)+/i, "").trim();
    // Strip leading question type labels (e.g. "Subjective Answer", "Fill in The Blanks", "MCQ")
    cleanBody = cleanBody.replace(/^(?:Subjective(?:\s*Answer)?|Fill\s*in\s*(?:The|the)?\s*Blanks?|Single\s*Choice(?:\s*Question)?|Multiple\s*Choice(?:\s*Question)?|MCQ|Numerical(?:\s*(?:Value|Answer|Question))?|Matrix\s*Match|Assertion\s*(?:and|&)?\s*Reason(?:ing)?|True\s*(?:or|\/)\s*False|Integer\s*Type|Comprehension(?:\s*Type)?)[.:•\s\n-]+/i, "").trim();

    // If options exist, make sure cleanBody does not end with option texts
    if (options.length > 0) {
      const firstOptPure = options[0].replace(/^\([a-z]\)\s*/i, "").trim();
      const optIdx = cleanBody.indexOf(firstOptPure);
      if (optIdx > 15) {
        cleanBody = cleanBody.substring(0, optIdx).trim();
      }
    }

    // Ensure Assertion and Reason are cleanly separated
    cleanBody = cleanBody.replace(/Assertion\s*\(A\)\s*:/i, "Assertion (A): ");
    cleanBody = cleanBody.replace(/(?<!\n)\s*Reason\s*\(R\)\s*:/i, "\nReason (R): ");

    // Ensure Case Study passage is prepended to question statement if present
    if (passage && passage.text) {
      const normPassage = passage.text.toLowerCase().replace(/[^a-z0-9]/g, "").substring(0, 30);
      const normBody = cleanBody.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (normPassage.length > 0 && !normBody.includes(normPassage)) {
        cleanBody = `${passage.text}\n\n${cleanBody}`;
      }
    }

    // Extract Question Number
    let qNum = null;
    const ssQuesNoEl = card.querySelector(".ques-no h6, [class*='ques-no'] h6");
    if (ssQuesNoEl) {
      const qnMatch = ssQuesNoEl.textContent.match(/(\d+)/);
      if (qnMatch) qNum = qnMatch[1];
    }
    const stQuesNoEl = card.querySelector(".que-num, .ques-num, .question-count, [class*='que-num'], [class*='ques-num']");
    if (stQuesNoEl) {
      const qnMatch = stQuesNoEl.textContent.match(/(\d+)/);
      if (qnMatch) qNum = qnMatch[1];
    }
    const ebQuesNoEl = card.querySelector(".question-number, [class*='questionNumber'], [class*='question-number'], [data-testid*='question-number'], .q-number, [class*='qNumber'], .ques_no, [class*='ques_no'], .q-no, .qno, [class*='qNo'], [class*='quesNum'], [data-testid*='q-number'], .question_num, [class*='question_num']");
    if (ebQuesNoEl) {
      const qnMatch = ebQuesNoEl.textContent.match(/(\d+)/);
      if (qnMatch) qNum = qnMatch[1];
    }

    if (!qNum) {
      const qbEl = card.querySelector(".questionBtext, [class*='questionBtext'], .solQuesDiv, [class*='solQuesDiv'], .que");
      if (qbEl) {
        const qbText = (qbEl.innerText || qbEl.textContent || "").trim();
        const numMatch = qbText.match(/^(?:(?:Q\.?\s*|Question\s*)|\b)(\d+(?:\([a-zA-Z0-9]+\))?)[.:•\s]+/i);
        if (numMatch) qNum = numMatch[1];
      }
    }

    if (!qNum) {
      const rawCardText = (card.innerText || card.textContent || "").trim();
      const numMatch = rawCardText.match(/(?:Q\.?\s*|Question\s*)(\d+(?:\([a-zA-Z0-9]+\))?)/i) ||
                       rawCardText.match(/^(\d+(?:\([a-zA-Z0-9]+\))?)[.:•\s]/);
      if (numMatch) {
        qNum = numMatch[1];
      } else {
        qNum = String(basket.length + 1);
      }
    }

    // Extract Marks
    let marks = 1;
    const ssMarksEl = card.querySelector(".ques-no span, [class*='ques-no'] span, .marks, [class*='marks-value'], [class*='marksBadge'], [class*='marks']");
    if (ssMarksEl) {
      const smm = ssMarksEl.textContent.match(/([+-]?\d+)\s*[\/,-]\s*-?\d+/) ||
                  ssMarksEl.textContent.match(/([+-]?\d+)\s*Marks?/i) ||
                  ssMarksEl.textContent.match(/\+?(\d+)/);
      if (smm) marks = parseInt(smm[1]);
    } else {
      const marksMatch = (card.innerText || card.textContent || "").match(/(\d+)\s*Marks?/i) ||
                         (card.innerText || card.textContent || "").match(/\+?(\d+)\s*,\s*-?\d+/);
      if (marksMatch) {
        marks = parseInt(marksMatch[1]);
      } else if (options.length === 0) {
        marks = 2; // Default for non-MCQ
      }
    }

    // Detect Category
    let category = detectQuestionCategory(card);
    if (!category && passage) {
      category = "case";
    }
    if (!category) {
      if (options.length >= 2) {
        category = "mcq";
      } else if (marks === 1) {
        category = "vsa";
      } else if (marks === 2 || marks === 3) {
        category = "sa";
      } else if (marks >= 4) {
        category = "la";
      } else {
        category = "sa";
      }
    } else if (category === "case") {
      if (marks <= 2 && options.length === 0) marks = 4;
    }

    return {
      id: getNormalizedKey(cleanBody, qNum, options),
      number: qNum,
      marks: marks,
      category: category,
      body: cleanBody,
      text: cleanBody, // For backward compatibility
      options: options,
      hasImage: imgInfo.hasImage,
      imageUrl: imgInfo.imageUrl,
      imageData: imgInfo.imageData
    };
  }

  /**
   * Fallback text parser when DOM elements are flattened
   */
  function parseRawTextFallback(raw) {
    let text = cleanExtractedText(raw);

    let numMatch = text.match(/(?:Q\.?\s*|Question\s*)(\d+(?:\([a-zA-Z0-9]+\))?)/i);
    let qNum = numMatch ? numMatch[1] : String(basket.length + 1);
    text = text.replace(/^(?:Q\.?\s*|Question\s*)(\d+(?:\([a-zA-Z0-9]+\))?)[.:•\s]*/i, "").trim();

    let marks = 1;
    let marksMatch = raw.match(/(\d+)\s*Marks?/i);
    if (marksMatch) marks = parseInt(marksMatch[1]);

    text = text.replace(/Assertion\s*\(A\)\s*:/i, "Assertion (A): ");
    text = text.replace(/(?<!\n)\s*Reason\s*\(R\)\s*:/i, "\nReason (R): ");

    let body = text;
    let options = [];
    const seenTexts = new Set();
    const letters = ["a", "b", "c", "d", "e"];

    // Check standard (A)... (B)...
    const optRegex = /(?:\(|^|\s)([A-Da-d])\)\s*([^(]+)/g;
    const matches = [...text.matchAll(optRegex)];
    if (matches.length >= 2) {
      // Disqualify if candidates are sub-question prompts (e.g. "(a) What is...", "(b) Write...")
      const isQuestionPrompt = matches.some(m => /\?/.test(m[2]) || /^(?:what|why|how|explain|state|write|calculate|define|name|identify|give|show|derive)\b/i.test(m[2].trim()));
      const firstIdx = text.search(/(?:\(|^|\s)[A-Da-d]\)/);
      if (firstIdx > 0 && !isQuestionPrompt) {
        body = text.substring(0, firstIdx).trim();
        matches.forEach(m => {
          const cleanOpt = cleanExtractedText(m[2]);
          const norm = cleanOpt.toLowerCase().replace(/[^a-z0-9]/g, "");
          if (norm.length > 0 && !seenTexts.has(norm) && options.length < 5) {
            seenTexts.add(norm);
            options.push(`(${letters[options.length] || "a"}) ${cleanOpt}`);
          }
        });
      }
    } else {
      // Check Assertion & Reason standard options
      const arPatterns = [
        /Both A and R are true and R is the correct explanation of A[.]?/i,
        /Both A and R are true but R is not the correct explanation of A[.]?/i,
        /A is true but R is false[.]?/i,
        /A is false but R is true[.]?/i
      ];
      let found = [];
      arPatterns.forEach(pat => {
        const m = text.match(pat);
        if (m) found.push({ text: m[0], index: m.index });
      });
      if (found.length >= 2) {
        found.sort((a, b) => a.index - b.index);
        body = text.substring(0, found[0].index).trim();
        found.forEach((f) => {
          const cleanOpt = f.text.trim();
          const norm = cleanOpt.toLowerCase().replace(/[^a-z0-9]/g, "");
          if (!seenTexts.has(norm) && options.length < 4) {
            seenTexts.add(norm);
            options.push(`(${letters[options.length] || "a"}) ${cleanOpt}`);
          }
        });
      }
    }

    return { number: qNum, marks, body, options };
  }

  /**
   * Extract page metadata from __NEXT_DATA__ or DOM
   */
  /**
   * Extract page metadata from __NEXT_DATA__ or DOM (KnowledgeBoat, LearnCBSE, ICSEOnline)
   */
  function getPageMetadata() {
    const detectedPdfs = detectPagePdfLinks();
    const meta = {
      course: "",
      chapter: "",
      exercise: "",
      subject: "Mathematics",
      grade: "Class 10",
      url: window.location.href,
      pdfUrl: detectedPdfs.length > 0 ? detectedPdfs[0] : null
    };

    // ── Miro Strategy ──────────────────────────────────────────
    if (CURRENT_SITE === "miro") {
      meta.subject = "Whiteboard Notes";
      meta.grade = "Revision";
      const headerTitle = document.querySelector(
        '[data-testid*="board-title"], .board-title, .board-header__board-name, [data-testid*="board-header-title"], .board-info-title, [class*="boardTitle"]'
      )?.textContent || "";
      const docTitle = (document.title || "")
        .replace(/\s*[-|•]\s*Miro.*$/i, "")
        .replace(/Miro\s*[-|•]\s*/i, "")
        .trim();

      const combined = `${docTitle} ${headerTitle} ${window.location.search} ${window.location.pathname}`.toLowerCase();

      // Grade detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i) || combined.match(/(\d+)th\s+class/i) || combined.match(/grade[-\s]*(\d+)/i);
      if (classMatch) {
        meta.grade = `Class ${classMatch[1]}`;
      } else if (combined.includes("jee")) {
        meta.grade = "JEE";
      } else if (combined.includes("neet")) {
        meta.grade = "NEET";
      } else if (combined.includes("cbse")) {
        meta.grade = "CBSE";
      } else if (combined.includes("icse")) {
        meta.grade = "ICSE";
      }

      // Subject detection
      if (combined.includes("physics")) meta.subject = "Physics";
      else if (combined.includes("chemistry")) meta.subject = "Chemistry";
      else if (combined.includes("biology") || combined.includes("botany") || combined.includes("zoology")) meta.subject = "Biology";
      else if (combined.includes("mathematics") || combined.includes("maths") || combined.includes("math")) meta.subject = "Mathematics";
      else if (combined.includes("social science") || combined.includes("history") || combined.includes("geography") || combined.includes("civics")) meta.subject = "Social Science";
      else if (combined.includes("science")) meta.subject = "Science";
      else if (combined.includes("computer") || combined.includes("informatics") || combined.includes("coding")) meta.subject = "Computer Science";
      else if (combined.includes("english")) meta.subject = "English";

      const cleanTitle = (headerTitle || docTitle || "Miro Whiteboard Notes").trim();
      meta.chapter = cleanTitle;
      meta.course = `${meta.grade} ${meta.subject}`;
      return meta;
    }

    // ── SuperTutor Strategy ─────────────────────────────────
    if (CURRENT_SITE === "supertutor") {
      meta.subject = "General Studies";
      meta.grade = "Exam Prep";
      const headerTitle = document.querySelector(".chapter-title, .chapter-name, .syllabus-header h1, .syllabus-header h2, .test-details .left h3, .test-name h3, .test-name h6, .quiz-name, h1")?.textContent || "";
      const subInfo = document.querySelector(".subject-info, .subject-name, .breadcrumb, nav[aria-label='breadcrumb'], .test-details .left p, .test-details p, .test-name p")?.textContent || "";
      const section = document.querySelector(".test-details .question-section, .subject-badge")?.textContent || "";
      const docTitle = (document.title || "").replace(/\|\s*Super\s*Tutor.*$/i, "").trim();
      const combined = `${docTitle} ${headerTitle} ${subInfo} ${section} ${window.location.search} ${window.location.pathname}`.toLowerCase();

      // Class / Grade detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i) || combined.match(/(\d+)th\s+class/i) || combined.match(/grade[-\s]*(\d+)/i);
      if (classMatch) {
        meta.grade = `Class ${classMatch[1]}`;
      } else if (combined.includes("jee")) {
        meta.grade = "JEE";
      } else if (combined.includes("neet")) {
        meta.grade = "NEET";
      } else if (combined.includes("cbse")) {
        meta.grade = "CBSE";
      } else if (combined.includes("icse")) {
        meta.grade = "ICSE";
      }

      // Subject detection
      if (combined.includes("verbal ability") || combined.includes("reading comprehension")) meta.subject = "Verbal Ability";
      else if (combined.includes("quantitative aptitude")) meta.subject = "Quantitative Aptitude";
      else if (combined.includes("logical reasoning")) meta.subject = "Logical Reasoning";
      else if (combined.includes("physics")) meta.subject = "Physics";
      else if (combined.includes("chemistry")) meta.subject = "Chemistry";
      else if (combined.includes("biology") || combined.includes("botany") || combined.includes("zoology")) meta.subject = "Biology";
      else if (combined.includes("mathematics") || combined.includes("maths") || combined.includes("math")) meta.subject = "Mathematics";
      else if (combined.includes("social science") || combined.includes("history") || combined.includes("geography") || combined.includes("civics")) meta.subject = "Social Science";
      else if (combined.includes("science")) meta.subject = "Science";
      else if (combined.includes("computer") || combined.includes("informatics")) meta.subject = "Computer Science";
      else if (combined.includes("english")) meta.subject = "English";
      else if (combined.includes("hindi")) meta.subject = "Hindi";
      else if (combined.includes("economics")) meta.subject = "Economics";
      else if (combined.includes("account")) meta.subject = "Accountancy";
      else if (combined.includes("business")) meta.subject = "Business Studies";
      else if (section) meta.subject = section.trim();

      // Chapter / Quiz / Syllabus title
      let cleanTitle = (headerTitle || docTitle || "Super Tutor Notes")
        .replace(/\|\s*Super\s*Tutor.*$/i, "")
        .replace(/Super\s*Tutor.*$/i, "")
        .replace(/Quiz\s*[-–:]\s*/i, "")
        .replace(/Syllabus\s*[-–:]\s*/i, "")
        .trim();

      meta.chapter = cleanTitle || "Super Tutor Notes";
      const activeTab = getSuperTutorActiveTab();
      if (
        window.location.search.includes("tab_name=study_notes") ||
        window.location.search.includes("study_notes") ||
        activeTab === "study_notes" ||
        activeTab === "summary" ||
        activeTab === "flashcards"
      ) {
        meta.exercise = `${meta.grade} ${meta.subject} - ${meta.chapter} (Study Notes)`;
      } else {
        meta.exercise = `${meta.grade} ${meta.subject} - ${meta.chapter}`;
      }
      return meta;
    }

    // ── Embibe Strategy ─────────────────────────────────────
    if (CURRENT_SITE === "embibe") {
      meta.subject = "Science";
      meta.grade = "Exam Prep";

      const headerTitle = document.querySelector(
        ".test-title, .test-name, [class*='testName'], [class*='testTitle'], [class*='testHeader'] h1, [class*='testHeader'] h2, .mock-test-title, h1, h2, .header-title"
      )?.textContent || "";
      const breadcrumb = document.querySelector(".breadcrumb, nav[aria-label='breadcrumb'], [class*='breadcrumb']")?.textContent || "";
      const docTitle = (document.title || "").replace(/\|\s*Embibe.*$/i, "").replace(/Embibe.*$/i, "").trim();
      const activeSubjectTab = document.querySelector(
        ".subject-tab.active, [class*='subjectTab'][class*='active'], [role='tab'][aria-selected='true'], .active-subject, [class*='activeSubject']"
      )?.textContent || "";
      const sectionInfo = document.querySelector(".section-name, [class*='sectionName'], [class*='section-title']")?.textContent || "";

      const combined = `${docTitle} ${headerTitle} ${breadcrumb} ${activeSubjectTab} ${sectionInfo} ${window.location.pathname} ${window.location.search}`.toLowerCase();

      // Exam / Grade detection
      if (combined.includes("jee main") || combined.includes("jee-main") || combined.includes("jeemain")) {
        meta.grade = "JEE Main";
      } else if (combined.includes("jee adv") || combined.includes("jee-adv")) {
        meta.grade = "JEE Advanced";
      } else if (combined.includes("jee")) {
        meta.grade = "JEE";
      } else if (combined.includes("neet")) {
        meta.grade = "NEET";
      } else if (combined.includes("bitsat")) {
        meta.grade = "BITSAT";
      } else if (combined.includes("cbse")) {
        const cm = combined.match(/class[-\s]*(\d+)/i);
        meta.grade = cm ? `CBSE Class ${cm[1]}` : "CBSE";
      } else if (combined.includes("icse")) {
        const cm = combined.match(/class[-\s]*(\d+)/i);
        meta.grade = cm ? `ICSE Class ${cm[1]}` : "ICSE";
      } else {
        const classMatch = combined.match(/class[-\s]*(\d+)/i) || combined.match(/(\d+)th\s+class/i) || combined.match(/grade[-\s]*(\d+)/i);
        if (classMatch) meta.grade = `Class ${classMatch[1]}`;
      }

      // Subject detection
      if (activeSubjectTab && !/section|part|paper|question|instruction/i.test(activeSubjectTab)) {
        const ast = activeSubjectTab.trim();
        if (/physics/i.test(ast)) meta.subject = "Physics";
        else if (/chemistry/i.test(ast)) meta.subject = "Chemistry";
        else if (/math/i.test(ast)) meta.subject = "Mathematics";
        else if (/biology|botany|zoology/i.test(ast)) meta.subject = "Biology";
        else if (/reasoning|aptitude/i.test(ast)) meta.subject = "Reasoning & Aptitude";
        else if (/english/i.test(ast)) meta.subject = "English";
        else if (/hindi/i.test(ast)) meta.subject = "Hindi";
        else if (/history|geography|civics|social/i.test(ast)) meta.subject = "Social Science";
        else meta.subject = ast.replace(/\(\d+\)/g, "").trim();
      } else {
        if (combined.includes("physics")) meta.subject = "Physics";
        else if (combined.includes("chemistry")) meta.subject = "Chemistry";
        else if (combined.includes("mathematics") || combined.includes("maths") || combined.includes("math")) meta.subject = "Mathematics";
        else if (combined.includes("biology") || combined.includes("botany") || combined.includes("zoology")) meta.subject = "Biology";
        else if (combined.includes("reasoning") || combined.includes("mental ability") || combined.includes("aptitude")) meta.subject = "Reasoning & Aptitude";
        else if (combined.includes("english")) meta.subject = "English";
        else if (combined.includes("hindi")) meta.subject = "Hindi";
        else if (combined.includes("social science") || combined.includes("history")) meta.subject = "Social Science";
      }

      // Test title / Session identifier
      let cleanTitle = (headerTitle || docTitle || "").replace(/\|\s*Embibe.*$/i, "").replace(/Embibe.*$/i, "").trim();
      if (!cleanTitle) {
        const sessionMatch = window.location.pathname.match(/\/(?:mock-test|custom-test|test|tests|practice)\/([^\/]+)/i);
        cleanTitle = sessionMatch ? `Test ${sessionMatch[1]}` : "Embibe Test";
      }
      meta.chapter = cleanTitle;
      meta.exercise = `${meta.grade} ${meta.subject} - ${meta.chapter}`;
      return meta;
    }

    // ── SelfStudys.com Strategy ─────────────────────────────
    if (CURRENT_SITE === "selfstudys") {
      meta.subject = "General Studies";
      meta.grade = "Exam Prep";
      const title = document.title || "";
      const h1 = document.querySelector("h1, .page-title, .quiz-title, .content_head h1")?.textContent || "";
      const breadcrumb = document.querySelector(".breadcrumb, .breadcrum, nav[aria-label='breadcrumb']")?.textContent || "";
      const path = window.location.pathname.toLowerCase();
      const combined = `${title} ${h1} ${breadcrumb} ${path}`.toLowerCase();

      // Class / Board / Exam detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i) || combined.match(/(\d+)th\s+class/i);
      if (classMatch) {
        meta.grade = `Class ${classMatch[1]}`;
      } else if (combined.includes("cat")) {
        meta.grade = "CAT";
      } else if (combined.includes("jee main") || combined.includes("jee-main") || combined.includes("jee")) {
        meta.grade = "JEE";
      } else if (combined.includes("neet")) {
        meta.grade = "NEET";
      } else if (combined.includes("cuet")) {
        meta.grade = "CUET";
      } else if (combined.includes("bihar board") || combined.includes("bseb")) {
        meta.grade = "Bihar Board";
      } else if (combined.includes("cbse")) {
        meta.grade = "CBSE";
      } else if (combined.includes("icse")) {
        meta.grade = "ICSE";
      }

      // Subject detection
      if (combined.includes("verbal ability") || combined.includes("reading comprehension")) meta.subject = "Verbal Ability";
      else if (combined.includes("quantitative aptitude") || combined.includes("data interpretation")) meta.subject = "Quantitative Aptitude";
      else if (combined.includes("logical reasoning")) meta.subject = "Logical Reasoning";
      else if (combined.includes("applied-math") || combined.includes("applied math")) meta.subject = "Applied Mathematics";
      else if (combined.includes("physics")) meta.subject = "Physics";
      else if (combined.includes("chemistry")) meta.subject = "Chemistry";
      else if (combined.includes("biology")) meta.subject = "Biology";
      else if (combined.includes("mathematics") || combined.includes("maths") || combined.includes("math")) meta.subject = "Mathematics";
      else if (combined.includes("science")) meta.subject = "Science";
      else if (combined.includes("computer science") || combined.includes("informatics") || combined.includes("computer")) meta.subject = "Computer Science";
      else if (combined.includes("english")) meta.subject = "English";
      else if (combined.includes("hindi")) meta.subject = "Hindi";
      else if (combined.includes("accountancy") || combined.includes("accounts")) meta.subject = "Accountancy";
      else if (combined.includes("business studies") || combined.includes("business")) meta.subject = "Business Studies";
      else if (combined.includes("economics")) meta.subject = "Economics";
      else if (combined.includes("social science") || combined.includes("history") || combined.includes("geography") || combined.includes("civics")) meta.subject = "Social Science";

      // Book / Publisher detection
      let bookName = "";
      if (/rd\s*sharma/i.test(combined)) bookName = "RD Sharma";
      else if (/ts\s*grewal/i.test(combined)) bookName = "TS Grewal";
      else if (/tr\s*jain/i.test(combined)) bookName = "TR Jain";
      else if (/selina/i.test(combined)) bookName = "Selina";
      else if (/lakhmir|lakshmir/i.test(combined)) bookName = "Lakhmir Singh";
      else if (/dc\s*pandey/i.test(combined)) bookName = "DC Pandey";
      else if (/exemplar/i.test(combined)) bookName = "NCERT Exemplar";
      else if (/ncert/i.test(combined)) bookName = "NCERT";

      // Chapter / Quiz title detection
      const cleanH1 = (h1 || title)
        .replace(/SelfStudys.*$/i, "")
        .replace(/Free\s+(?:Mock\s+Test|Online\s+Test|Practice\s+Test|Test).*$/i, "")
        .replace(/NCERT Solutions for/i, "")
        .replace(/Solutions for/i, "")
        .replace(/Class \d+.*$/i, "")
        .replace(/[-|–].*$/, "")
        .trim();

      meta.chapter = cleanH1 || "SelfStudys Material";
      meta.exercise = bookName ? `${bookName} - ${meta.grade} ${meta.subject} - ${meta.chapter}` : `${meta.grade} ${meta.subject} - ${meta.chapter}`;
      return meta;
    }

    // ── Scribd.com Strategy ─────────────────────────────────
    if (CURRENT_SITE === "scribd") {
      meta.subject = "Study Material";
      meta.grade = "Exam Prep";
      const h1 = document.querySelector("h1.document_title, h1[class*='title'], h1, .doc_title")?.textContent || "";
      const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content") || "";
      const docTitle = (h1 || ogTitle || document.title || "")
        .replace(/\|\s*Scribd.*$/i, "")
        .replace(/\bFree\s+download\s+as.*$/i, "")
        .trim();
      const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") || "";
      const combined = `${docTitle} ${metaDesc} ${window.location.pathname}`.toLowerCase();

      // Class / Grade detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i) || combined.match(/(\d+)th\s+class/i) || combined.match(/grade[-\s]*(\d+)/i);
      if (classMatch) {
        meta.grade = `Class ${classMatch[1]}`;
      } else if (combined.includes("jee")) {
        meta.grade = "JEE";
      } else if (combined.includes("neet")) {
        meta.grade = "NEET";
      } else if (combined.includes("upsc")) {
        meta.grade = "UPSC";
      } else if (combined.includes("cbse")) {
        meta.grade = "CBSE";
      } else if (combined.includes("icse")) {
        meta.grade = "ICSE";
      }

      // Subject detection
      if (combined.includes("physics")) meta.subject = "Physics";
      else if (combined.includes("chemistry")) meta.subject = "Chemistry";
      else if (combined.includes("biology") || combined.includes("botany") || combined.includes("zoology")) meta.subject = "Biology";
      else if (combined.includes("mathematics") || combined.includes("maths") || combined.includes("math")) meta.subject = "Mathematics";
      else if (combined.includes("science")) meta.subject = "Science";
      else if (combined.includes("social science") || combined.includes("history") || combined.includes("geography") || combined.includes("civics")) meta.subject = "Social Science";
      else if (combined.includes("computer") || combined.includes("informatics")) meta.subject = "Computer Science";
      else if (combined.includes("english")) meta.subject = "English";
      else if (combined.includes("hindi")) meta.subject = "Hindi";
      else if (combined.includes("economics")) meta.subject = "Economics";
      else if (combined.includes("account")) meta.subject = "Accountancy";
      else if (combined.includes("business")) meta.subject = "Business Studies";

      // Chapter detection
      const chMatch = docTitle.match(/chapter\s*[-:\s]*(\d+)(?:\s*[-:\s]+([^\n|-]+?))?(?:$|\()/i);
      if (chMatch) {
        meta.chapter = chMatch[2] ? `Chapter ${chMatch[1]} - ${chMatch[2].trim()}` : `Chapter ${chMatch[1]}`;
      } else {
        meta.chapter = docTitle || "Scribd Document";
      }

      meta.exercise = `${meta.grade} ${meta.subject} - ${meta.chapter}`;
      return meta;
    }

    // ── Notopedia.com Strategy ──────────────────────────────
    if (CURRENT_SITE === "notopedia") {
      meta.subject = "General Studies";
      meta.grade = "Exam Prep";
      const title = document.title || "";
      const h1 = document.querySelector("h1")?.textContent || "";
      const path = window.location.pathname.toLowerCase();
      const combined = `${title} ${h1} ${path}`.toLowerCase();

      // Grade / Exam Category detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i) || combined.match(/grade[-\s]*(\d+)/i);
      if (classMatch) {
        meta.grade = `Class ${classMatch[1]}`;
      } else if (combined.includes("ssc cgl") || combined.includes("ssc-cgl") || combined.includes("ssc")) {
        meta.grade = "SSC CGL";
      } else if (combined.includes("jee main") || combined.includes("jee-main") || combined.includes("jee")) {
        meta.grade = "JEE Main";
      } else if (combined.includes("neet")) {
        meta.grade = "NEET";
      } else if (combined.includes("upsc")) {
        meta.grade = "UPSC";
      } else if (combined.includes("cat")) {
        meta.grade = "CAT";
      } else if (combined.includes("gate")) {
        meta.grade = "GATE";
      } else if (combined.includes("nda")) {
        meta.grade = "NDA";
      } else if (combined.includes("banking") || combined.includes("ibps") || combined.includes("sbi")) {
        meta.grade = "Banking";
      }

      // Subject detection
      if (combined.includes("applied-math") || combined.includes("applied math")) meta.subject = "Applied Mathematics";
      else if (combined.includes("physics")) meta.subject = "Physics";
      else if (combined.includes("chemistry")) meta.subject = "Chemistry";
      else if (combined.includes("biology")) meta.subject = "Biology";
      else if (combined.includes("math")) meta.subject = "Mathematics";
      else if (combined.includes("science")) meta.subject = "Science";
      else if (combined.includes("english")) meta.subject = "English";
      else if (combined.includes("hindi")) meta.subject = "Hindi";
      else if (combined.includes("reasoning")) meta.subject = "Reasoning Ability";
      else if (combined.includes("quantitative") || combined.includes("quant")) meta.subject = "Quantitative Aptitude";
      else if (combined.includes("general knowledge") || combined.includes("gk") || combined.includes("general awareness")) meta.subject = "General Awareness";
      else if (combined.includes("computer") || combined.includes("informatics")) meta.subject = "Computer Science";
      else if (combined.includes("history")) meta.subject = "History";
      else if (combined.includes("geography")) meta.subject = "Geography";

      // Chapter / Set name detection
      const titleParts = title.split("|").map(p => p.trim());
      if (titleParts.length >= 3) {
        meta.chapter = titleParts[2];
      } else if (titleParts.length === 2) {
        meta.chapter = titleParts[1];
      } else {
        const setMatch = combined.match(/set[-\s]*(\d+)/i);
        if (setMatch) meta.chapter = `Set ${setMatch[1]}`;
        else meta.chapter = (h1 || title).replace(/only on notopedia/i, "").replace(/Get all info.*?about/i, "").trim() || "Question Paper";
      }

      meta.exercise = `${meta.grade} ${meta.subject} - ${meta.chapter}`;
      return meta;
    }

    // ── EduRev.in Strategy ──────────────────────────────────
    if (CURRENT_SITE === "edurev") {
      meta.subject = "Science";
      meta.grade = "Class 10";
      const title = document.title || "";
      const h1 = document.querySelector("h1")?.textContent || "";
      const breadcrumb = document.querySelector(".brdcrmb_cntnr, .breadcrumb, [class*='breadcrumb']")?.textContent || "";
      const path = window.location.pathname.toLowerCase();
      const combined = `${title} ${h1} ${breadcrumb} ${path}`.toLowerCase();

      // Grade detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i) || combined.match(/grade[-\s]*(\d+)/i);
      if (classMatch) {
        meta.grade = `Class ${classMatch[1]}`;
      } else if (combined.includes("neet")) {
        meta.grade = "NEET";
      } else if (combined.includes("jee")) {
        meta.grade = "JEE";
      } else if (combined.includes("upsc")) {
        meta.grade = "UPSC";
      }

      // Subject detection
      if (combined.includes("applied-math") || combined.includes("applied math")) meta.subject = "Applied Mathematics";
      else if (combined.includes("physics")) meta.subject = "Physics";
      else if (combined.includes("chemistry")) meta.subject = "Chemistry";
      else if (combined.includes("biology")) meta.subject = "Biology";
      else if (combined.includes("math")) meta.subject = "Mathematics";
      else if (combined.includes("science")) meta.subject = "Science";
      else if (combined.includes("information and communication") || combined.includes("computer") || combined.includes("ict")) meta.subject = "Computer Applications";
      else if (combined.includes("english") || combined.includes("determiner") || combined.includes("grammar") || combined.includes("communication skill")) meta.subject = "English";
      else if (combined.includes("social") || combined.includes("history") || combined.includes("geography") || combined.includes("civics") || combined.includes("economics")) meta.subject = "Social Science";
      else if (combined.includes("hindi")) meta.subject = "Hindi";

      // Test name / Chapter detection
      const cleanH1 = (h1 || title)
        .replace(/Free\s+(?:MCQ\s+)?(?:Online\s+)?(?:Practice\s+)?Test.*$/i, "")
        .replace(/Class\s*\d+\s*[-:]?\s*/i, "")
        .replace(/EduRev.*$/i, "")
        .replace(/[-|–].*$/, "")
        .trim();

      meta.chapter = cleanH1 || "Online Practice Test";
      meta.exercise = `${meta.grade} ${meta.subject} - ${meta.chapter}`;
      return meta;
    }

    // ── SolutionGyan.com Strategy ───────────────────────────
    if (CURRENT_SITE === "solutiongyan") {
      meta.subject = "Science";
      meta.grade = "Class 8";
      const title = document.title || "";
      const h1 = document.querySelector("h1")?.textContent || "";
      const path = window.location.pathname.toLowerCase();
      const combined = `${title} ${h1} ${path}`.toLowerCase();

      // Grade detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i);
      if (classMatch) meta.grade = `Class ${classMatch[1]}`;

      // Board detection
      let board = "";
      if (combined.includes("dav")) board = "DAV";
      else if (combined.includes("kseeb")) board = "KSEEB";
      else if (combined.includes("cbse")) board = "CBSE";
      else if (combined.includes("ncert")) board = "NCERT";

      // Subject detection
      if (combined.includes("applied-math") || combined.includes("applied math")) meta.subject = "Applied Mathematics";
      else if (combined.includes("physics")) meta.subject = "Physics";
      else if (combined.includes("chemistry")) meta.subject = "Chemistry";
      else if (combined.includes("biology")) meta.subject = "Biology";
      else if (combined.includes("science")) meta.subject = "Science";
      else if (combined.includes("math")) meta.subject = "Mathematics";
      else if (combined.includes("english")) meta.subject = "English";
      else if (combined.includes("sst") || combined.includes("social") || combined.includes("history") || combined.includes("geography") || combined.includes("civics")) meta.subject = "Social Science";
      else if (combined.includes("hindi")) meta.subject = "Hindi";
      else if (combined.includes("naitik") || combined.includes("moral")) meta.subject = "Moral Education";
      else if (combined.includes("computer") || combined.includes("informatics")) meta.subject = "Computer Science";

      // Chapter detection
      const rawTitle = (h1 || title).replace(/[\u2013\u2014–—]/g, "-").replace(/&#8211;/g, "-");
      const chMatch = rawTitle.match(/chapter\s*[-:\s]*(\d+)(?:\s*[-:\s]+([^\n|-]+?))?(?:\s+solutions|\s+question|\s*-|\(|$)/i);
      if (chMatch) {
        const subName = (chMatch[2] || "").replace(/\b(?:solutions?|question\s*answers?)\b/gi, "").trim();
        meta.chapter = subName ? `Chapter ${chMatch[1]} - ${subName}` : `Chapter ${chMatch[1]}`;
      } else {
        const cleanH1 = rawTitle
          .replace(/SolutionGyan/i, "")
          .replace(/Solutions?/gi, "")
          .replace(/Questions?\s*(?:and|&)?\s*Answers?/gi, "")
          .replace(/KSEEB|DAV|CBSE|NCERT/gi, "")
          .replace(/For Class \s*\d+/gi, "")
          .replace(/Class \s*\d+/gi, "")
          .replace(/[-|–].*$/, "")
          .trim();
        meta.chapter = cleanH1 || "Textbook Solutions";
      }

      meta.exercise = board ? `${board} ${meta.grade} ${meta.subject} - ${meta.chapter}` : `${meta.grade} ${meta.subject} - ${meta.chapter}`;
      return meta;
    }

    // ── LearnCBSE.in Strategy ────────────────────────────────
    if (CURRENT_SITE === "learncbse") {
      meta.subject = "Science";
      meta.grade = "Class 10";
      const title = document.title || "";
      const h1 = document.querySelector("h1")?.textContent || "";
      const combined = `${title} ${h1}`;

      const classMatch = combined.match(/Class\s*(\d+)/i);
      if (classMatch) meta.grade = `Class ${classMatch[1]}`;

      if (/physics/i.test(combined)) meta.subject = "Physics";
      else if (/chemistry/i.test(combined)) meta.subject = "Chemistry";
      else if (/biology/i.test(combined)) meta.subject = "Biology";
      else if (/math/i.test(combined)) meta.subject = "Mathematics";
      else if (/science/i.test(combined)) meta.subject = "Science";
      else if (/social/i.test(combined) || /history|geography|civics/i.test(combined)) meta.subject = "Social Science";
      else if (/english/i.test(combined)) meta.subject = "English";

      let bookPrefix = "";
      if (/rs aggarwal/i.test(combined)) bookPrefix = "RS Aggarwal - ";
      else if (/rd sharma/i.test(combined)) bookPrefix = "RD Sharma - ";
      else if (/lakhmir singh/i.test(combined)) bookPrefix = "Lakhmir Singh - ";
      else if (/ncert/i.test(combined)) bookPrefix = "NCERT - ";

      const chMatch = combined.match(/Chapter\s*(\d+[^|\n-]+)/i);
      if (chMatch) meta.chapter = `Chapter ${chMatch[1].trim()}`;
      else if (h1) meta.chapter = h1.replace(/(?:NCERT|RS Aggarwal|RD Sharma|Lakhmir Singh)?\s*Solutions for/i, "").trim().substring(0, 50);
      meta.exercise = `${bookPrefix}${meta.grade} ${meta.subject} - ${meta.chapter || "Solutions"}`;

      return meta;
    }

    // ── ICSEOnline.com & PYQ Sister Sites Strategy ──────────
    if (CURRENT_SITE === "icseonline" || CURRENT_SITE === "pyq_group") {
      meta.subject = "Mathematics";
      meta.grade = "Class 10";
      const title = document.title || "";
      const h1 = document.querySelector("h1")?.textContent || "";
      const quizHeader = document.querySelector(".quiz-container b, .quiz-container h2, .quiz-container h3")?.innerText || "";
      const quizInfo = document.querySelector(".quiz-container, form[action*='quiz']")?.textContent || "";
      
      const urlParams = new URLSearchParams(window.location.search);
      const fileParam = urlParams.get("file") || "";
      const quiznoParam = urlParams.get("quizno") || "";
      
      const combined = `${title} ${h1} ${quizHeader} ${fileParam} ${quizInfo}`.toLowerCase();

      // Class / Grade detection
      const classMatch = combined.match(/class[-\s]*(\d+)/i);
      if (classMatch) meta.grade = `Class ${classMatch[1]}`;

      // Subject detection
      if (combined.includes("applied-mathematics") || combined.includes("applied mathematics")) {
        meta.subject = "Applied Mathematics";
      } else if (/mathematics|applied-math|applied math|\bmath\b/i.test(combined)) {
        meta.subject = "Mathematics";
      } else if (/physics/i.test(combined)) {
        meta.subject = "Physics";
      } else if (/chemistry/i.test(combined)) {
        meta.subject = "Chemistry";
      } else if (/biology/i.test(combined)) {
        meta.subject = "Biology";
      } else if (/computer/i.test(combined) || /informatics/i.test(combined)) {
        meta.subject = "Computer Applications";
      } else if (/accountancy|accounts/i.test(combined)) {
        meta.subject = "Accountancy";
      } else if (/business studies|business/i.test(combined)) {
        meta.subject = "Business Studies";
      } else if (/economics/i.test(combined)) {
        meta.subject = "Economics";
      } else if (/history/i.test(combined) || /civics/i.test(combined)) {
        meta.subject = "History & Civics";
      } else if (/geography/i.test(combined)) {
        meta.subject = "Geography";
      } else if (/english/i.test(combined)) {
        meta.subject = "English";
      } else if (/hindi/i.test(combined)) {
        meta.subject = "Hindi";
      }

      // Quiz numbering / Chapter
      const qNo = quiznoParam || (combined.match(/quiz\s*(?:no\.?|number)?\s*(\d+)/i) ? combined.match(/quiz\s*(?:no\.?|number)?\s*(\d+)/i)[1] : "");
      if (qNo) {
        meta.chapter = `Quiz No. ${qNo}`;
        meta.exercise = `${meta.subject} - Online MCQ Quiz ${qNo}`;
      } else {
        const chMatch = combined.match(/(?:chapter|unit)\s*(\d+[^|\n-]+)/i);
        if (chMatch) meta.chapter = `Chapter ${chMatch[1].trim()}`;
        else if (h1) meta.chapter = h1.trim().substring(0, 50);
        meta.exercise = meta.chapter || "MCQ Quiz";
      }

      return meta;
    }

    // ── KnowledgeBoat.com Strategy ───────────────────────────
    const nextDataEl = document.querySelector(SELECTORS.nextData);
    if (nextDataEl) {
      try {
        const data = JSON.parse(nextDataEl.textContent);
        const query = data?.query || {};
        const props = data?.props?.initialState?.course || {};
        
        meta.course = query.id || "";
        const courseId = meta.course.toLowerCase();
        
        const gradeMatch = courseId.match(/class-(\d+)/i);
        if (gradeMatch) meta.grade = `Class ${gradeMatch[1]}`;
        
        if (courseId.includes("math")) meta.subject = "Mathematics";
        else if (courseId.includes("physics")) meta.subject = "Physics";
        else if (courseId.includes("chemistry")) meta.subject = "Chemistry";
        else if (courseId.includes("biology")) meta.subject = "Biology";
        else if (courseId.includes("computer")) meta.subject = "Computer Applications";
        else if (courseId.includes("history") || courseId.includes("civics")) meta.subject = "History & Civics";
        else if (courseId.includes("geography")) meta.subject = "Geography";
        else if (courseId.includes("english")) meta.subject = "English";

        const lessons = props.lessons || {};
        const selectedId = query.lessonId || props.selectedLessonId;
        if (selectedId && lessons[selectedId]) {
          const lesson = lessons[selectedId];
          meta.chapter = lesson.metaName || "";
          meta.exercise = lesson.title || "";
        }
      } catch (e) {}
    }

    if (!meta.exercise) {
      const h1 = document.querySelector("h1");
      if (h1) meta.exercise = h1.textContent.trim();
    }

    return meta;
  }

  /**
   * Helper: Check if an element represents an Answer or Solution container/heading
   */
  function isAnswerOrSolutionElement(el) {
    if (!el) return false;
    const cls = (el.className || "") + " " + (el.id || "");
    if (/solution|answer|explanation/i.test(cls)) return true;
    const text = (el.textContent || "").trim();
    if (/^(?:Answer|Ans|Solution|Sol|Explanation|Correct\s*(?:Option|Answer))\s*[:.—-]/i.test(text)) return true;
    if (/^(?:Answer|Ans\.|Solution|Sol\.|Explanation)\b/i.test(text)) return true;
    const leadBold = el.querySelector("strong, b");
    if (leadBold) {
      const bText = (leadBold.textContent || "").trim();
      if (/^(?:Answer|Ans|Solution|Sol|Explanation|Correct\s*(?:Option|Answer))\s*[:.—-]?$/i.test(bText) ||
          /^(?:Answer|Ans|Solution|Sol|Explanation)\b/i.test(bText)) {
        return true;
      }
    }
    return false;
  }

  function isIgnoredElement(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    // Miro Whiteboard element protection
    if (CURRENT_SITE === "miro") {
      if (el.closest && el.closest('.board-container, #canvas-container, [data-testid*="canvas"], .canvas-container, [class*="board"], [data-element-type], [data-testid*="sticky"], [data-testid*="card"], [data-testid*="shape"], [data-testid*="frame"], .sticky-note, .sticker-view, .shape-view, .card-view, canvas')) {
        const dockMatch = el.closest('#kb-collector-dock, #kb-basket-drawer');
        return !!dockMatch;
      }
    }
    // Embibe Test & Practice question protection (prevents test drawers/modals/submit bars from discarding cards)
    if (CURRENT_SITE === "embibe") {
      if (el.closest && el.closest('.test-container, .session-container, .mock-test-container, [class*="testSession"], [class*="TestSession"], [class*="test-screen"], [class*="testScreen"], .cbt-container, [class*="cbt-"], .question-container, [class*="questionContainer"], [data-testid*="question"], [data-testid*="test"], [class*="customTest"], [class*="custom-test"], [class*="CustomTest"], [class*="takeTest"], [class*="TakeTest"], [class*="testTaker"], [class*="testEngine"], [class*="test-engine"], [class*="questionView"], [class*="question-view"], [class*="questionCard"], [class*="question-area"], .question-area, .question-card, [class*="question-pane"], [class*="questionPane"]')) {
        const dockMatch = el.closest('#kb-collector-dock, #kb-basket-drawer');
        return !!dockMatch;
      }
    }
    // Never ignore elements within active study notes containers, tab panes, or accordions unless they are docks or ads
    if (el.closest && el.closest('#study_notes, #study-notes, [data-tab="study_notes"], .study-notes, .tab-pane.active, .accordion-item, .accordion')) {
      const dockMatch = el.closest('#kb-collector-dock, #kb-basket-drawer, header:not(.entry-header):not(.post-header), footer, nav, [class*="ad-"], .advertisement');
      return !!dockMatch;
    }
    const match = el.closest ? el.closest(SELECTORS.ignoreElements) : null;
    if (!match) return false;
    if (match === document.body || match === document.documentElement) return false;
    if (match.matches && match.matches('main, article, .entry-content, .post-content, .td-post-content, #content, [role="main"], [class*="contentArea"], .document_scroller, .document_column, .document_page_list, .outer_page_container, .page, .document_page, .newpage, [data-page-number], .question-area, .quiz-three-screen, .quiz-second-screen, #study_notes, #study-notes, .tab-pane, .accordion-item, .test-container, .session-container, .cbt-container, .custom-test, .customTest, [class*="customTest"], [class*="takeTest"], [class*="testEngine"], [class*="question-view"], [class*="question-pane"]')) return false;
    return true;
  }

  function getContentContainer() {
    if (CURRENT_SITE === "miro") {
      const miroCanvas = document.querySelector('.board-container, #canvas-container, [data-testid*="canvas"], .canvas-container, [class*="boardWrapper"], [class*="canvasWrapper"], canvas');
      if (miroCanvas) return miroCanvas;
    }
    const prioritySelectors = [
      '.test-container', '.session-container', '.mock-test-container', '[class*="testSession"]', '[class*="TestSession"]', '[class*="test-screen"]', '[class*="testScreen"]', '.cbt-container', '[class*="cbt-"]',
      '.custom-test', '.customTest', '[class*="customTest"]', '[class*="CustomTest"]', '[class*="takeTest"]', '[class*="TakeTest"]', '[class*="testTaker"]', '[class*="testEngine"]', '[class*="test-engine"]', '[class*="test-pane"]', '[class*="testPane"]', '[class*="questionPane"]', '[class*="question-pane"]', '[class*="exam-container"]',
      '.question-container', '[class*="questionContainer"]', '[data-testid*="question-container"]', '[data-testid*="test-container"]',
      '.quiz-three-screen', '.quiz-second-screen', '.quiz-dashboard', '.main-quiz-area', '.ques-num', '.question-ans-box', '.question-area',
      '.document_scroller', '.document_column', '.document_page_list', '.outer_page_container',
      '.entry-content', '.post-content', '.td-post-content',
      '#pdfContainer', '.quiz-container', 'form[action*="quiz"]',
      '.ed_container', '.qsn_no_cnt', '.questionmaindata',
      '.content_ib', '.geem_details', '.ques-list', 'form#quiz',
      '.question-box', '.mcq-test', '.pdf-content', '.PDFFlip', '#PDFF',
      '[class*="questionContainer"]', '[class*="contentArea"]', '[class*="leftColumn"]',
      '#__next main', 'main article', 'article', '[role="main"]', 'main', '#content'
    ];
    for (const sel of prioritySelectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return document.body;
  }

  /**
   * Scans textbook solution pages that use headings (Question 1, Question 2, etc.)
   * or structured Q&A flows without standard card containers (LearnCBSE, SolutionGyan, etc.)
   */
  function scanTextbookSolutionHeadings(contentArea) {
    if (CURRENT_SITE === "supertutor" || CURRENT_SITE === "scribd") return [];
    const questions = [];
    const seenKeys = new Set();

    // Query candidate heading elements
    const headingCandidates = Array.from(
      contentArea.querySelectorAll("h1, h2, h3, h4, h5, h6, strong, b, div, p")
    ).filter(el => {
      if (isIgnoredElement(el)) return false;
      if (el.closest && el.closest(SELECTORS.questionCard)) return false;
      // Exclude block containers containing sub-headings or paragraphs from acting as a single heading
      if (/^(?:div|p)$/i.test(el.tagName) && el.querySelector("h1, h2, h3, h4, h5, h6, p, div, article")) {
        return false;
      }
      const text = (el.textContent || "").trim();
      if (text.length > 350) return false;
      // If heading immediately precedes a question card, it is the title/stimulus of that card, not a standalone question
      if (el.nextElementSibling?.matches?.(SELECTORS.questionCard) ||
          el.nextElementSibling?.querySelector?.(SELECTORS.questionCard) ||
          el.parentElement?.nextElementSibling?.matches?.(SELECTORS.questionCard) ||
          el.parentElement?.nextElementSibling?.querySelector?.(SELECTORS.questionCard)) {
        return false;
      }
      if (el.classList?.contains("que-num") || el.classList?.contains("ques-num") || el.classList?.contains("question-count")) return false;
      if (/^Question\s+\d+\s+of\s+\d+$/i.test(text)) return false;
      if (/^(?:Answer|Ans|Solution|Sol|Explanation)\b/i.test(text)) return false;

      // Matches standard "Question 1", "Q. 1", "Q1:"
      if (/^(?:Question|Q\.?)\s*(\d+(?:\s*\([a-zA-Z0-9]+\))?)/i.test(text)) return true;

      // Matches numbered questions like "1. What are elements?" or "1) Define..." in paragraphs/bold
      if (/^(\d+)[.)]\s+([A-Za-z0-9"'(].{6,})/i.test(text)) {
        if (/^(?:19|20)\d\d/i.test(text)) return false;
        return true;
      }

      return false;
    });

    // Keep top-level heading candidates only (avoid <p><strong>Question 1</strong></p> picking both)
    const uniqueHeadings = headingCandidates.filter(el => 
      !headingCandidates.some(other => other !== el && other.contains(el))
    );

    uniqueHeadings.forEach((headingEl, idx) => {
      const headingText = (headingEl.textContent || "").trim();

      // Extract Question Number
      const qNumMatch = headingText.match(/^(?:Question|Q\.?)\s*(\d+(?:\s*\([a-zA-Z0-9]+\))?)/i) ||
                        headingText.match(/^(\d+)[.)]/);
      const qNum = qNumMatch ? qNumMatch[1].replace(/\s+/g, "") : String(idx + 1);

      // Check if heading has a dedicated question wrapper parent
      let container = headingEl.parentElement;
      while (container && container !== contentArea && container !== document.body) {
        if (container.tagName === "ARTICLE" || container.tagName === "MAIN" || container.classList?.contains("entry-content")) {
          container = null;
          break;
        }
        if (/question-card|qaItem|solutionItem|questionItem|questionWrapper|exerciseQuestion/i.test(container.className || "")) {
          break;
        }
        if (container.parentElement === contentArea || container.parentElement === document.body) {
          break;
        }
        container = container.parentElement;
      }

      if (container && container !== contentArea && container !== document.body) {
        const hasOtherHeadings = uniqueHeadings.some(other => other !== headingEl && container.contains(other));
        const hasSol = !hasOtherHeadings && container.querySelector('[class*="solution"], [class*="Solution"], [class*="answer"], [class*="Answer"], [class*="explanation"]');
        if (hasSol) {
          const q = parseCardElement(container);
          if (isValidQuestion(q) && !seenKeys.has(q.id)) {
            seenKeys.add(q.id);
            q._element = container;
            questions.push(q);
            return;
          }
        }
      }

      let questionParts = [];
      let foundImage = null;
      let optElements = [];
      let answerEncounteredInSameElement = false;

      // Check Case A: Single element contains Question AND Answer separated by <br> or Answer marker (e.g. LearnCBSE <p>Question 1<br/>Why...?<br/>Answer:<br/>...</p>)
      const hasInlineAnswer = /(?:Answer|Ans|Solution)\s*[:.—-]/i.test(headingEl.innerHTML || "");
      if (hasInlineAnswer) {
        answerEncounteredInSameElement = true;
        const clone = headingEl.cloneNode(true);
        const images = clone.querySelectorAll("img");
        if (images.length > 0) {
          for (const img of images) {
            const nextText = img.nextSibling ? (img.nextSibling.textContent || "") : "";
            if (!/^(?:Answer|Ans|Solution)\b/i.test(nextText)) {
              const info = extractImageFromCard(img.parentElement || img);
              if (info.hasImage) { foundImage = info; break; }
            }
          }
        }
        transformMathElements(clone);
        const rawHtmlWithBreaks = clone.innerHTML.replace(/<br\s*\/?>/gi, "\n");
        const tempDiv = document.createElement("div");
        tempDiv.innerHTML = rawHtmlWithBreaks;
        let cleanText = cleanExtractedText(tempDiv.innerText || tempDiv.textContent || "");
        cleanText = stripSolutionAndReason(cleanText);
        cleanText = cleanText.replace(/^(?:(?:Question|Q\.?)\s*|)(\d+(?:\([a-zA-Z0-9]+\))?)[.:—-\s]*/i, "").trim();
        if (cleanText.length > 5) {
          questionParts.push(cleanText);
        }
      } else {
        // Case B: Heading and Statement
        const inlineStatement = headingText.replace(/^(?:(?:Question|Q\.?)\s*|)(\d+(?:\([a-zA-Z0-9]+\))?)[.:—-\s]*/i, "").trim();
        if (inlineStatement.length > 5) {
          questionParts.push(inlineStatement);
        } else if ((headingEl.tagName === "STRONG" || headingEl.tagName === "B") && headingEl.parentElement) {
          const pClone = headingEl.parentElement.cloneNode(true);
          pClone.querySelectorAll('[class*="solution"], [class*="answer"]').forEach(el => el.remove());
          const pText = cleanExtractedText(pClone.innerText || pClone.textContent || "").trim();
          const pStatement = pText.replace(/^(?:(?:Question|Q\.?)\s*|)(\d+(?:\([a-zA-Z0-9]+\))?)[.:—-\s]*/i, "").trim();
          if (pStatement.length > 5) {
            questionParts.push(pStatement);
          }
        }

        const headImg = extractImageFromCard(headingEl);
        if (headImg.hasImage) foundImage = headImg;
      }

      // Sibling-walker: Only walk siblings if the answer was NOT already inside the heading element
      if (!answerEncounteredInSameElement) {
        let curr = headingEl.nextElementSibling;
        while (curr) {
          const text = (curr.textContent || "").trim();
          const tag = curr.tagName.toLowerCase();

          // Stop if we hit the next Question heading
          if (/^(?:h[1-6]|strong|b|div|p)$/i.test(tag)) {
            if (/^(?:Question|Q\.?)\s*\d+/i.test(text) || /^(\d+)[.)]\s+[A-Z]/i.test(text)) {
              break;
            }
          }

          // Stop if we hit an Answer / Solution heading or container
          if (isAnswerOrSolutionElement(curr)) {
            break;
          }

          // Check for images
          if (!foundImage) {
            const imgInfo = extractImageFromCard(curr);
            if (imgInfo.hasImage) foundImage = imgInfo;
          }

          // Check for options
          const opts = extractOptionsFromCard(curr);
          if (opts.length > 0) {
            optElements.push(...opts);
          } else {
            // Clone and transform math, ignoring ad blocks, scripts, and ignored containers
            if (!isIgnoredElement(curr) && !/^(?:ins|script|style)$/i.test(tag) && !curr.className?.includes?.("code-block")) {
              const clone = curr.cloneNode(true);
              transformMathElements(clone);
              const cleanedText = cleanExtractedText(clone.innerText || clone.textContent || "");
              if (cleanedText && !/^(?:Share this|Related Posts|Leave a Comment|Post Navigation)\b/i.test(cleanedText)) {
                questionParts.push(cleanedText);
              }
            }
          }

          curr = curr.nextElementSibling;
        }
      }

      let fullBody = questionParts.join("\n").trim();
      fullBody = stripSolutionAndReason(fullBody);
      fullBody = fullBody.replace(/^(?:(?:Question|Q\.?)\s*|)(\d+(?:\([a-zA-Z0-9]+\))?)[.:•\s]*/i, "").trim();

      if (fullBody.length >= 8) {
        let detectedCategory = optElements.length >= 2 ? "mcq" : "sa";
        const combinedForCat = (headingText + " " + fullBody).toLowerCase();
        if (
          combinedForCat.includes("case study") ||
          combinedForCat.includes("case based") ||
          combinedForCat.includes("case-based") ||
          combinedForCat.includes("passage based") ||
          combinedForCat.includes("passage-based") ||
          combinedForCat.includes("read the source") ||
          combinedForCat.includes("read the following source") ||
          combinedForCat.includes("read the following passage") ||
          combinedForCat.includes("read the given passage") ||
          combinedForCat.includes("read the following text") ||
          combinedForCat.includes("read the given text") ||
          combinedForCat.includes("answer the questions that follow")
        ) {
          detectedCategory = "case";
        }
        const optMarks = optElements.length >= 2 ? 1 : (detectedCategory === "case" ? 4 : 2);

        const cleanKey = getNormalizedKey(fullBody, qNum, optElements);
        if (!seenKeys.has(cleanKey)) {
          seenKeys.add(cleanKey);
          questions.push({
            id: cleanKey,
            number: qNum,
            marks: optMarks,
            category: detectedCategory,
            body: fullBody,
            text: fullBody,
            options: optElements,
            hasImage: foundImage ? foundImage.hasImage : false,
            imageUrl: foundImage ? foundImage.imageUrl : null,
            imageData: foundImage ? foundImage.imageData : null,
            _element: headingEl
          });
        }
      }
    });

    return questions;
  }

  /**
   * Extract the currently active question visible on the screen
   */
  function extractCurrentScreenQuestion() {
    if (CURRENT_SITE === "scribd") {
      const scribdPages = extractScribdPages();
      for (const sp of scribdPages) {
        if (sp._element && isElementInViewport(sp._element)) {
          const copy = { ...sp };
          delete copy._element;
          return copy;
        }
      }
      if (scribdPages.length > 0) {
        const copy = { ...scribdPages[0] };
        delete copy._element;
        return copy;
      }
    }

    if (CURRENT_SITE === "miro") {
      const miroNotes = extractMiroWhiteboardNotes({ onlyInViewport: true });
      if (miroNotes.length > 0) {
        const selected = miroNotes.find(n => n._element && (
          n._element.hasAttribute("data-selection-highlight") ||
          n._element.classList.contains("selected") ||
          n._element.getAttribute("aria-selected") === "true" ||
          (n._element.querySelector && n._element.querySelector("[data-selection-highlight], [class*='selected']"))
        ));
        const chosen = selected || miroNotes[0];
        const copy = { ...chosen };
        delete copy._element;
        return copy;
      }
      const syncCanvas = getMiroCanvasDataUrlSync();
      if (syncCanvas) {
        const meta = getPageMetadata();
        return {
          id: `miro_screen_${Date.now()}`,
          number: "1",
          title: `${meta.chapter || "Miro Whiteboard"} — Screen Note`,
          body: `Visual whiteboard notes captured from screen.\n(Board: ${meta.chapter || "Miro Board"})`,
          text: `Visual whiteboard notes captured from screen.\n(Board: ${meta.chapter || "Miro Board"})`,
          points: ["Whiteboard screen snapshot ready for OCR & Paper Studio"],
          category: "note",
          marks: 0,
          options: [],
          hasImage: true,
          imageUrl: null,
          imageData: syncCanvas
        };
      }
    }

    const contentArea = getContentContainer();
    let rawCards = Array.from(contentArea.querySelectorAll(SELECTORS.questionCard))
      .filter(card => !isIgnoredElement(card));
    if (rawCards.length === 0 && contentArea !== document.body) {
      rawCards = Array.from(document.body.querySelectorAll(SELECTORS.questionCard))
        .filter(card => !isIgnoredElement(card));
    }

    // Resolve question cards (decomposing group containers so sub-questions are preserved)
    const cards = resolveTopQuestionCards(rawCards);

    // Prioritize active / current question card if present (Embibe custom tests / CBT)
    const activeCard = rawCards.find(c => c.classList?.contains("active") || (c.matches && c.matches('[class*="activeQuestion"], [class*="currentQuestion"], [data-active="true"], .current')));
    if (activeCard) {
      const q = parseCardElement(activeCard);
      if (isValidQuestion(q)) return q;
    }

    for (const card of (cards.length > 0 ? cards : rawCards)) {
      if (isElementInViewport(card)) {
        const q = parseCardElement(card);
        if (isValidQuestion(q)) {
          return q;
        }
      }
    }

    // Single active card fallback for CBT / session screen
    if (cards.length === 1 || rawCards.length === 1) {
      const q = parseCardElement(cards[0] || rawCards[0]);
      if (isValidQuestion(q)) {
        return q;
      }
    }

    // Check textbook questions in viewport
    const textbookQ = scanTextbookSolutionHeadings(contentArea);
    for (const q of textbookQ) {
      if (q._element && isElementInViewport(q._element)) {
        const copy = { ...q };
        delete copy._element;
        return copy;
      }
    }

    if (window.location.pathname.includes("/question/")) {
      const main = document.querySelector("main") || document.body;
      const q = parseCardElement(main);
      if (isValidQuestion(q)) {
        return q;
      }
    }

    for (const card of cards) {
      const q = parseCardElement(card);
      if (isValidQuestion(q)) return q;
    }

    if (textbookQ.length > 0) {
      const copy = { ...textbookQ[0] };
      delete copy._element;
      return copy;
    }

    return null;
  }

  /**
   * Scrape ALL valid questions present on the current page (Practice Tests + Textbook Solutions)
   */
  function scrapeAllQuestionsOnPage() {
    const questions = [];
    const seenKeys = new Set();

    if (CURRENT_SITE === "miro") {
      const miroNotes = extractMiroWhiteboardNotes({ onlyInViewport: false });
      return miroNotes.map(n => {
        const copy = { ...n };
        delete copy._element;
        return copy;
      });
    }

    // 1. Find content container to avoid sidebars/nav/footer
    const contentArea = getContentContainer();

    // 2. Query question cards inside content container (Practice tests / Quiz cards)
    if (CURRENT_SITE !== "scribd") {
      let rawCards = Array.from(contentArea.querySelectorAll(SELECTORS.questionCard));
      let validCards = rawCards.filter(card => !isIgnoredElement(card));
      if (validCards.length === 0 && contentArea !== document.body) {
        rawCards = Array.from(document.body.querySelectorAll(SELECTORS.questionCard));
        validCards = rawCards.filter(card => !isIgnoredElement(card));
      }
      const topCards = resolveTopQuestionCards(validCards);
      const cardsToProcess = topCards.length > 0 ? topCards : validCards;

      cardsToProcess.forEach((card) => {
        const q = parseCardElement(card);
        if (isValidQuestion(q) && !seenKeys.has(q.id)) {
          seenKeys.add(q.id);
          questions.push(q);
        }
      });

      // 3. Scan textbook solution headings (Comprehensive scanner for textbook solution chapters)
      const textbookQuestions = scanTextbookSolutionHeadings(contentArea);
      textbookQuestions.forEach((tq) => {
        const copy = { ...tq };
        delete copy._element;
        if (isValidQuestion(copy) && !seenKeys.has(copy.id)) {
          seenKeys.add(copy.id);
          questions.push(copy);
        }
      });
    }

    // 4. Notopedia / PDF Image container extraction
    if (CURRENT_SITE === "notopedia" || document.getElementById("pdfContainer")) {
      let scriptImages = [];
      const scripts = Array.from(document.querySelectorAll("script"));
      for (const sc of scripts) {
        const text = sc.textContent || "";
        if (text.includes("pdfImages") && (text.includes("pdftoimage") || text.includes("notopedia-uploads") || text.includes("index"))) {
          const m = text.match(/var\s+pdfImages\s*=\s*(\[.*?\]);/s);
          if (m) {
            try {
              scriptImages = JSON.parse(m[1]);
              break;
            } catch (e) {}
          }
        }
      }

      if (scriptImages.length > 0) {
        scriptImages.forEach((imgObj, idx) => {
          const pageNum = (typeof imgObj.id === "number") ? (imgObj.id + 1) : (idx + 1);
          const qId = `np-img-${imgObj.id !== undefined ? imgObj.id : idx}`;
          if (!seenKeys.has(qId) && imgObj.src) {
            seenKeys.add(qId);
            questions.push({
              id: qId,
              number: String(pageNum),
              marks: 1,
              category: "sa",
              body: `Question Paper Page ${pageNum}`,
              text: `Question Paper Page ${pageNum}`,
              options: [],
              hasImage: true,
              imageUrl: imgObj.src,
              imageData: null
            });
          }
        });
      }
    }

    // 5. Scribd Document Page & Question extraction
    if (CURRENT_SITE === "scribd") {
      unblurScribdDocument();
      const scribdQuestions = extractScribdPages();
      scribdQuestions.forEach((sq) => {
        const copy = { ...sq };
        delete copy._element;
        if (isValidQuestion(copy) && !seenKeys.has(copy.id)) {
          seenKeys.add(copy.id);
          questions.push(copy);
        }
      });
    }

    return questions;
  }

  function isExerciseHeading(text) {
    return /^(?:exercise|practice problems?|questions|oral questions|review questions|check your progress|test yourself|assignment|worksheet|in-text questions|ncert exercise|multiple choice|mcq|q\s*\d+|question\s*\d+)\b/i.test((text || "").trim());
  }

  function extractFormattedText(element) {
    if (!element) return "";
    const clone = element.cloneNode(true);
    clone.querySelectorAll("button, script, style, .btn, .icon, svg, [class*='badge'], [class*='timer'], [class*='arrow'], .accordion-header, .accordion-button").forEach(e => e.remove());
    transformMathElements(clone);

    clone.querySelectorAll("br").forEach(br => br.replaceWith(document.createTextNode("\n")));
    clone.querySelectorAll("p, div, li, tr, blockquote, h1, h2, h3, h4, h5, h6").forEach(block => {
      block.prepend(document.createTextNode("\n"));
      block.append(document.createTextNode("\n"));
    });

    return cleanExtractedText(clone.textContent || clone.innerText || "");
  }

  /**
   * Captures screen / canvas snapshot of Miro whiteboard for visual notes and OCR
   */
  async function captureMiroScreenSnapshot() {
    // 1. Try HTML5 / WebGL canvas toDataURL
    const canvas = document.querySelector('canvas.main-canvas, canvas[data-testid="canvas"], [data-testid*="canvas"] canvas, canvas');
    if (canvas && canvas.width > 50 && canvas.height > 50) {
      try {
        const dataUrl = canvas.toDataURL("image/png");
        if (dataUrl && dataUrl.length > 50) {
          return dataUrl;
        }
      } catch (e) {
        // Fall through to background screen capture
      }
    }

    // 2. Background captureVisibleTab fallback
    try {
      const resp = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ action: "captureScreen" }, resolve);
      });
      if (resp && resp.success && resp.dataUrl) {
        return resp.dataUrl;
      }
    } catch (e) {}

    return null;
  }

  /**
   * Synchronous canvas capture if available
   */
  function getMiroCanvasDataUrlSync() {
    const canvas = document.querySelector('canvas.main-canvas, canvas[data-testid="canvas"], [data-testid*="canvas"] canvas, canvas');
    if (canvas && canvas.width > 50 && canvas.height > 50) {
      try {
        const dataUrl = canvas.toDataURL("image/png");
        if (dataUrl && dataUrl.length > 50) return dataUrl;
      } catch (e) {}
    }
    return null;
  }

  /**
   * Dedicated Miro Whiteboard Extractor
   * Extracts sticky notes, cards, text blocks, frames, mind map nodes, and visual canvas notes
   */
  function extractMiroWhiteboardNotes(options = {}) {
    const onlyInViewport = !!options.onlyInViewport;
    const notes = [];
    const seenKeys = new Set();
    const meta = getPageMetadata();

    // 1. Identify Frames / Board Sections for context and grouping
    const frameElements = Array.from(document.querySelectorAll(
      '[data-element-type="frame"], [data-testid*="frame"], [class*="frame-container"], [class*="board-frame"], .frame-view, [class*="Frame"]'
    )).filter(el => !isIgnoredElement(el));

    const frames = frameElements.map(f => {
      const titleEl = f.querySelector(
        '.frame-header, .frame-title, [data-testid*="frame-title"], [class*="frameTitle"], h1, h2, h3, .title, strong'
      );
      const title = cleanExtractedText(titleEl ? titleEl.textContent : "") || "Whiteboard Section";
      let rect = null;
      try { rect = f.getBoundingClientRect(); } catch (e) {}
      return { el: f, title, rect };
    });

    // 2. Query all board elements
    const itemSelectors = [
      // Sticky notes
      '[data-element-type="sticker"]', '[data-testid*="sticky"]', '.sticky-note', '.canvas-sticky-note',
      '[class*="sticky-note"]', '.board-item-sticky', '[data-type="sticky-note"]', '.sticker-view',
      '[class*="sticker"]',
      // Cards
      '[data-element-type="card"]', '[data-testid*="card"]', '.card-content', '[class*="card_view"]',
      '.card-title', '[class*="card-view"]',
      // Text blocks & Draft.js editors
      '[data-element-type="text"]', '[data-testid*="text"]', '.text-content', '.text-block',
      '[class*="textNode"]', '[class*="board-text"]', '.public-DraftEditor-content', '[data-contents="true"]',
      // Shapes with text
      '[data-element-type="shape"]', '[data-testid*="shape"]', '.shape-text', '.shape-content', '[class*="shape_view"]',
      // Mind map nodes
      '[data-element-type="mindmap_node"]', '[data-testid*="mindmap"]', '.mindmap-node',
      // SVG text elements
      'svg text'
    ];

    let rawElements = Array.from(document.querySelectorAll(itemSelectors.join(", ")))
      .filter(el => !isIgnoredElement(el));

    // Filter out nested inner elements if ancestor container is already in rawElements
    const topElements = rawElements.filter(item => !rawElements.some(other => other !== item && other.contains(item)));

    topElements.forEach((el) => {
      if (onlyInViewport && !isElementInViewport(el)) {
        return;
      }

      // Check parent frame / section: DOM hierarchy first, then spatial containment
      let parentFrameTitle = "";
      for (const frame of frames) {
        if (frame.el.contains(el)) {
          parentFrameTitle = frame.title;
          break;
        }
      }
      if (!parentFrameTitle) {
        for (const frame of frames) {
          if (frame.rect && typeof el.getBoundingClientRect === "function") {
            try {
              const r = el.getBoundingClientRect();
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              if (cx >= frame.rect.left && cx <= frame.rect.right && cy >= frame.rect.top && cy <= frame.rect.bottom) {
                parentFrameTitle = frame.title;
                break;
              }
            } catch (e) {}
          }
        }
      }

      // Detect sticky note color or type tag
      let noteTypeTag = "";
      const isSticky = el.matches ? el.matches('[data-element-type="sticker"], [data-testid*="sticky"], .sticky-note, .canvas-sticky-note, [class*="sticky-note"], .sticker-view, [class*="sticker"]') : false;
      const isCard = el.matches ? el.matches('[data-element-type="card"], [data-testid*="card"], .card-content, [class*="card_view"]') : false;
      const isShape = el.matches ? el.matches('[data-element-type="shape"], [data-testid*="shape"], .shape-text, [class*="shape_view"]') : false;

      if (isSticky) {
        const colorAttr = el.getAttribute("data-color") || el.getAttribute("data-sticky-color") || "";
        const classNames = (el.className || "").toString().toLowerCase();
        let colorName = colorAttr;
        if (!colorName) {
          const colorMatch = classNames.match(/\b(yellow|green|blue|pink|cyan|orange|red|purple|gray|violet)\b/i);
          if (colorMatch) colorName = colorMatch[1];
        }
        noteTypeTag = colorName ? `[Sticky Note: ${colorName.charAt(0).toUpperCase() + colorName.slice(1)}]` : "[Sticky Note]";
      } else if (isCard) {
        noteTypeTag = "[Card]";
      } else if (isShape) {
        noteTypeTag = "[Concept Shape]";
      }

      // Extract text content
      let rawText = "";
      if (el.tagName && el.tagName.toLowerCase() === "text") {
        rawText = cleanExtractedText(el.textContent);
      } else {
        rawText = extractFormattedText(el);
      }

      const imgInfo = extractImageFromCard(el);
      if (rawText.length < 5 && !imgInfo.hasImage) {
        return;
      }

      // Extract lines & bullet points
      const lines = rawText.split("\n").map(l => l.trim()).filter(Boolean);
      let title = "";
      let body = "";
      const points = [];

      // Check if element has an explicit header or title element
      const explicitTitleEl = el.querySelector ? el.querySelector('h1, h2, h3, h4, .card-title, .title, strong, b') : null;
      if (explicitTitleEl && explicitTitleEl.textContent.trim().length >= 3) {
        title = cleanExtractedText(explicitTitleEl.textContent);
        const remainingLines = lines.filter(l => l !== title && !title.includes(l));
        body = remainingLines.join("\n");
        remainingLines.forEach(l => {
          if (l.length > 5) points.push(l.replace(/^[-•*]\s*/, ""));
        });
      } else if (lines.length > 0) {
        title = lines[0].replace(/^[-•*]\s*/, "");
        if (lines.length > 1) {
          const remainingLines = lines.slice(1);
          body = remainingLines.join("\n");
          remainingLines.forEach(l => {
            if (l.length > 5) points.push(l.replace(/^[-•*]\s*/, ""));
          });
        } else {
          body = title;
        }
      }

      // Prefix title with frame or sticky note tag if helpful
      let fullTitle = title;
      if (parentFrameTitle && !fullTitle.toLowerCase().includes(parentFrameTitle.toLowerCase())) {
        fullTitle = `[${parentFrameTitle}] ${fullTitle}`;
      } else if (noteTypeTag && !fullTitle.startsWith("[")) {
        fullTitle = `${noteTypeTag} ${fullTitle}`;
      }

      const fullNoteText = (fullTitle + "\n" + (body || points.join("\n"))).trim();
      const key = getNormalizedKey(fullNoteText);

      if ((fullNoteText.length >= 8 || imgInfo.hasImage) && !seenKeys.has(key)) {
        seenKeys.add(key);
        notes.push({
          id: `miro_${key ? key.substring(0, 32) : Date.now()}_${notes.length + 1}`,
          number: String(notes.length + 1),
          title: fullTitle || `Whiteboard Note ${notes.length + 1}`,
          body: body || fullTitle || points.join("\n"),
          text: body || fullTitle || points.join("\n"),
          points: points,
          category: "note",
          marks: 0,
          options: [],
          hasImage: imgInfo.hasImage,
          imageUrl: imgInfo.imageUrl,
          imageData: imgInfo.imageData,
          _element: el
        });
      }
    });

    // 3. Fallback: If 0 DOM notes extracted (e.g. pure canvas/WebGL whiteboard), capture canvas snapshot
    if (notes.length === 0) {
      const canvasData = getMiroCanvasDataUrlSync();
      if (canvasData) {
        notes.push({
          id: `miro_canvas_${Date.now()}`,
          number: "1",
          title: `${meta.chapter || "Miro Whiteboard"} — Screen Note`,
          body: `Visual whiteboard notes captured from screen.\n(Board: ${meta.chapter || "Miro Board"})`,
          text: `Visual whiteboard notes captured from screen.\n(Board: ${meta.chapter || "Miro Board"})`,
          points: ["Whiteboard screen snapshot ready for OCR & Paper Studio"],
          category: "note",
          marks: 0,
          options: [],
          hasImage: true,
          imageUrl: null,
          imageData: canvasData
        });
      }
    }

    return notes;
  }

  /**
   * Universal Study Notes Scraper
   * Extracts conceptual notes, chapter summaries, key definitions, formulas,
   * takeaways, and points to remember across all supported platforms (SuperTutor,
   * SolutionGyan, LearnCBSE, SelfStudys, EduRev, Notopedia, Scribd, Miro, KnowledgeBoat, etc.)
   */
  function extractStudyNotesFromPage() {
    if (CURRENT_SITE === "miro") {
      return extractMiroWhiteboardNotes({ onlyInViewport: false });
    }

    const notes = [];
    const seenKeys = new Set();

    const isSuperTutor = CURRENT_SITE === "supertutor";
    const activeTab = isSuperTutor ? getSuperTutorActiveTab() : "";
    const isExplicitNotesContext = 
      isSuperTutor ||
      window.location.href.includes("tab_name=study_notes") ||
      window.location.href.includes("study_notes") ||
      window.location.href.includes("tab_name=notes") ||
      window.location.href.includes("chapter_notes") ||
      activeTab === "study_notes" ||
      activeTab === "summary" ||
      activeTab === "flashcards" ||
      !!document.querySelector("#study_notes, #study-notes, [data-tab='study_notes'], .study-notes, .study-notes-container");

    // 1. Determine best content area prioritizing dedicated tab / notes container
    let contentArea = document.querySelector(
      '#study_notes, #study-notes, [data-tab="study_notes"], [id*="study_notes"], [id*="study-notes"], .tab-pane.active, .tab-pane.show, [role="tabpanel"]:not([hidden]), .study-notes-container, .study-notes, .notes-container'
    );
    if (!contentArea || contentArea.textContent.trim().length < 30) {
      contentArea = document.querySelector(
        '.syllabus-content, .syllabus-details, .syllabus-container, #__next main, main article, article, [role="main"], main, #content'
      );
    }
    if (!contentArea || contentArea.textContent.trim().length < 30) {
      contentArea = getContentContainer() || document.body;
    }
    if (!contentArea || contentArea.textContent.trim().length < 30) {
      contentArea = document.body;
    }

    // 2. Layer 1: Dedicated Cards, Accordions, and Topic Containers
    const cardSelectors = [
      // SuperTutor & Bootstrap Accordion items (including collapsed ones)
      '.accordion-item', '.accordion .card',
      // SuperTutor study notes & topic containers
      '.study-note-box', '.study-note-card', '.study-note', '.study_note',
      '.notes-box', '.notes-card', '.note-card', '.note-box', '.notes-item', '.note-item',
      '.topic-box', '.topic-card', '.subtopic-card', '.topic-item', '.subtopic-item', '.topic-section',
      // Bootstrap cards inside notes tab / container
      '#study_notes .card', '#study-notes .card', '.study-notes .card', '.tab-pane.active .card',
      // SuperTutor summary cards, takeaways, key points, clue boxes
      '.chapter-summary .summary-card', '.summary-card', '.summary-wrap-card',
      '.misconception-buster .takeaways-box', '.takeaways-box', '.key-points-remember', '.key-points', '.keypoints',
      '.revision-game-card .clue-box', '.flash-cards .card', '.flash-card', '.flashcard',
      // EduRev
      '.ed_doc', '.noteContent', '.chapterNotes', '.revisionNotes', '[class*="noteContent"]', '[class*="doc-content"]',
      // Notopedia & SelfStudys
      '.study-notes', '.theory-content', '.note-container', '.revision-notes', '#study-material',
      // Generic
      '[class*="concept-card"]', '[class*="note-card"]', '.alert-info', '.callout'
    ];

    let matchedCards = Array.from(contentArea.querySelectorAll(cardSelectors.join(", ")))
      .filter(el => !isIgnoredElement(el) && !el.classList.contains("hidden"));

    // Fallback to document.body if 0 cards matched in contentArea
    if (matchedCards.length === 0 && contentArea !== document.body) {
      matchedCards = Array.from(document.body.querySelectorAll(cardSelectors.join(", ")))
        .filter(el => !isIgnoredElement(el) && !el.classList.contains("hidden"));
    }

    const topCards = matchedCards.filter(c => !matchedCards.some(other => other !== c && other.contains(c)));

    topCards.forEach((card) => {
      // Check if card is a flashcard with front/back
      const frontEl = card.querySelector(".front, .card-front, [class*='front']");
      const backEl = card.querySelector(".back, .card-back, [class*='back']");

      let title = "";
      let body = "";
      const points = [];

      if (frontEl && backEl) {
        title = cleanExtractedText(frontEl.textContent);
        body = extractFormattedText(backEl);
        backEl.querySelectorAll("li").forEach(li => {
          const pt = cleanExtractedText(li.textContent);
          if (pt.length > 5) points.push(pt);
        });
      } else {
        const titleEl = card.querySelector(
          ".accordion-button, .accordion-header, h1, h2, h3, h4, h5, h6, .topic-title, .topic-name, .card-title, .card-header, .takeaways-title, .clue-title, .fw-bold, strong, b"
        );
        title = titleEl ? cleanExtractedText(titleEl.textContent) : `Key Concept ${notes.length + 1}`;

        const bodyContainer = card.querySelector(".accordion-body, .card-body, .note-details, .notes-text, .topic-content, .subtopic-content") || card;
        body = extractFormattedText(bodyContainer);

        bodyContainer.querySelectorAll("li").forEach(li => {
          const pt = cleanExtractedText(li.textContent);
          if (pt.length > 5) points.push(pt);
        });
      }

      if (title && body.startsWith(title)) {
        body = body.substring(title.length).trim();
      }

      // Check for images/diagrams
      const imgInfo = extractImageFromCard(card);

      const fullNoteText = (title + "\n" + body + "\n" + points.join("\n")).trim();
      const key = getNormalizedKey(fullNoteText);

      if (fullNoteText.length >= 20 && !seenKeys.has(key)) {
        seenKeys.add(key);
        notes.push({
          id: `note_${Date.now()}_${notes.length + 1}`,
          number: String(notes.length + 1),
          title: title.replace(/^Key Takeaway:\s*/i, "").replace(/^📌\s*/, "").trim(),
          body: body || points.join("\n"),
          text: body || points.join("\n"),
          points: points,
          category: "note",
          marks: 0,
          options: [],
          hasImage: imgInfo.hasImage,
          imageUrl: imgInfo.imageUrl,
          imageData: imgInfo.imageData,
          _element: card
        });
      }
    });

    // 3. Layer 2: Heading-based Topic Scanner
    if (notes.length === 0 || CURRENT_SITE === "solutiongyan" || CURRENT_SITE === "learncbse") {
      const theoryKeywords = /^(?:points\s+to\s+remember|key\s+concepts?|important\s+definitions?|important\s+terms?|summary|what\s+you\s+have\s+learnt|mind\s+map|quick\s+revision|overview|important\s+formulae?|basic\s+concepts?|things\s+to\s+remember|formulas?|definitions?|keywords?|something\s+to\s+know|concept\s+map|chapter\s+at\s+a\s+glance|law\s+of\s+[a-z\s]+|principle\s+of\s+[a-z\s]+|notes?\b)/i;

      let scanRoot = contentArea;
      const headingQuery = "h1, h2, h3, h4, h5, h6, strong.heading, b.heading, .topic-title, .topic-name, .topic-head, .accordion-header, .card-title, .fw-bold, strong, b";

      let headingCandidates = Array.from(
        scanRoot.querySelectorAll(headingQuery)
      ).filter(el => {
        if (isIgnoredElement(el)) return false;
        const text = cleanExtractedText(el.textContent);
        if (text.length < 3 || text.length > 150) return false;
        if (isExerciseHeading(text)) return false;
        if (/^(?:overview|flashcards?|practice|tests?|quiz|videos?|mind\s*maps?|syllabus|study\s*notes)$/i.test(text)) return false;

        if (isExplicitNotesContext) return true;
        return theoryKeywords.test(text);
      });

      if (headingCandidates.length === 0 && scanRoot !== document.body) {
        scanRoot = document.body;
        headingCandidates = Array.from(
          scanRoot.querySelectorAll(headingQuery)
        ).filter(el => {
          if (isIgnoredElement(el)) return false;
          const text = cleanExtractedText(el.textContent);
          if (text.length < 3 || text.length > 150) return false;
          if (isExerciseHeading(text)) return false;
          if (/^(?:overview|flashcards?|practice|tests?|quiz|videos?|mind\s*maps?|syllabus|study\s*notes)$/i.test(text)) return false;
          if (isExplicitNotesContext) return true;
          return theoryKeywords.test(text);
        });
      }

      headingCandidates.forEach((headingEl) => {
        const headingText = cleanExtractedText(headingEl.textContent);
        const points = [];
        const bodyParts = [];
        let attachedImage = null;

        let curr = null;
        if (/^H[1-6]$/i.test(headingEl.tagName)) {
          curr = headingEl.nextElementSibling;
          if (!curr && headingEl.parentElement && headingEl.parentElement !== scanRoot && headingEl.parentElement !== document.body) {
            curr = headingEl.parentElement.nextElementSibling;
          }
        } else if (headingEl.parentElement && (headingEl.parentElement.tagName === "P" || headingEl.parentElement.classList.contains("title")) && headingEl.parentElement.textContent.trim() === headingEl.textContent.trim()) {
          curr = headingEl.parentElement.nextElementSibling;
        } else {
          curr = headingEl.nextElementSibling || headingEl.parentElement?.nextElementSibling;
        }

        let count = 0;
        while (curr && count < 25) {
          count++;
          const tag = curr.tagName ? curr.tagName.toLowerCase() : "";
          const text = (curr.textContent || "").trim();

          // Stop if we hit next heading, an exercise, or container containing child headings
          if (/^h[1-4]$/i.test(tag) || isExerciseHeading(text) || curr.querySelector("h1, h2, h3, h4")) break;
          if (!isExplicitNotesContext && theoryKeywords.test(text) && curr !== headingEl) break;

          // Image check
          if (!attachedImage) {
            const imgInfo = extractImageFromCard(curr);
            if (imgInfo.hasImage) attachedImage = imgInfo;
          }

          // Extract list items
          if (curr.querySelectorAll("li").length > 0) {
            curr.querySelectorAll("li").forEach(li => {
              const pt = cleanExtractedText(li.textContent);
              if (pt.length > 5 && !isExerciseHeading(pt)) points.push(pt);
            });
          }

          // Extract paragraph and container text
          const cleaned = extractFormattedText(curr);
          if (cleaned.length > 5 && !isExerciseHeading(cleaned)) {
            bodyParts.push(cleaned);
          }

          curr = curr.nextElementSibling;
        }

        const fullBody = bodyParts.join("\n").trim() || points.join("\n").trim();
        const key = getNormalizedKey(headingText + fullBody);

        if (fullBody.length >= 20 && !seenKeys.has(key)) {
          seenKeys.add(key);
          notes.push({
            id: `note_${Date.now()}_${notes.length + 1}`,
            number: String(notes.length + 1),
            title: headingText.replace(/^📌\s*/, "").trim(),
            body: fullBody,
            text: fullBody,
            points: points,
            category: "note",
            marks: 0,
            options: [],
            hasImage: !!attachedImage,
            imageUrl: attachedImage ? attachedImage.imageUrl : null,
            imageData: attachedImage ? attachedImage.imageData : null,
            _element: headingEl
          });
        }
      });
    }

    // 4. Layer 3: Continuous Article / Markdown tab fallback
    if (notes.length === 0 && isExplicitNotesContext) {
      const notesContainer = document.querySelector(
        '#study_notes, #study-notes, [data-tab="study_notes"], .tab-pane.active, .tab-pane.show, [role="tabpanel"]:not([hidden]), .note-content, .notes-content, .chapter-notes, .syllabus-content'
      );
      if (notesContainer) {
        const text = extractFormattedText(notesContainer);
        if (text.length >= 30) {
          const meta = getPageMetadata();
          const title = `${meta.chapter || "Chapter"} — Study Notes`;
          notes.push({
            id: `note_${Date.now()}_1`,
            number: "1",
            title: title,
            body: text,
            text: text,
            points: [],
            category: "note",
            marks: 0,
            options: [],
            hasImage: false,
            imageUrl: null,
            imageData: null,
            _element: notesContainer
          });
        }
      }
    }

    // 5. Layer 4: Embedded PDF Detection
    if (notes.length === 0) {
      const pdfEl = document.querySelector('iframe[src*=".pdf"], embed[src*=".pdf"], object[data*=".pdf"], a[href*=".pdf"]');
      if (pdfEl) {
        const src = pdfEl.getAttribute("src") || pdfEl.getAttribute("data") || pdfEl.getAttribute("href");
        if (src) {
          const meta = getPageMetadata();
          notes.push({
            id: `note_pdf_${Date.now()}`,
            number: "1",
            title: `${meta.chapter || "Chapter"} — Study Notes (PDF Document)`,
            body: `Study notes document detected: ${src}`,
            text: `Study notes document detected: ${src}`,
            points: [`PDF Source: ${src}`],
            category: "note",
            marks: 0,
            options: [],
            hasImage: false,
            imageUrl: null,
            imageData: null,
            pdfUrl: src,
            _element: pdfEl
          });
        }
      }
    }

    return notes;
  }

  function isElementInViewport(el) {
    const rect = el.getBoundingClientRect();
    return (
      rect.top >= -150 &&
      rect.top <= (window.innerHeight || document.documentElement.clientHeight) + 150
    );
  }

  /**
   * Unblurs and unlocks reading on Scribd document viewers
   */
  function unblurScribdDocument() {
    // 1. Remove promo banners and blur overlays
    const overlays = document.querySelectorAll(
      ".page_blur_promo, .autogen_class_views_pdfs_page_blur_promo, .between_page_ads, .page_missing_explanation_inner, [class*='promo_button'], .page-blur-promo"
    );
    overlays.forEach(el => el.remove());

    // 2. Inject unblur stylesheet if not already injected
    if (!document.getElementById("scribd-unblur-styles")) {
      const style = document.createElement("style");
      style.id = "scribd-unblur-styles";
      style.textContent = `
        .page_blur_promo, .autogen_class_views_pdfs_page_blur_promo, .between_page_ads, [class*="promo_button"], .page-blur-promo {
          display: none !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
        .absimg {
          opacity: 1 !important;
          filter: none !important;
        }
        .text_layer {
          text-shadow: none !important;
          color: #1e293b !important;
          opacity: 1 !important;
          user-select: text !important;
          -webkit-user-select: text !important;
        }
        .page, .document_page, .newpage, .outer_page_container, [data-page-number] {
          filter: none !important;
          opacity: 1 !important;
        }
        ::selection {
          background: #bfdbfe !important;
          color: #1e3a8a !important;
        }
      `;
      document.head.appendChild(style);
    }

    // 3. Directly remove blur filters from existing DOM nodes
    const blurredNodes = document.querySelectorAll(".page, .document_page, .newpage, .text_layer, .absimg, [data-page-number]");
    blurredNodes.forEach(node => {
      node.style.filter = "none";
      if (node.classList?.contains("absimg")) {
        node.style.opacity = "1";
      }
      if (node.classList?.contains("text_layer")) {
        node.style.textShadow = "none";
        node.style.color = "#1e293b";
        node.style.userSelect = "text";
      }
    });
  }

  /**
   * Extracts pages, text layer questions, and high-res page images from Scribd
   */
  function extractScribdPages() {
    const questions = [];
    const seenIds = new Set();
    const pageElements = Array.from(document.querySelectorAll(
      '.document_scroller .page, .document_column .page, [data-page-number], .document_page, .newpage, .outer_page_container > div'
    ));

    const docIdMatch = window.location.pathname.match(/(?:document|embeds)\/(\d+)/);
    const docId = docIdMatch ? docIdMatch[1] : "scribd";

    if (pageElements.length > 0) {
      pageElements.forEach((el, idx) => {
        const pageNum = el.getAttribute("data-page-number") || String(idx + 1);

        // High-res Image URL detection
        let imgUrl = null;
        const imgEl = el.querySelector("img.absimg, img.orig_doc_image, img[src*='scribdassets.com'], img");
        if (imgEl) {
          const rawSrc = imgEl.getAttribute("src") || imgEl.getAttribute("data-src") || "";
          if (rawSrc && !rawSrc.includes("spacer.png") && !rawSrc.includes("transparent.png")) {
            imgUrl = rawSrc.replace(/\/\d+x\d+\//, "/original/");
          }
        }

        // Text layer extraction
        const textLayer = el.querySelector(".text_layer");
        const textContent = textLayer ? cleanExtractedText(textLayer.innerText || textLayer.textContent || "") : "";

        // Check if text layer contains numbered questions
        const lines = textContent.split(/\n+/).map(l => l.trim()).filter(Boolean);
        let foundQuestionsOnPage = 0;

        for (let line of lines) {
          const qm = line.match(/^(\d+)[.)]\s+(.{6,})/);
          if (qm) {
            foundQuestionsOnPage++;
            const qId = `scribd_${docId}_p${pageNum}_q${qm[1]}`;
            if (!seenIds.has(qId)) {
              seenIds.add(qId);
              questions.push({
                id: qId,
                number: qm[1],
                body: qm[2].trim(),
                category: "sa",
                marks: 2,
                hasImage: !!imgUrl,
                imageUrl: imgUrl,
                options: [],
                _element: el
              });
            }
          }
        }

        // If no distinct numbered questions were found, capture page as document scan card
        if (foundQuestionsOnPage === 0) {
          const qId = `scribd_${docId}_page_${pageNum}`;
          if (!seenIds.has(qId)) {
            seenIds.add(qId);
            questions.push({
              id: qId,
              number: String(pageNum),
              body: textContent.length > 10 ? textContent : `Scribd Document - Page ${pageNum}`,
              category: "la",
              marks: 5,
              hasImage: !!imgUrl,
              imageUrl: imgUrl,
              options: [],
              _element: el
            });
          }
        }
      });
    } else {
      // Fallback: search for direct image layers
      const rawImgs = Array.from(document.querySelectorAll("img.absimg, img.orig_doc_image, img[src*='scribdassets.com/img/document']"));
      rawImgs.forEach((img, idx) => {
        const rawSrc = img.getAttribute("src") || img.getAttribute("data-src") || "";
        if (rawSrc && !rawSrc.includes("spacer.png")) {
          const highRes = rawSrc.replace(/\/\d+x\d+\//, "/original/");
          const qId = `scribd_${docId}_img_${idx + 1}`;
          if (!seenIds.has(qId)) {
            seenIds.add(qId);
            questions.push({
              id: qId,
              number: String(idx + 1),
              body: `Scribd Page Scan ${idx + 1}`,
              category: "la",
              marks: 5,
              hasImage: true,
              imageUrl: highRes,
              options: [],
              _element: img
            });
          }
        }
      });
    }

    return questions;
  }

  // ─── Basket Management ──────────────────────────────────────

  async function loadBasket() {
    const stored = (await chrome.storage.local.get(["questionBasket", "autoCollectEnabled"])) || {};
    basket = stored.questionBasket || [];
    // Clean any corrupt bookmark/profile item that may have leaked into existing basket
    basket = basket.filter(q => isValidQuestion(q));

    if (typeof stored.autoCollectEnabled !== "undefined") {
      autoCollectEnabled = stored.autoCollectEnabled;
    }
    updateDockUI();
  }

  async function saveBasket() {
    await chrome.storage.local.set({
      questionBasket: basket,
      autoCollectEnabled: autoCollectEnabled
    });
    updateDockUI();
  }

  function addQuestionToBasket(q, silent = false) {
    if (!isValidQuestion(q)) return false;

    // Check duplicate by normalized key or body
    const exists = basket.some(item => item.id === q.id || getNormalizedKey(item.body, item.number, item.options) === q.id);
    if (exists) return false;

    const meta = getPageMetadata();
    q.subject = meta.subject;
    q.grade = meta.grade;
    q.chapter = meta.chapter || meta.exercise;
    q.addedAt = Date.now();

    basket.push(q);
    saveBasket();

    if (!silent) {
      if (q.category === "note") {
        showToast(`✓ Added Study Note: ${q.title || "Key Concept"}`);
      } else {
        showToast(`✓ Added to Paper: Q${q.number}`);
      }
    }
    return true;
  }

  function removeQuestionFromBasket(id) {
    basket = basket.filter(q => q.id !== id);
    saveBasket();
    renderDrawerItems();
    showToast("Question removed");
  }

  async function clearBasket() {
    basket = [];
    await chrome.storage.local.set({ questionBasket: [] });
    await chrome.storage.local.remove(["lastExport"]);
    updateDockUI();
    renderDrawerItems();
    showToast("Question basket & paper cleared");
  }

  // ─── Auto-Capture Observer ──────────────────────────────────

  function checkAndAutoCapture() {
    if (!autoCollectEnabled) return;

    const currentQ = extractCurrentScreenQuestion();
    if (currentQ && currentQ.id !== lastCapturedKey) {
      const added = addQuestionToBasket(currentQ);
      if (added) {
        lastCapturedKey = currentQ.id;
      }
    }
  }

  // ─── Sequential Auto-Next Runner ────────────────────────────

  function findNextButton() {
    // SuperTutor specific next button
    if (CURRENT_SITE === "supertutor") {
      const stNext = document.querySelector('.question-area .btn-box .yellow-btn-arrow.btn.next, .question-area .btn-box .yellow-btn-arrow, .yellow-btn-arrow.btn.next, .yellow-btn-arrow.btn, .btn-box .next');
      if (stNext) return stNext;
    }

    // Embibe specific next / save & next button or palette navigation
    if (CURRENT_SITE === "embibe") {
      const embibeNext = document.querySelector(
        'button[data-testid*="save-next"], [data-testid*="next-button"], button[class*="saveAndNext"], button[class*="save-next"], [class*="saveNext"], [class*="btnSaveNext"], .save-next, .btn-save-next'
      );
      if (embibeNext) return embibeNext;

      const embibeButtons = Array.from(document.querySelectorAll('button, [role="button"], a.btn'));
      for (const btn of embibeButtons) {
        const text = (btn.textContent || "").trim().toLowerCase();
        if (
          text === "save & next" ||
          text === "save and next" ||
          text.includes("save & next") ||
          text.includes("save and next") ||
          text === "next" ||
          text.includes("next question")
        ) {
          if (!text.includes("prev") && !text.includes("review") && !text.includes("clear")) {
            return btn;
          }
        }
      }

      // Palette navigation fallback: if no next button, click next question tile in question palette
      const paletteBtns = Array.from(document.querySelectorAll(
        '.question-palette button, [class*="questionPalette"] button, [class*="palette"] button, [data-testid*="palette"] button, [class*="question-palette-item"], [class*="paletteItem"], [class*="palette-item"]'
      ));
      if (paletteBtns.length > 0) {
        const activeIdx = paletteBtns.findIndex(b => b.classList.contains("active") || b.getAttribute("aria-current") === "true" || b.getAttribute("data-selected") === "true");
        if (activeIdx >= 0 && activeIdx + 1 < paletteBtns.length) {
          return paletteBtns[activeIdx + 1];
        }
      }
    }

    const links = Array.from(document.querySelectorAll('a, button'));
    for (const link of links) {
      const t = (link.textContent || "").trim().toLowerCase();
      const href = link.getAttribute("href") || "";
      if (
        (t === "next" || t.includes("next question") || t.includes("next »") || t.endsWith("»") || link.classList.contains("yellow-btn-arrow")) &&
        !t.includes("prev") &&
        (href.includes("/solutions/") || href.includes("/question/") || link.tagName === "BUTTON")
      ) {
        return link;
      }
    }
    return null;
  }

  function runAutoCycleNext() {
    isAutoCycling = true;
    updateDockUI();

    const q = extractCurrentScreenQuestion();
    if (q) addQuestionToBasket(q, true);

    const nextBtn = findNextButton();
    if (nextBtn) {
      showToast("Capturing & advancing to next...");
      setTimeout(() => {
        nextBtn.click();
      }, 700);
    } else {
      isAutoCycling = false;
      updateDockUI();
      showToast("✓ Reached end of exercise questions!");
    }
  }

  // ─── Compilation to DOCX / Studio ───────────────────────────

  function openStudioTab(autodownload = "", pdfUrl = "") {
    const autoParam = autodownload ? `?autodownload=${autodownload}` : "";
    const pdfParam = pdfUrl ? (autoParam ? `&pdfUrl=${encodeURIComponent(pdfUrl)}` : `?pdfUrl=${encodeURIComponent(pdfUrl)}`) : "";
    const targetUrl = chrome.runtime.getURL(`preview.html${autoParam}${pdfParam}`);
    let opened = false;

    try {
      chrome.runtime.sendMessage({
        action: "openPreview",
        autodownload: autodownload,
        pdfUrl: pdfUrl
      }, (resp) => {
        if (chrome.runtime.lastError || !resp || !resp.success) {
          if (!opened) {
            opened = true;
            window.open(targetUrl, "_blank");
          }
        } else {
          opened = true;
        }
      });
    } catch (e) {
      if (!opened) {
        opened = true;
        window.open(targetUrl, "_blank");
      }
    }

    // Safety fallback: if background didn't reply in 400ms, open directly
    setTimeout(() => {
      if (!opened) {
        opened = true;
        window.open(targetUrl, "_blank");
      }
    }, 400);
  }

  function isValidPdfCandidate(urlStr) {
    if (!urlStr || typeof urlStr !== "string") return false;
    const clean = urlStr.trim().toLowerCase();
    if (clean === "header" || clean === "pagetop" || clean === "pagebottom" || clean === "sidebarimage" || clean === "sidebarlink") {
      return false;
    }
    if (clean.includes("/sitepdfs/")) {
      return /\/sitepdfs\/[a-zA-Z0-9_-]{4,}/i.test(clean);
    }
    if (clean.endsWith(".pdf") || clean.includes(".pdf?") || clean.includes(".pdf#") || clean.includes("drive.google.com")) {
      return true;
    }
    return false;
  }

  function detectPagePdfLinks() {
    const foundUrls = [];

    // 1. Check for flipbook viewers or embedded PDF containers (.PDFFlip, #PDFF, [source], [data-source], [data-pdfurl])
    const flipElements = document.querySelectorAll(
      '.PDFFlip[source], #PDFF[source], [source*="/sitepdfs/"], [data-source*="/sitepdfs/"], [source*=".pdf"], [data-source*=".pdf"], [source*="drive.google"], [data-pdfurl]'
    );
    flipElements.forEach(el => {
      const src = el.getAttribute("source") || el.getAttribute("data-source") || el.getAttribute("data-pdfurl");
      if (isValidPdfCandidate(src)) {
        try {
          foundUrls.push(new URL(src, window.location.href).href);
        } catch (e) {}
      }
    });

    // 2. Check canonical or alternate link tags pointing to PDF or sitepdfs
    const metaLinks = document.querySelectorAll('link[rel="canonical"][href*=".pdf"], link[rel="alternate"][href*=".pdf"], link[rel="canonical"][href*="/sitepdfs/"]');
    metaLinks.forEach(link => {
      const href = link.getAttribute("href");
      if (isValidPdfCandidate(href)) {
        try {
          foundUrls.push(new URL(href, window.location.href).href);
        } catch (e) {}
      }
    });

    // 3. Check iframe / embed / object pointing to PDF or sitepdfs
    const embedElements = document.querySelectorAll('iframe[src*=".pdf"], embed[src*=".pdf"], object[data*=".pdf"], iframe[src*="/sitepdfs/"]');
    embedElements.forEach(el => {
      const src = el.getAttribute("src") || el.getAttribute("data");
      if (isValidPdfCandidate(src)) {
        try {
          foundUrls.push(new URL(src, window.location.href).href);
        } catch (e) {}
      }
    });

    // 4. Check anchor links
    const links = Array.from(document.querySelectorAll('a[href*=".pdf"], a[id*="pyq-hide"], a[href$=".pdf"], a[href*="/sitepdfs/"], a[data-href*=".pdf"]'));
    links.forEach(a => {
      try {
        const href = a.getAttribute("href") || a.getAttribute("data-href");
        if (isValidPdfCandidate(href)) {
          foundUrls.push(new URL(href, window.location.href).href);
        }
      } catch (e) {}
    });

    // 5. In-page script detection for SelfStudys textbook solutions or dynamic sitepdfs
    if (CURRENT_SITE === "selfstudys" || foundUrls.length === 0) {
      const scripts = Array.from(document.querySelectorAll("script"));
      for (const sc of scripts) {
        const txt = sc.textContent || "";
        if (txt.includes("sitepdfs") || txt.includes("downloadFile") || txt.includes("pdf_path")) {
          const m = txt.match(/https:\/\/www\.selfstudys\.com\/sitepdfs\/[a-zA-Z0-9_-]{4,}/i) ||
                    txt.match(/["'](\/sitepdfs\/[a-zA-Z0-9_-]{4,})["']/i) ||
                    txt.match(/pdf_path\s*:\s*["']([^"']+)["']/i) ||
                    txt.match(/downloadFile\(["']([^"']+)["']\)/i);
          if (m) {
            const candidate = m[1] || m[0];
            if (isValidPdfCandidate(candidate)) {
              try {
                foundUrls.push(new URL(candidate, window.location.href).href);
                if (foundUrls.length > 0) break;
              } catch (e) {}
            }
          }
        }
      }
    }

    return [...new Set(foundUrls)];
  }

  async function compileBasketToDOCX() {
    if (basket.length === 0) {
      showToast("Basket is empty! View a question to add it.");
      return;
    }

    showToast(`Compiling ${basket.length} questions into DOCX...`);
    const meta = getPageMetadata();

    const exportData = {
      metadata: meta,
      questions: basket,
      scrapedAt: new Date().toISOString(),
      questionCount: basket.length
    };

    try {
      await chrome.storage.local.set({ lastExport: exportData });
    } catch (storageErr) {
      console.warn("Storage set error, attempting lightweight export:", storageErr);
      const lightweightExport = {
        ...exportData,
        questions: exportData.questions.map(q => {
          const c = { ...q };
          if (c.imageData && c.imageData.length > 300000) {
            delete c.imageData; // preserve imageUrl
          }
          return c;
        })
      };
      await chrome.storage.local.set({ lastExport: lightweightExport }).catch(e => console.error(e));
    }

    // Open Paper Studio and trigger auto-download
    openStudioTab("docx");
  }

  // ─── Floating Collector Dock UI ─────────────────────────────

  function injectDock() {
    if (document.getElementById("kb-collector-dock")) return;

    let siteBadge = "KB";
    let siteSubtitle = "KnowledgeBoat mode";
    if (CURRENT_SITE === "supertutor") {
      siteBadge = "ST";
      siteSubtitle = "SuperTutor mode";
    } else if (CURRENT_SITE === "embibe") {
      siteBadge = "EB";
      siteSubtitle = "Embibe mode";
    } else if (CURRENT_SITE === "miro") {
      siteBadge = "MI";
      siteSubtitle = "Miro Whiteboard mode";
    } else if (CURRENT_SITE === "selfstudys") {
      siteBadge = "SS";
      siteSubtitle = "SelfStudys mode";
    } else if (CURRENT_SITE === "scribd") {
      siteBadge = "SC";
      siteSubtitle = "Scribd mode";
    } else if (CURRENT_SITE === "notopedia") {
      siteBadge = "NP";
      siteSubtitle = "Notopedia mode";
    } else if (CURRENT_SITE === "edurev") {
      siteBadge = "ER";
      siteSubtitle = "EduRev mode";
    } else if (CURRENT_SITE === "solutiongyan") {
      siteBadge = "SG";
      siteSubtitle = "SolutionGyan mode";
    } else if (CURRENT_SITE === "learncbse") {
      siteBadge = "CBSE";
      siteSubtitle = "LearnCBSE mode";
    } else if (CURRENT_SITE === "pyq_group" || CURRENT_SITE === "icseonline") {
      const host = window.location.hostname.toLowerCase();
      if (host.includes("icse")) {
        siteBadge = "ICSE";
        siteSubtitle = "ICSE Online mode";
      } else if (host.includes("cbse")) {
        siteBadge = "CBSE";
        siteSubtitle = "CBSE Online mode";
      } else if (host.includes("upboard")) {
        siteBadge = "UP";
        siteSubtitle = "UP Board mode";
      } else if (host.includes("mpboard")) {
        siteBadge = "MP";
        siteSubtitle = "MP Board mode";
      } else if (host.includes("bseb") || host.includes("bihar")) {
        siteBadge = "BSEB";
        siteSubtitle = "Bihar Board mode";
      } else if (host.includes("odisha") || host.includes("chse")) {
        siteBadge = "CHSE";
        siteSubtitle = "Odisha Board mode";
      } else {
        siteBadge = "PYQ";
        siteSubtitle = "PYQ Network mode";
      }
    }

    const dock = document.createElement("div");
    dock.id = "kb-collector-dock";
    dock.innerHTML = `
      <div class="kb-dock-card">
        <div class="kb-dock-header" id="kb-dock-header-drag" title="Click and drag to move anywhere">
          <div class="kb-dock-title">
            <span class="kb-dock-drag-hint">⋮⋮</span>
            <span class="kb-dock-logo">${siteBadge}</span>
            <div>
              <div class="kb-dock-name">Paper Collector</div>
              <div class="kb-dock-site-sub" style="font-size: 10px; color: #94a3b8; font-weight: 500;">${siteSubtitle}</div>
              <div id="kb-dock-count" class="kb-dock-badge">0 Questions Added</div>
            </div>
          </div>
          <button id="kb-dock-toggle-btn" class="kb-dock-icon-btn" title="Minimize / Expand">▾</button>
        </div>

        <div id="kb-dock-body" class="kb-dock-body">
          <div class="kb-dock-controls">
            <label class="kb-toggle-label" title="Automatically add questions as you view them on screen">
              <input type="checkbox" id="kb-auto-toggle" ${autoCollectEnabled ? "checked" : ""}>
              <span>Auto-Collect on Screen</span>
            </label>
          </div>

          <div class="kb-dock-actions-grid">
            <button id="kb-btn-add-current" class="kb-dock-btn kb-dock-btn-secondary" title="Capture the question currently visible in viewport">
              + Add Current
            </button>
            <button id="kb-btn-add-all-page" class="kb-dock-btn kb-dock-btn-secondary" title="Add all questions on this page">
              + Add All Page
            </button>
          </div>

          <div class="kb-dock-actions-row">
            <button id="kb-btn-auto-next" class="kb-dock-btn kb-dock-btn-secondary" title="Advance to next question and capture">
              ⏩ Next & Scrape
            </button>
            <button id="kb-btn-view-basket" class="kb-dock-btn kb-dock-btn-secondary" title="View, edit, or remove collected questions">
              📋 Basket (<span id="kb-btn-count">0</span>)
            </button>
          </div>

          <button id="kb-btn-compile-docx" class="kb-dock-btn kb-dock-btn-primary" title="Compile all collected questions into universal DOCX">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
            </svg>
            Compile to DOCX
          </button>

          <button id="kb-btn-open-studio-dock" class="kb-dock-btn kb-dock-btn-secondary full-width" style="margin-top: 6px;" title="Open full Paper Studio in new tab">
            📄 Open Paper Studio
          </button>
          <button id="kb-btn-scrape-notes-dock" class="kb-dock-btn full-width" style="margin-top: 6px; background: rgba(16, 185, 129, 0.2); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.4); font-weight: 600;" title="Extract all study notes, key concepts, formulas, and chapter summaries from this page">
            📖 Extract Study Notes
          </button>
          <button id="kb-btn-capture-miro-dock" class="kb-dock-btn full-width hidden" style="margin-top: 6px; background: rgba(245,130,32,0.2); color: #f58220; border: 1px solid rgba(245,130,32,0.4); font-weight: 600;" title="Capture visible whiteboard screen as a visual study note">
            📸 Capture Screen Note
          </button>
          <button id="kb-btn-unblur-dock" class="kb-dock-btn full-width hidden" style="margin-top: 6px; background: rgba(245,130,32,0.2); color: #f58220; border: 1px solid rgba(245,130,32,0.4); font-weight: 600;" title="Unblur and unlock Scribd reader pages">
            👁️ Unblur Reader
          </button>
          <button id="kb-btn-extract-pdf-dock" class="kb-dock-btn full-width hidden" style="margin-top: 6px; background: rgba(56,189,248,0.2); color: #38bdf8; border: 1px solid rgba(56,189,248,0.4); font-weight: 600;" title="Extract questions from detected question paper PDF in Paper Studio">
            📥 Extract Linked PDF
          </button>
        </div>
      </div>

      <div id="kb-basket-drawer" class="kb-drawer hidden">
        <div class="kb-drawer-header">
          <h3>Question Basket (<span id="kb-drawer-count">0</span>)</h3>
          <div class="kb-drawer-header-actions">
            <button id="kb-btn-clear-basket" class="kb-drawer-link-btn" title="Clear all questions">Clear All</button>
            <button id="kb-drawer-close" class="kb-drawer-close-btn">&times;</button>
          </div>
        </div>
        <div id="kb-drawer-list" class="kb-drawer-list"></div>
        <div class="kb-drawer-footer">
          <button id="kb-drawer-compile" class="kb-dock-btn kb-dock-btn-primary full-width">
            Compile All into DOCX
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(dock);

    // Show PDF extraction button if page has question paper PDFs or is Scribd
    const pdfLinks = detectPagePdfLinks();
    const extractPdfBtn = document.getElementById("kb-btn-extract-pdf-dock");
    const unblurBtn = document.getElementById("kb-btn-unblur-dock");

    if (CURRENT_SITE === "scribd") {
      if (extractPdfBtn) {
        extractPdfBtn.classList.remove("hidden");
        extractPdfBtn.textContent = "📥 Import Document to Studio";
        extractPdfBtn.addEventListener("click", async () => {
          showToast("Importing Scribd document pages into Studio...");
          unblurScribdDocument();
          const pages = extractScribdPages();
          if (pages.length === 0) {
            showToast("No pages detected yet. Scroll down through document to render pages.");
            return;
          }
          const meta = getPageMetadata();
          const exportData = {
            metadata: meta,
            questions: pages.map(p => { const copy = { ...p }; delete copy._element; return copy; }),
            scrapedAt: new Date().toISOString(),
            questionCount: pages.length
          };
          await chrome.storage.local.set({
            lastExport: exportData,
            questionBasket: exportData.questions
          });
          openStudioTab();
        });
      }
      if (unblurBtn) {
        unblurBtn.classList.remove("hidden");
        unblurBtn.addEventListener("click", () => {
          unblurScribdDocument();
        });
      }
    } else if (extractPdfBtn && pdfLinks.length > 0) {
      extractPdfBtn.classList.remove("hidden");
      extractPdfBtn.textContent = CURRENT_SITE === "selfstudys" ? "📥 Import PDF to Studio" : "📥 Extract Linked PDF";
      extractPdfBtn.addEventListener("click", () => {
        openStudioTab("", pdfLinks[0]);
      });
    }

    if (CURRENT_SITE === "miro") {
      const notesBtn = document.getElementById("kb-btn-scrape-notes-dock");
      if (notesBtn) notesBtn.textContent = "📖 Extract Whiteboard Notes";
      const captureScreenBtn = document.getElementById("kb-btn-capture-miro-dock");
      if (captureScreenBtn) {
        captureScreenBtn.classList.remove("hidden");
        captureScreenBtn.addEventListener("click", async () => {
          showToast("Capturing whiteboard screen snapshot...");
          const meta = getPageMetadata();
          const dataUrl = await captureMiroScreenSnapshot();
          const note = {
            id: `miro_screen_${Date.now()}`,
            number: String(basket.length + 1),
            title: `${meta.chapter || "Miro Whiteboard"} — Screen Note ${basket.length + 1}`,
            body: `Whiteboard notes captured from screen.\n(Board: ${meta.chapter || "Miro Board"})`,
            text: `Whiteboard notes captured from screen.\n(Board: ${meta.chapter || "Miro Board"})`,
            points: ["Whiteboard screen snapshot ready for OCR & Paper Studio"],
            category: "note",
            marks: 0,
            options: [],
            hasImage: !!dataUrl,
            imageUrl: null,
            imageData: dataUrl
          };
          const added = addQuestionToBasket(note);
          if (added) {
            showToast("Whiteboard screen captured to basket!");
          } else {
            showToast("Screen note already in basket!");
          }
        });
      }
    }

    document.getElementById("kb-auto-toggle").addEventListener("change", (e) => {
      autoCollectEnabled = e.target.checked;
      saveBasket();
      if (autoCollectEnabled) {
        checkAndAutoCapture();
        showToast("Auto-collect enabled");
      } else {
        showToast("Auto-collect paused");
      }
    });

    document.getElementById("kb-btn-add-current").addEventListener("click", () => {
      const q = extractCurrentScreenQuestion();
      if (q) {
        const added = addQuestionToBasket(q);
        if (!added) showToast("This question is already in your basket");
      } else {
        showToast("No valid question detected in view. Scroll to a question.");
      }
    });

    document.getElementById("kb-btn-add-all-page").addEventListener("click", () => {
      const allQ = scrapeAllQuestionsOnPage();
      let count = 0;
      allQ.forEach(q => {
        if (addQuestionToBasket(q, true)) count++;
      });
      showToast(`Added ${count} questions to paper basket!`);
    });

    const scrapeNotesBtn = document.getElementById("kb-btn-scrape-notes-dock");
    if (scrapeNotesBtn) {
      scrapeNotesBtn.addEventListener("click", () => {
        showToast("Scanning page for study notes & concepts...");
        const notes = extractStudyNotesFromPage();
        if (notes.length === 0) {
          showToast("No study notes or theory sections detected on this page.");
          return;
        }
        let addedCount = 0;
        notes.forEach(note => {
          if (addQuestionToBasket(note, true)) {
            addedCount++;
          }
        });
        updateDockUI();
        renderDrawerItems();
        if (addedCount === 0 && notes.length > 0) {
          showToast(`ℹ All ${notes.length} Study Notes are already in your basket.`);
        } else {
          showToast(`✓ Added ${addedCount} Study Notes to Paper!`);
        }
      });
    }

    document.getElementById("kb-btn-auto-next").addEventListener("click", runAutoCycleNext);
    document.getElementById("kb-btn-compile-docx").addEventListener("click", compileBasketToDOCX);
    document.getElementById("kb-drawer-compile").addEventListener("click", compileBasketToDOCX);
    document.getElementById("kb-btn-open-studio-dock").addEventListener("click", () => openStudioTab());
    document.getElementById("kb-btn-view-basket").addEventListener("click", openDrawer);
    document.getElementById("kb-drawer-close").addEventListener("click", closeDrawer);
    document.getElementById("kb-btn-clear-basket").addEventListener("click", clearBasket);

    document.getElementById("kb-dock-toggle-btn").addEventListener("click", () => {
      const body = document.getElementById("kb-dock-body");
      const btn = document.getElementById("kb-dock-toggle-btn");
      if (body.classList.contains("hidden")) {
        body.classList.remove("hidden");
        btn.textContent = "▾";
      } else {
        body.classList.add("hidden");
        btn.textContent = "▴";
      }
    });

    // Restore saved position or default to safe top-right
    restoreDockPosition(dock);

    // Make header draggable
    const dragHandle = document.getElementById("kb-dock-header-drag");
    makeDraggable(dock, dragHandle);
  }

  /**
   * Make an element draggable by a handle with viewport bounds
   */
  function makeDraggable(element, handle) {
    let isDragging = false;
    let startX = 0, startY = 0;
    let initialLeft = 0, initialTop = 0;

    handle.addEventListener("mousedown", (e) => {
      if (e.target.closest("button") || e.target.closest("input")) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;

      const rect = element.getBoundingClientRect();
      initialLeft = rect.left;
      initialTop = rect.top;

      element.style.right = "auto";
      element.style.bottom = "auto";
      element.style.left = initialLeft + "px";
      element.style.top = initialTop + "px";

      function onMouseMove(moveEvent) {
        if (!isDragging) return;
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;

        let newLeft = initialLeft + dx;
        let newTop = initialTop + dy;

        const maxLeft = window.innerWidth - element.offsetWidth - 10;
        const maxTop = window.innerHeight - element.offsetHeight - 10;

        newLeft = Math.max(10, Math.min(newLeft, maxLeft));
        newTop = Math.max(10, Math.min(newTop, maxTop));

        element.style.left = newLeft + "px";
        element.style.top = newTop + "px";
      }

      function onMouseUp() {
        if (!isDragging) return;
        isDragging = false;
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);

        try {
          localStorage.setItem("kb_dock_pos", JSON.stringify({
            left: element.offsetLeft,
            top: element.offsetTop
          }));
        } catch {}
      }

      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    });
  }

  function restoreDockPosition(element) {
    try {
      const saved = localStorage.getItem("kb_dock_pos");
      if (saved) {
        const pos = JSON.parse(saved);
        if (pos && typeof pos.left === "number" && typeof pos.top === "number") {
          const maxLeft = window.innerWidth - 320;
          const maxTop = window.innerHeight - 100;
          const left = Math.max(10, Math.min(pos.left, maxLeft));
          const top = Math.max(10, Math.min(pos.top, maxTop));

          element.style.right = "auto";
          element.style.bottom = "auto";
          element.style.left = left + "px";
          element.style.top = top + "px";
          return;
        }
      }
    } catch {}

    // Safe default: top: 140px, right: 24px (never covers bottom next button)
    element.style.top = "140px";
    element.style.right = "24px";
    element.style.bottom = "auto";
  }

  function updateDockUI() {
    const countBadge = document.getElementById("kb-dock-count");
    const btnCount = document.getElementById("kb-btn-count");
    const drawerCount = document.getElementById("kb-drawer-count");

    const len = basket.length;
    const noteCount = basket.filter(b => b.category === "note").length;
    const qCount = len - noteCount;
    let text = `${len} Item${len !== 1 ? "s" : ""} Added`;
    if (noteCount > 0 && qCount > 0) {
      text = `${qCount} Qs + ${noteCount} Notes`;
    } else if (noteCount > 0) {
      text = `${noteCount} Note${noteCount !== 1 ? "s" : ""} Added`;
    } else {
      text = `${len} Question${len !== 1 ? "s" : ""} Added`;
    }

    if (countBadge) countBadge.textContent = text;
    if (btnCount) btnCount.textContent = String(len);
    if (drawerCount) drawerCount.textContent = String(len);
  }

  function openDrawer() {
    renderDrawerItems();
    document.getElementById("kb-basket-drawer").classList.remove("hidden");
  }

  function closeDrawer() {
    document.getElementById("kb-basket-drawer").classList.add("hidden");
  }

  function renderDrawerItems() {
    const list = document.getElementById("kb-drawer-list");
    if (!list) return;
    list.innerHTML = "";

    if (basket.length === 0) {
      list.innerHTML = `<div class="kb-drawer-empty">Your basket is empty.<br>Browse questions on screen to collect them.</div>`;
      return;
    }

    basket.forEach((q, idx) => {
      const item = document.createElement("div");
      item.className = "kb-drawer-item";

      const isNote = q.category === "note";
      const itemNumDisplay = isNote ? "📌" : (q.number || idx + 1);
      let noteBadge = "";
      if (isNote) {
        noteBadge = `<span style="font-size: 9.5px; background: rgba(16, 185, 129, 0.2); color: #10b981; padding: 1px 5px; border-radius: 4px; margin-left: 6px;">[Study Note]</span>`;
      }

      let optionsPreview = "";
      if (q.options && q.options.length > 0) {
        optionsPreview = `<div style="font-size: 10px; color: #6ee7b7; margin-top: 2px;">${q.options.length} Options Attached</div>`;
      }
      let imgBadge = "";
      if (q.hasImage) {
        imgBadge = `<span style="font-size: 9.5px; background: rgba(56, 189, 248, 0.2); color: #38bdf8; padding: 1px 5px; border-radius: 4px; margin-left: 6px;">[Image]</span>`;
      }

      item.innerHTML = `
        <div class="kb-item-num">${itemNumDisplay}</div>
        <div class="kb-item-body">
          <div class="kb-item-text">${escapeHtml(q.title ? `${q.title}: ${q.body || q.text}` : (q.body || q.text))} ${noteBadge} ${imgBadge}</div>
          ${optionsPreview}
          <div class="kb-item-meta">${q.chapter ? escapeHtml(q.chapter) : ""}</div>
        </div>
        <button class="kb-item-del" title="Remove item">&times;</button>
      `;

      item.querySelector(".kb-item-del").addEventListener("click", () => {
        removeQuestionFromBasket(q.id);
      });

      list.appendChild(item);
    });
  }

  function showToast(msg) {
    const existing = document.getElementById("kb-screen-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "kb-screen-toast";
    toast.textContent = msg;
    document.body.appendChild(toast);

    setTimeout(() => {
      if (document.body.contains(toast)) toast.remove();
    }, 2500);
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  // ─── Message Listener ───────────────────────────────────────

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "getBasket") {
      sendResponse({ basket });
      return true;
    }

    if (message.action === "addCurrentQuestion") {
      const q = extractCurrentScreenQuestion();
      if (q) {
        const added = addQuestionToBasket(q);
        sendResponse({ success: true, added, question: q });
      } else {
        sendResponse({ success: false, error: "No question on screen" });
      }
      return true;
    }

    if (message.action === "scrapeNow") {
      const questions = scrapeAllQuestionsOnPage();
      const metadata = getPageMetadata();
      sendResponse({ metadata, questions, questionCount: questions.length });
      return true;
    }

    if (message.action === "scrapeNotes") {
      const notes = extractStudyNotesFromPage();
      const metadata = getPageMetadata();
      sendResponse({ metadata, notes, noteCount: notes.length });
      return true;
    }

    if (message.action === "getPageInfo") {
      const metadata = getPageMetadata();
      sendResponse({ metadata, isKB: true });
      return true;
    }

    if (message.action === "compileDOCX") {
      compileBasketToDOCX();
      sendResponse({ success: true });
      return true;
    }

    if (message.action === "unblurScribd") {
      unblurScribdDocument();
      sendResponse({ success: true });
      return true;
    }

    if (message.action === "clearBasket") {
      clearBasket();
      sendResponse({ success: true });
      return true;
    }
  });

  // ─── Init & Screen Observers ────────────────────────────────

  function init() {
    injectDock();
    loadBasket();

    // Automatic unblur on Scribd
    if (CURRENT_SITE === "scribd") {
      setTimeout(unblurScribdDocument, 1500);
      setTimeout(unblurScribdDocument, 3500);
    }

    // Initial check on load
    setTimeout(checkAndAutoCapture, 1000);

    // Delayed check for dynamically rendered flipbooks / PDFs (SelfStudys, etc.)
    setTimeout(() => {
      const pdfLinks = detectPagePdfLinks();
      const extractPdfBtn = document.getElementById("kb-btn-extract-pdf-dock");
      if (extractPdfBtn && pdfLinks.length > 0 && extractPdfBtn.classList.contains("hidden")) {
        extractPdfBtn.classList.remove("hidden");
        extractPdfBtn.textContent = CURRENT_SITE === "selfstudys" ? "📥 Import PDF to Studio" : "📥 Extract Linked PDF";
        extractPdfBtn.onclick = () => openStudioTab("", pdfLinks[0]);
      }
    }, 2500);

    // Dynamic SPA / DOM observer for interactive quiz updates (SuperTutor, KnowledgeBoat, etc.)
    try {
      let mutTimer = null;
      const domObserver = new MutationObserver(() => {
        clearTimeout(mutTimer);
        mutTimer = setTimeout(checkAndAutoCapture, 400);
      });
      const obsTarget = document.querySelector(".question-area, .quiz-three-screen, .quiz-dashboard, .test-container, [class*='testSession'], [class*='questionContainer'], .board-container, #canvas-container, [data-testid*='canvas'], main, #__next, #root") || document.body;
      domObserver.observe(obsTarget, { childList: true, subtree: true });
    } catch (e) {}

    // Scroll observer with debounce
    let scrollTimer = null;
    window.addEventListener("scroll", () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(checkAndAutoCapture, 500);
    }, { passive: true });
  }

  if (document.readyState === "complete") {
    setTimeout(init, 1000);
  } else {
    window.addEventListener("load", () => setTimeout(init, 1000));
  }
})();

