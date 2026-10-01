/**
 * ──────────────────────────────────────────────────────────────
 * KnowledgeBoat Exporter — Document Generator (Universal DOCX & PDF)
 * Formats question papers to match the exact official Expert Classes
 * template:
 * 
 *  1. Header:
 *     EXPERT CLASSES, ROURKELA
 *     Sector-16, B-Block, Near Electric Sub-station Transformer, Rourkela
 *     Contact: 7008083910/9861475033
 *     Foundational Courses (JEE/NEET) | ICSE CBSE CHSE (Odia/Hindi Included)
 *  2. Subject — Chapter Topic banner
 *  3. 2-column enclosed metadata table (Subject, Time, Topic, Max Marks, Class, Session)
 *  4. Dynamic General Instructions bullet list for all active sections
 *  5. Sections (SECTION A: MCQs, SECTION B: Very Short Answer, SECTION C: Short Answer, etc.)
 *     with dashed separators and marks badges
 *  6. Formatted questions: Q1. Text... Diagrams / Figures...
 *     (a) Option
 *     (b) Option
 *     (c) Option
 *     (d) Option
 * ──────────────────────────────────────────────────────────────
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DocumentGenerator = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Exact Expert Classes institute details from template
  const DEFAULT_OPTIONS = {
    instituteName: "EXPERT CLASSES, ROURKELA",
    address: "Sector-16, B-Block, Near Electric Sub-station Transformer, Rourkela",
    contact: "Contact: 7008083910/9861475033",
    tagline: "Foundational Courses (JEE/NEET) | ICSE CBSE CHSE (Odia/Hindi Included)",
    academicSession: "2026-2027",
    timeAllowed: "45 Minutes",
    maxMarks: "20 Marks",
    instructions: [
      "All questions are compulsory and must be answered in a clean hand.",
      "Write the correct question number before attempting each answer."
    ]
  };

  const supMap = { '0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','=':'⁼','(':'⁽',')':'⁾','n':'ⁿ','x':'ˣ','i':'ⁱ' };
  const subMap = { '0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','+':'₊','-':'₋','=':'₌','(':'₍',')':'₎','a':'ₐ','e':'ₑ','o':'ₒ','x':'ₓ' };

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
   * Convert LaTeX/KaTeX math expressions and chemistry equations into universal Unicode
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

    // 13. Strip leftover TeX noise & HTML
    str = str.replace(/\$+/g, "");
    str = str.replace(/\\([a-zA-Z]+)/g, "$1");
    str = str.replace(/[\{\}]/g, "");
    str = str.replace(/<[^>]+>/g, "");

    return str.split("\n").map(l => l.replace(/[ \t]+/g, " ").trim()).join("\n").trim();
  }

  /**
   * Strip solution, explanation, and reason blocks from question statements
   */
  function stripSolutionAndReason(text) {
    if (!text) return "";
    let s = String(text);
    s = s.replace(/\s*(?:\b(?:Answer|Ans|Solution|Sol|Explanation)\s*[:.—-]|Reason\s*[—–-]|Correct\s*(?:Option|Answer)\s*[:.—-]).*$/is, "");
    s = s.replace(/\n\s*(?:Solution|Explanation|Answer)\b.*$/is, "");
    return s.trim();
  }

  /**
   * Helper: Convert data URI to Uint8Array
   */
  function dataUriToUint8Array(dataUri) {
    if (!dataUri) return null;
    try {
      const base64 = dataUri.split(",")[1] || dataUri;
      if (typeof atob === 'function') {
        const binaryString = atob(base64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes;
      } else if (typeof Buffer !== 'undefined') {
        return Buffer.from(base64, 'base64');
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  /**
   * Helper: Resolve data URI from question image
   */
  async function resolveImageDataUri(q) {
    if (q.imageData && q.imageData.startsWith("data:")) {
      return q.imageData;
    }
    if (q.imageUrl && typeof fetch === 'function') {
      try {
        const resp = await fetch(q.imageUrl);
        if (!resp || !resp.ok) return null;
        const blob = await resp.blob();
        if (typeof FileReader !== 'undefined') {
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          });
        }
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  /**
   * Parse question text into body and clean (a), (b), (c), (d) options
   */
  function parseQuestionComponents(text) {
    let clean = stripSolutionAndReason(text);
    clean = cleanMathAndText(clean);
    let options = [];

    // Strip timer & marks noise if any leaked in
    clean = clean.replace(/[•\s]*\d{1,2}:\d{2}(:\d{2})?[•\s]*/g, " ");
    clean = clean.replace(/[•\s]*\d+\s*Marks?[•\s]*/gi, " ");
    clean = clean.replace(/^(\d+\s*\/\s*\d+|\d+\s*\/|\|\s*|[•\s-])+/g, " ");

    // Check standard (a)... (b)... (c)... (d)...
    const optRegex = /(?:\(|^|\s)([A-Da-d])\)\s*([^(\n]+)/g;
    const matches = [...clean.matchAll(optRegex)];

    if (matches.length >= 2) {
      const firstOptIndex = clean.search(/(?:\(|^|\s)[A-Da-d]\)/);
      if (firstOptIndex > 0) {
        const body = clean.substring(0, firstOptIndex).trim();
        const letters = ["a", "b", "c", "d", "e"];
        options = matches.map((m, idx) => `(${letters[idx] || m[1].toLowerCase()}) ${m[2].trim()}`);
        return { body, options };
      }
    }

    // Check Assertion / Reason standard options
    const arPatterns = [
      /Both A and R are true and R is the correct explanation of A[.]?/i,
      /Both A and R are true but R is not the correct explanation of A[.]?/i,
      /A is true but R is false[.]?/i,
      /A is false but R is true[.]?/i
    ];
    let found = [];
    arPatterns.forEach(pat => {
      const m = clean.match(pat);
      if (m) found.push({ text: m[0], index: m.index });
    });

    if (found.length >= 2) {
      found.sort((a, b) => a.index - b.index);
      const body = clean.substring(0, found[0].index).trim();
      const letters = ["a", "b", "c", "d"];
      options = found.map((f, i) => `(${letters[i]}) ${f.text.trim()}`);
      return { body, options };
    }

    return { body: clean, options: [] };
  }

  /**
   * Deduplicate and format options for a question
   */
  function cleanAndDeduplicateOptions(rawOptions, rawBody) {
    let options = rawOptions && rawOptions.length > 0 ? rawOptions : [];
    if (options.length === 0) {
      const parsed = parseQuestionComponents(rawBody);
      options = parsed.options;
    }

    const cleanOpts = [];
    const seen = new Set();
    const letters = ["a", "b", "c", "d", "e", "f"];

    options.forEach(opt => {
      let clean = typeof opt === "object" && opt !== null ? (opt.text || opt.body || "") : String(opt);
      clean = clean.trim();
      clean = clean.replace(/^\([a-zA-Z0-9]{1,3}\)\s*/, "");
      clean = clean.replace(/^\([a-zA-Z0-9]{1,3}\)\s*/, "");
      clean = clean.replace(/^[a-zA-Z][).:]\s+/, "");
      clean = clean.replace(/^\d{1,2}[):]\s+/, "");
      clean = clean.replace(/^\d{1,2}\.\s+(?!\d)/, "");
      clean = clean.trim();

      const norm = clean.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (norm.length > 0 && !seen.has(norm) && cleanOpts.length < 5) {
        seen.add(norm);
        cleanOpts.push({
          marker: `(${letters[cleanOpts.length] || "a"})`,
          rawText: clean,
          text: cleanMathAndText(clean)
        });
      }
    });

    return cleanOpts;
  }

  /**
   * Categorize questions into sections
   */
  function categorizeQuestions(questions) {
    const sectionBuckets = {
      note:{ key: "note",title: "STUDY NOTES & KEY CONCEPTS", label: "Study Notes & Key Concepts", defaultMarks: 0, questions: [] },
      mcq: { key: "mcq", title: "MULTIPLE CHOICE QUESTIONS", label: "Multiple Choice Questions (MCQs)", defaultMarks: 1, questions: [] },
      vsa: { key: "vsa", title: "VERY SHORT ANSWER TYPE QUESTIONS", label: "Very Short Answer Type Questions", defaultMarks: 1, questions: [] },
      sa:  { key: "sa",  title: "SHORT ANSWER TYPE QUESTIONS", label: "Short Answer Type Questions", defaultMarks: 2, questions: [] },
      la:  { key: "la",  title: "LONG ANSWER TYPE QUESTIONS", label: "Long Answer Type Questions", defaultMarks: 4, questions: [] },
      case:{ key: "case",title: "CASE STUDY / VALUE-BASED QUESTIONS", label: "Case Study / Value-Based Questions", defaultMarks: 4, questions: [] }
    };

    questions.forEach(q => {
      let cat = q.category;
      if (!cat) {
        if (q.options && q.options.length >= 2) {
          cat = "mcq";
        } else if (q.marks === 1) {
          cat = "vsa";
        } else if (q.marks === 2 || q.marks === 3) {
          cat = "sa";
        } else if (q.marks >= 4) {
          cat = "la";
        } else if (q.marks === 0 || q.title) {
          cat = "note";
        } else {
          cat = "sa";
        }
      }
      if (!sectionBuckets[cat]) cat = "sa";
      sectionBuckets[cat].questions.push(q);
    });

    const active = Object.values(sectionBuckets).filter(s => s.questions.length > 0);
    const letters = ["A", "B", "C", "D", "E", "F"];

    active.forEach((sec, idx) => {
      sec.letter = letters[idx] || String.fromCharCode(65 + idx);
      sec.fullTitle = `SECTION ${sec.letter}: ${sec.title}`;
      const count = sec.questions.length;
      const marksPerQ = sec.questions[0].marks !== undefined ? sec.questions[0].marks : sec.defaultMarks;
      sec.marksPerQ = marksPerQ;
      sec.totalSectionMarks = count * marksPerQ;
    });

    return active;
  }

  // ── OMML Math Support for Microsoft Word ─────────────────────
  const GREEK_AND_MATH_SYMBOLS = {
    '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\epsilon': 'ε',
    '\\varepsilon': 'ε', '\\zeta': 'ζ', '\\eta': 'η', '\\theta': 'θ', '\\vartheta': 'ϑ',
    '\\iota': 'ι', '\\kappa': 'κ', '\\lambda': 'λ', '\\mu': 'μ', '\\nu': 'ν',
    '\\xi': 'ξ', '\\pi': 'π', '\\varpi': 'ϖ', '\\rho': 'ρ', '\\varrho': 'ϱ',
    '\\sigma': 'σ', '\\varsigma': 'ς', '\\tau': 'τ', '\\upsilon': 'υ', '\\phi': 'φ',
    '\\varphi': 'ϕ', '\\chi': 'χ', '\\psi': 'ψ', '\\omega': 'ω',
    '\\Gamma': 'Γ', '\\Delta': 'Δ', '\\Theta': 'Θ', '\\Lambda': 'Λ', '\\Xi': 'Ξ',
    '\\Pi': 'Π', '\\Sigma': 'Σ', '\\Upsilon': 'Υ', '\\Phi': 'Φ', '\\Psi': 'Ψ', '\\Omega': 'Ω',
    // Operators, Relations & Set Notation
    '\\pm': '±', '\\mp': '∓', '\\times': '×', '\\div': '÷', '\\cdot': '·',
    '\\ast': '*', '\\star': '⋆', '\\circ': '°', '\\degree': '°',
    '\\leq': '≤', '\\le': '≤', '\\geq': '≥', '\\ge': '≥', '\\neq': '≠', '\\ne': '≠',
    '\\approx': '≈', '\\sim': '∼', '\\simeq': '≃', '\\equiv': '≡', '\\propto': '∝',
    '\\infty': '∞', '\\forall': '∀', '\\exists': '∃', '\\in': '∈', '\\notin': '∉',
    '\\subset': '⊂', '\\subseteq': '⊆', '\\cup': '∪', '\\cap': '∩',
    '\\rightarrow': '→', '\\to': '→', '\\leftarrow': '←', '\\gets': '←',
    '\\Rightarrow': '⇒', '\\Leftarrow': '⇐', '\\Leftrightarrow': '⇔',
    '\\rightleftharpoons': '⇌', '\\uparrow': '↑', '\\downarrow': '↓'
  };

  function extractBalancedGroup(str, startIdx, openChar = '{', closeChar = '}') {
    if (str[startIdx] !== openChar) return null;
    let depth = 0;
    for (let i = startIdx; i < str.length; i++) {
      if (str[i] === openChar) depth++;
      else if (str[i] === closeChar) {
        depth--;
        if (depth === 0) {
          return { content: str.substring(startIdx + 1, i), endIdx: i };
        }
      }
    }
    return null;
  }

  function parseLatexToOmmlElements(latex, dc) {
    if (!latex) return [];
    const elements = [];
    let i = 0;
    let textBuffer = "";

    function flushText() {
      if (textBuffer.length > 0) {
        elements.push(new dc.MathRun(textBuffer));
        textBuffer = "";
      }
    }

    while (i < latex.length) {
      // 1. Fractions: \frac{num}{den}, \dfrac, \cfrac
      const fracMatch = /^\\(?:d|c)?frac\s*\{/.exec(latex.substring(i));
      if (fracMatch) {
        flushText();
        const brace1 = latex.indexOf('{', i);
        const arg1 = extractBalancedGroup(latex, brace1);
        if (arg1) {
          let brace2 = -1;
          for (let j = arg1.endIdx + 1; j < latex.length; j++) {
            if (latex[j] === '{') { brace2 = j; break; }
            else if (!/\s/.test(latex[j])) break;
          }
          if (brace2 !== -1) {
            const arg2 = extractBalancedGroup(latex, brace2);
            if (arg2) {
              const numElems = parseLatexToOmmlElements(arg1.content, dc);
              const denElems = parseLatexToOmmlElements(arg2.content, dc);
              elements.push(new dc.MathFraction({
                numerator: numElems.length > 0 ? numElems : [new dc.MathRun('1')],
                denominator: denElems.length > 0 ? denElems : [new dc.MathRun('1')]
              }));
              i = arg2.endIdx + 1;
              continue;
            }
          }
        }
      }

      // Shorthand single-digit fractions: \frac12
      const shortFracMatch = /^\\(?:d|c)?frac\s*([a-zA-Z0-9])\s*([a-zA-Z0-9])/.exec(latex.substring(i));
      if (shortFracMatch) {
        flushText();
        elements.push(new dc.MathFraction({
          numerator: [new dc.MathRun(shortFracMatch[1])],
          denominator: [new dc.MathRun(shortFracMatch[2])]
        }));
        i += shortFracMatch[0].length;
        continue;
      }

      // 2. Radicals / Square roots: \sqrt[n]{x} or \sqrt{x}
      const sqrtMatch = /^\\sqrt\s*(\[[^\]]*\])?\s*\{/.exec(latex.substring(i));
      if (sqrtMatch) {
        flushText();
        let degreeElems = null;
        if (sqrtMatch[1]) {
          const degText = sqrtMatch[1].slice(1, -1);
          degreeElems = parseLatexToOmmlElements(degText, dc);
        }
        const braceStart = latex.indexOf('{', i + (sqrtMatch[1] ? sqrtMatch[1].length : 0));
        const radArg = extractBalancedGroup(latex, braceStart);
        if (radArg) {
          const radElems = parseLatexToOmmlElements(radArg.content, dc);
          const radOpts = {
            children: radElems.length > 0 ? radElems : [new dc.MathRun('x')]
          };
          if (degreeElems && degreeElems.length > 0) {
            radOpts.degree = degreeElems;
          }
          elements.push(new dc.MathRadical(radOpts));
          i = radArg.endIdx + 1;
          continue;
        }
      }

      // 3. Subscripts and Superscripts: x^2, x_1, x_1^2, x^2_1
      if (latex[i] === '^' || latex[i] === '_') {
        const firstIsSup = latex[i] === '^';
        i++;

        let baseElem;
        if (textBuffer.length > 0) {
          const lastChar = textBuffer.slice(-1);
          textBuffer = textBuffer.slice(0, -1);
          flushText();
          baseElem = new dc.MathRun(lastChar);
        } else if (elements.length > 0) {
          baseElem = elements.pop();
        } else {
          baseElem = new dc.MathRun(' ');
        }

        let firstScriptStr = "";
        if (latex[i] === '{') {
          const group = extractBalancedGroup(latex, i);
          if (group) {
            firstScriptStr = group.content;
            i = group.endIdx + 1;
          } else {
            firstScriptStr = latex[i] || "";
            i++;
          }
        } else if (i < latex.length && !/\s/.test(latex[i])) {
          firstScriptStr = latex[i];
          i++;
        }

        const secondChar = firstIsSup ? '_' : '^';
        let secondScriptStr = null;
        if (i < latex.length && latex[i] === secondChar) {
          i++;
          if (latex[i] === '{') {
            const group = extractBalancedGroup(latex, i);
            if (group) {
              secondScriptStr = group.content;
              i = group.endIdx + 1;
            } else {
              secondScriptStr = latex[i] || "";
              i++;
            }
          } else if (i < latex.length && !/\s/.test(latex[i])) {
            secondScriptStr = latex[i];
            i++;
          }
        }

        if (secondScriptStr !== null) {
          const supStr = firstIsSup ? firstScriptStr : secondScriptStr;
          const subStr = firstIsSup ? secondScriptStr : firstScriptStr;
          const supElems = parseLatexToOmmlElements(supStr, dc);
          const subElems = parseLatexToOmmlElements(subStr, dc);
          elements.push(new dc.MathSubSuperScript({
            children: [baseElem],
            superScript: supElems.length > 0 ? supElems : [new dc.MathRun('')],
            subScript: subElems.length > 0 ? subElems : [new dc.MathRun('')]
          }));
        } else if (firstIsSup) {
          const supElems = parseLatexToOmmlElements(firstScriptStr, dc);
          elements.push(new dc.MathSuperScript({
            children: [baseElem],
            superScript: supElems.length > 0 ? supElems : [new dc.MathRun('')]
          }));
        } else {
          const subElems = parseLatexToOmmlElements(firstScriptStr, dc);
          elements.push(new dc.MathSubScript({
            children: [baseElem],
            subScript: subElems.length > 0 ? subElems : [new dc.MathRun('')]
          }));
        }
        continue;
      }

      // 4. Text wrappers: \text{...}, \mathrm{...}, \mathbf{...}, \ce{...}
      const textWrapperMatch = /^\\(text|mathrm|mathbf|mathit|textbf|textrm|textit|ce)\s*\{/.exec(latex.substring(i));
      if (textWrapperMatch) {
        flushText();
        const braceStart = latex.indexOf('{', i);
        const group = extractBalancedGroup(latex, braceStart);
        if (group) {
          elements.push(new dc.MathRun(group.content));
          i = group.endIdx + 1;
          continue;
        }
      }

      // 5. Greek letters & Math symbols
      let matchedSymbol = false;
      for (const [cmd, sym] of Object.entries(GREEK_AND_MATH_SYMBOLS)) {
        if (latex.startsWith(cmd, i)) {
          const nextChar = latex[i + cmd.length];
          if (!nextChar || !/[a-zA-Z]/.test(nextChar)) {
            flushText();
            elements.push(new dc.MathRun(sym));
            i += cmd.length;
            matchedSymbol = true;
            break;
          }
        }
      }
      if (matchedSymbol) continue;

      // 6. Spacing commands
      if (/^\\(quad|qquad|,|;|!|\s)\b/.test(latex.substring(i))) {
        const spMatch = /^\\(quad|qquad|,|;|!|\s)\b/.exec(latex.substring(i));
        textBuffer += " ";
        i += spMatch[0].length;
        continue;
      }

      // 7. Left/right brackets
      if (latex.startsWith('\\left', i)) {
        i += 5;
        while (latex[i] === ' ') i++;
        if (i < latex.length) {
          textBuffer += (latex[i] === '\\' && latex[i+1] === '{') ? '{' : latex[i];
          i += (latex[i] === '\\' && latex[i+1] === '{') ? 2 : 1;
        }
        continue;
      }
      if (latex.startsWith('\\right', i)) {
        i += 6;
        while (latex[i] === ' ') i++;
        if (i < latex.length) {
          textBuffer += (latex[i] === '\\' && latex[i+1] === '}') ? '}' : latex[i];
          i += (latex[i] === '\\' && latex[i+1] === '}') ? 2 : 1;
        }
        continue;
      }

      // 8. Escape sequences & commands
      if (latex[i] === '\\') {
        const cmdMatch = /^\\[a-zA-Z]+/.exec(latex.substring(i));
        if (cmdMatch) {
          i += cmdMatch[0].length;
          continue;
        } else {
          i++;
          if (i < latex.length) {
            textBuffer += latex[i];
            i++;
          }
          continue;
        }
      }

      textBuffer += latex[i];
      i++;
    }

    flushText();
    return elements;
  }

  function parseTextToParagraphRuns(text, baseStyle = {}, dc) {
    const runs = [];
    if (!text) return runs;

    // Pattern matches:
    // 1. $$...$$ or \[...\]
    // 2. $...$ or \(...\)
    // 3. LaTeX macros \frac{...}{...} or \sqrt{...} or \command
    const mathRegex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$\n]+?\$|\\\(.+?\\\)|\\[a-zA-Z]+(?:\{[^{}]*\})*(?:\[[^\]]*\])?(?:\{[^{}]*\})*)/g;

    let lastIdx = 0;
    let match;

    while ((match = mathRegex.exec(text)) !== null) {
      const rawMatch = match[0];
      const matchIdx = match.index;

      if (matchIdx > lastIdx) {
        const plainText = text.substring(lastIdx, matchIdx);
        if (plainText.length > 0) {
          runs.push(new dc.TextRun({
            text: plainText,
            size: baseStyle.size || 21,
            font: baseStyle.font || "Calibri",
            color: baseStyle.color || "111111",
            bold: baseStyle.bold || false,
            italics: baseStyle.italics || false
          }));
        }
      }

      let latexContent = rawMatch;
      if (latexContent.startsWith('$$') && latexContent.endsWith('$$')) {
        latexContent = latexContent.slice(2, -2).trim();
      } else if (latexContent.startsWith('\\[') && latexContent.endsWith('\\]')) {
        latexContent = latexContent.slice(2, -2).trim();
      } else if (latexContent.startsWith('$') && latexContent.endsWith('$')) {
        latexContent = latexContent.slice(1, -1).trim();
      } else if (latexContent.startsWith('\\(') && latexContent.endsWith('\\)')) {
        latexContent = latexContent.slice(2, -2).trim();
      }

      const ommlElements = parseLatexToOmmlElements(latexContent, dc);
      if (ommlElements.length > 0 && dc.DocxMath) {
        runs.push(new dc.DocxMath({ children: ommlElements }));
      } else {
        runs.push(new dc.TextRun({
          text: rawMatch,
          size: baseStyle.size || 21,
          font: baseStyle.font || "Calibri",
          color: baseStyle.color || "111111"
        }));
      }

      lastIdx = matchIdx + rawMatch.length;
    }

    if (lastIdx < text.length) {
      const trailing = text.substring(lastIdx);
      if (trailing.length > 0) {
        runs.push(new dc.TextRun({
          text: trailing,
          size: baseStyle.size || 21,
          font: baseStyle.font || "Calibri",
          color: baseStyle.color || "111111",
          bold: baseStyle.bold || false,
          italics: baseStyle.italics || false
        }));
      }
    }

    return runs;
  }

  /**
   * Universal DOCX Generation matching the user's template
   */
  async function generateDOCX(exportData, customOptions = {}) {
    const docxLib = (typeof window !== 'undefined' && window.docx) ? window.docx : (typeof require === 'function' ? require('./libs/docx.umd.js') : null);
    if (!docxLib) {
      throw new Error("docx library is not loaded.");
    }

    const {
      Document,
      Paragraph,
      TextRun,
      Table,
      TableRow,
      TableCell,
      AlignmentType,
      WidthType,
      BorderStyle,
      Packer,
      ImageRun,
      Math: DocxMath,
      MathRun,
      MathFraction,
      MathRadical,
      MathSuperScript,
      MathSubScript,
      MathSubSuperScript
    } = docxLib;

    const docxClasses = {
      TextRun,
      DocxMath,
      MathRun,
      MathFraction,
      MathRadical,
      MathSuperScript,
      MathSubScript,
      MathSubSuperScript
    };

    const opts = { ...DEFAULT_OPTIONS, ...customOptions };
    const meta = exportData.metadata || {};
    let questions = exportData.questions || [];

    // Filter out bookmarks or junk
    questions = questions.filter(q => {
      const body = (q.body || q.text || "").trim();
      return body.length >= 15 && !/bookmarks|my bookmarks|profile|account/i.test(body);
    });

    // Resolve images in parallel
    for (const q of questions) {
      if (q.hasImage) {
        q.resolvedDataUri = await resolveImageDataUri(q);
      }
    }

    const activeSections = categorizeQuestions(questions);
    const children = [];

    // ── 1. Institute Header ─────────────────────────────────────
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 30 },
        children: [
          new TextRun({
            text: opts.instituteName,
            bold: true,
            size: 34, // 17pt
            color: "000000",
            font: "Calibri"
          })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({
            text: opts.address,
            size: 19, // 9.5pt
            color: "333333",
            font: "Calibri"
          })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({
            text: opts.contact,
            size: 19, // 9.5pt
            color: "333333",
            font: "Calibri"
          })
        ]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 100 },
        children: [
          new TextRun({
            text: opts.tagline,
            italics: true,
            size: 19, // 9.5pt
            color: "333333",
            font: "Calibri"
          })
        ]
      }),
      // Solid Divider Rule
      new Paragraph({
        border: {
          bottom: { color: "000000", space: 4, value: "single", size: 12 }
        },
        spacing: { before: 0, after: 180 }
      })
    );

    // ── 2. Exam Title / Chapter Banner ──────────────────────────
    const subjectName = (meta.subject || "SOCIAL SCIENCE").toUpperCase();
    const chapterName = (meta.exercise || meta.chapter || "TEST PAPER").toUpperCase();

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 100, after: 120 },
        children: [
          new TextRun({
            text: `${subjectName} — ${chapterName}`,
            bold: true,
            size: 22, // 11pt
            color: "1F497D", // Deep Blue
            font: "Calibri"
          })
        ]
      })
    );

    // ── 3. 2-Column Metadata Box Table (3 Rows × 2 Cols) ─────────
    const cellBorder = {
      top: { style: BorderStyle.SINGLE, size: 6, color: "000000" },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000" },
      left: { style: BorderStyle.SINGLE, size: 6, color: "000000" },
      right: { style: BorderStyle.SINGLE, size: 6, color: "000000" }
    };

    const createMetaCell = (label, value) => {
      return new TableCell({
        width: { size: 50, type: WidthType.PERCENTAGE },
        borders: cellBorder,
        children: [
          new Paragraph({
            spacing: { before: 80, after: 80 },
            children: [
              new TextRun({ text: `${label}: `, bold: true, size: 20, font: "Calibri" }),
              new TextRun({ text: value, size: 20, font: "Calibri" })
            ]
          })
        ]
      });
    };

    const totalCalculatedMarks = activeSections.reduce((acc, s) => acc + s.totalSectionMarks, 0);
    const marksDisplay = totalCalculatedMarks > 0 ? `${totalCalculatedMarks} Marks` : opts.maxMarks;

    const metaTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            createMetaCell("Subject", meta.subject || "General"),
            createMetaCell("Time Allowed", opts.timeAllowed)
          ]
        }),
        new TableRow({
          children: [
            createMetaCell("Topic", meta.exercise || meta.chapter || "Chapter Test"),
            createMetaCell("Maximum Marks", marksDisplay)
          ]
        }),
        new TableRow({
          children: [
            createMetaCell("Class", meta.grade || "Class 9"),
            createMetaCell("Academic Session", opts.academicSession)
          ]
        })
      ]
    });
    children.push(metaTable);

    // ── 4. General Instructions ─────────────────────────────────
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 60 },
        children: [
          new TextRun({
            text: "General Instructions:",
            bold: true,
            size: 21,
            color: "1F497D",
            font: "Calibri"
          })
        ]
      })
    );

    const instructionItems = [
      "All questions are compulsory and must be answered in a clean hand."
    ];

    activeSections.forEach(sec => {
      const qCount = sec.questions.length;
      const m = sec.marksPerQ;
      if (sec.key === "note") {
        instructionItems.push(`Section ${sec.letter} contains Study Notes and Key Concepts for reference.`);
      } else {
        instructionItems.push(`Section ${sec.letter} contains ${qCount} ${sec.label} of ${m} mark${m > 1 ? "s" : ""} each.`);
      }
    });

    instructionItems.push("Write the correct question number before attempting each answer.");

    instructionItems.forEach((instr) => {
      children.push(
        new Paragraph({
          indent: { left: 360 },
          spacing: { before: 30, after: 30 },
          children: [
            new TextRun({ text: "•  ", bold: true, size: 20, color: "000000", font: "Calibri" }),
            new TextRun({ text: instr, size: 20, color: "222222", font: "Calibri" })
          ]
        })
      );
    });

    // ── 5. Render Sections & Questions ──────────────────────────
    let globalIndex = 1;

    activeSections.forEach(section => {
      // Dashed Section Divider Line
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 160, after: 140 },
          children: [
            new TextRun({
              text: "- - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -",
              color: "CBD5E1",
              size: 16
            })
          ]
        })
      );

      // Section Header
      const marksBadgeText = section.key === "note"
        ? "(Theory & Reference Notes)"
        : (section.marksPerQ > 0
          ? `(${section.marksPerQ} Mark${section.marksPerQ > 1 ? "s" : ""} × ${section.questions.length} = ${section.totalSectionMarks} Marks)`
          : `(${section.totalSectionMarks} Marks)`);

      children.push(
        new Paragraph({
          spacing: { before: 60, after: 140 },
          children: [
            new TextRun({
              text: `${section.fullTitle}    `,
              bold: true,
              size: 22, // 11pt
              color: "1F497D", // Deep Blue
              font: "Calibri"
            }),
            new TextRun({
              text: marksBadgeText,
              italics: true,
              bold: true,
              size: 20,
              color: "555555",
              font: "Calibri"
            })
          ]
        })
      );

      // Questions / Notes in this section
      section.questions.forEach(q => {
        const isNote = section.key === "note" || q.category === "note";
        const qNum = isNote ? (q.title ? `📌 ${q.title}: ` : `📌 `) : `Q${globalIndex++}. `;
        let rawBody = (q.body || q.text || "").trim();
        rawBody = stripSolutionAndReason(rawBody);
        rawBody = rawBody.replace(/^(\d+\s*\/\s*\d+|\d+\s*\/|\|\s*|[•\s-])+/g, "").trim();
        rawBody = rawBody.replace(/\\\\(?:\[[^\]]*\])?/g, "\n").replace(/\\(newline|break)\b/g, "\n");

        const formattedOptions = cleanAndDeduplicateOptions(q.formattedOptions || q.options, rawBody);
        const bodyLines = rawBody.split("\n").map(l => l.trim()).filter(Boolean);

        // Statement Line
        if (bodyLines.length > 0) {
          const firstLineRuns = [
            new TextRun({
              text: qNum,
              bold: true,
              size: 21,
              font: "Calibri",
              color: "000000"
            }),
            ...parseTextToParagraphRuns(bodyLines[0], { size: 21, font: "Calibri", color: "111111" }, docxClasses)
          ];

          children.push(
            new Paragraph({
              spacing: { before: 140, after: bodyLines.length > 1 ? 40 : 60 },
              children: firstLineRuns
            })
          );

          // Subsequent body lines (e.g. Reason (R): ...)
          for (let i = 1; i < bodyLines.length; i++) {
            const subsequentRuns = parseTextToParagraphRuns(bodyLines[i], { size: 21, font: "Calibri", color: "111111" }, docxClasses);
            children.push(
              new Paragraph({
                indent: { left: 400 },
                spacing: { before: 20, after: i === bodyLines.length - 1 ? 60 : 20 },
                children: subsequentRuns
              })
            );
          }
        }

        // Image / Diagram if attached
        if (q.hasImage && q.resolvedDataUri && ImageRun) {
          const imageBytes = dataUriToUint8Array(q.resolvedDataUri);
          if (imageBytes && imageBytes.length > 0) {
            try {
              children.push(
                new Paragraph({
                  indent: { left: 400 },
                  spacing: { before: 60, after: 60 },
                  children: [
                    new ImageRun({
                      data: imageBytes,
                      transformation: {
                        width: 320,
                        height: 180
                      }
                    })
                  ]
                })
              );
            } catch (imgErr) {
              console.warn("Failed to embed image in DOCX:", imgErr);
            }
          }
        }

        // Render Options
        formattedOptions.forEach(optObj => {
          const optRuns = [
            new TextRun({
              text: `${optObj.marker} `,
              bold: true,
              size: 20,
              font: "Calibri",
              color: "000000"
            }),
            ...parseTextToParagraphRuns(optObj.rawText || optObj.text, { size: 20, font: "Calibri", color: "222222" }, docxClasses)
          ];

          children.push(
            new Paragraph({
              indent: { left: 540 },
              spacing: { before: 24, after: 24 },
              children: optRuns
            })
          );
        });
      });
    });

    // ── 6. Universal OpenXML Document ───────────────────────────
    const doc = new Document({
      creator: "Expert Classes Rourkela",
      title: `${opts.instituteName} - ${meta.subject || "Question Paper"}`,
      styles: {
        default: {
          document: {
            run: { font: "Calibri", size: 21, color: "000000" },
            paragraph: { spacing: { line: 260, before: 40, after: 40 } }
          }
        }
      },
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 }
            }
          },
          children
        }
      ]
    });

    const blob = typeof Packer.toBlob === 'function' ? await Packer.toBlob(doc) : await Packer.toBuffer(doc);
    const filename = generateFileName(meta, "docx");

    if (typeof chrome !== 'undefined' && chrome.downloads && typeof chrome.downloads.download === 'function') {
      const url = URL.createObjectURL(blob);
      chrome.downloads.download({
        url: url,
        filename: filename,
        saveAs: false
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          console.warn("chrome.downloads error, falling back to link click:", chrome.runtime.lastError);
          triggerAnchorDownload(url, filename);
        } else {
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        }
      });
    } else if (typeof document !== 'undefined') {
      const url = URL.createObjectURL(blob);
      triggerAnchorDownload(url, filename);
    }

    return { success: true, filename, blob };
  }

  /**
   * PDF Generation matching template
   */
  async function generatePDF(exportData, customOptions = {}) {
    const jspdfLib = (typeof window !== 'undefined' && window.jspdf) ? window.jspdf : (typeof require === 'function' ? require('./libs/jspdf.umd.min.js') : null);
    if (!jspdfLib || !jspdfLib.jsPDF) {
      throw new Error("jsPDF library is not loaded.");
    }

    const { jsPDF } = jspdfLib;
    const opts = { ...DEFAULT_OPTIONS, ...customOptions };
    const meta = exportData.metadata || {};
    let questions = exportData.questions || [];

    // Filter bookmarks/junk
    questions = questions.filter(q => {
      const body = (q.body || q.text || "").trim();
      return body.length >= 15 && !/bookmarks|my bookmarks|profile|account/i.test(body);
    });

    // Resolve images
    for (const q of questions) {
      if (q.hasImage) {
        q.resolvedDataUri = await resolveImageDataUri(q);
      }
    }

    const activeSections = categorizeQuestions(questions);

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4"
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const leftMargin = 16;
    const rightMargin = 16;
    const contentWidth = pageWidth - leftMargin - rightMargin;
    const bottomMargin = 18;

    let y = 14;

    function drawHeader() {
      // 1. Title
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(0, 0, 0);
      doc.text(opts.instituteName, pageWidth / 2, y, { align: "center" });
      y += 4.5;

      // 2. Address & Contact
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(50, 50, 50);
      doc.text(opts.address, pageWidth / 2, y, { align: "center" });
      y += 3.8;
      doc.text(opts.contact, pageWidth / 2, y, { align: "center" });
      y += 3.8;

      // 3. Courses Tagline
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.text(opts.tagline, pageWidth / 2, y, { align: "center" });
      y += 3.5;

      // 4. Solid Rule
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      doc.line(leftMargin, y, pageWidth - rightMargin, y);
      y += 5.5;

      // 5. Subject — Chapter Banner
      const bannerText = `${(meta.subject || "SOCIAL SCIENCE").toUpperCase()} — ${(meta.exercise || meta.chapter || "TEST PAPER").toUpperCase()}`;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(31, 73, 125); // Deep Blue
      doc.text(bannerText, pageWidth / 2, y, { align: "center" });
      y += 4;

      // 6. Metadata Box (3 Rows × 2 Cols)
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      const rowHeight = 6.5;
      const colWidth = contentWidth / 2;

      const totalCalculatedMarks = activeSections.reduce((acc, s) => acc + s.totalSectionMarks, 0);
      const marksDisplay = totalCalculatedMarks > 0 ? `${totalCalculatedMarks} Marks` : opts.maxMarks;

      const metaRows = [
        [`Subject: ${meta.subject || "General"}`, `Time Allowed: ${opts.timeAllowed}`],
        [`Topic: ${meta.exercise || meta.chapter || "Chapter Test"}`, `Maximum Marks: ${marksDisplay}`],
        [`Class: ${meta.grade || "Class 9"}`, `Academic Session: ${opts.academicSession}`]
      ];

      metaRows.forEach((row) => {
        doc.rect(leftMargin, y, colWidth, rowHeight);
        doc.rect(leftMargin + colWidth, y, colWidth, rowHeight);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(0, 0, 0);
        doc.text(row[0], leftMargin + 3, y + 4.5);
        doc.text(row[1], leftMargin + colWidth + 3, y + 4.5);
        y += rowHeight;
      });

      y += 4;
    }

    function ensureSpace(neededHeight) {
      if (y + neededHeight > pageHeight - bottomMargin) {
        doc.addPage();
        y = 14;
        return true;
      }
      return false;
    }

    drawHeader();

    // 7. General Instructions
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(31, 73, 125);
    doc.text("General Instructions:", leftMargin, y);
    y += 4;

    const instructionItems = [
      "All questions are compulsory and must be answered in a clean hand."
    ];

    activeSections.forEach(sec => {
      const qCount = sec.questions.length;
      const m = sec.marksPerQ;
      if (sec.key === "note") {
        instructionItems.push(`Section ${sec.letter} contains Study Notes and Key Concepts for reference.`);
      } else {
        instructionItems.push(`Section ${sec.letter} contains ${qCount} ${sec.label} of ${m} mark${m > 1 ? "s" : ""} each.`);
      }
    });

    instructionItems.push("Write the correct question number before attempting each answer.");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(40, 40, 40);

    instructionItems.forEach((instr) => {
      doc.text(`•  ${instr}`, leftMargin + 2, y);
      y += 3.5;
    });

    y += 2;

    // 8. Render Sections & Questions
    let globalIndex = 1;

    activeSections.forEach(section => {
      ensureSpace(18);

      // Dashed divider line
      doc.setDrawColor(200, 210, 220);
      doc.setLineDashPattern([2, 2], 0);
      doc.line(leftMargin, y, pageWidth - rightMargin, y);
      doc.setLineDashPattern([], 0);
      y += 5;

      // Section Header
      const marksBadgeText = section.key === "note"
        ? "(Theory & Reference Notes)"
        : (section.marksPerQ > 0
          ? `(${section.marksPerQ} Mark${section.marksPerQ > 1 ? "s" : ""} × ${section.questions.length} = ${section.totalSectionMarks} Marks)`
          : `(${section.totalSectionMarks} Marks)`);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(31, 73, 125);
      doc.text(section.fullTitle, leftMargin, y);

      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.5);
      doc.setTextColor(80, 80, 80);
      doc.text(marksBadgeText, pageWidth - rightMargin, y, { align: "right" });
      y += 5;

      // Questions in this section
      section.questions.forEach(q => {
        const isNote = section.key === "note" || q.category === "note";
        const qNum = isNote ? (q.title ? `📌 ${q.title}: ` : `📌 `) : `Q${globalIndex++}. `;
        let rawBody = (q.body || q.text || "").trim();
        rawBody = stripSolutionAndReason(rawBody);
        rawBody = rawBody.replace(/^(\d+\s*\/\s*\d+|\d+\s*\/|\|\s*|[•\s-])+/g, "").trim();
        rawBody = cleanMathAndText(rawBody);

        const formattedOptions = cleanAndDeduplicateOptions(q.options, rawBody);
        const bodyLines = rawBody.split("\n").map(l => l.trim()).filter(Boolean);
        const estHeight = (bodyLines.length * 4) + (formattedOptions.length * 3.8) + (q.hasImage ? 40 : 0) + 6;

        ensureSpace(estHeight);

        // Question Title
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
        doc.text(qNum, leftMargin, y);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        const splitFirst = doc.splitTextToSize(bodyLines[0], contentWidth - 10);
        doc.text(splitFirst, leftMargin + 8, y);
        y += (splitFirst.length * 4);

        for (let i = 1; i < bodyLines.length; i++) {
          const splitLine = doc.splitTextToSize(bodyLines[i], contentWidth - 10);
          doc.text(splitLine, leftMargin + 8, y);
          y += (splitLine.length * 4);
        }

        // Image / Diagram if available
        if (q.hasImage && q.resolvedDataUri) {
          try {
            ensureSpace(42);
            doc.addImage(q.resolvedDataUri, "PNG", leftMargin + 8, y, 65, 38);
            y += 40;
          } catch (imgErr) {
            console.warn("Failed to add image to PDF:", imgErr);
          }
        }

        // Options
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(30, 30, 30);

        formattedOptions.forEach(optObj => {
          ensureSpace(4);
          doc.setFont("helvetica", "bold");
          doc.text(optObj.marker, leftMargin + 10, y);

          doc.setFont("helvetica", "normal");
          doc.text(optObj.text, leftMargin + 16, y);
          y += 4;
        });

        y += 3;
      });
    });

    const filename = generateFileName(meta, "pdf");
    if (typeof doc.save === 'function') {
      doc.save(filename);
    }
    return { success: true, filename, doc };
  }

  function triggerAnchorDownload(url, filename) {
    if (typeof document === 'undefined') return;
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function generateFileName(meta, ext) {
    const parts = [
      "ExpertClasses",
      meta.grade?.replace(/\s+/g, "") || "Class",
      meta.subject?.replace(/\s+/g, "") || "Subject",
      meta.chapter?.replace(/[^a-zA-Z0-9]/g, "_") || "Paper"
    ].filter(Boolean);

    return `${parts.join("-")}.${ext}`;
  }

  return {
    generateDOCX,
    generatePDF,
    cleanMathAndText,
    stripSolutionAndReason,
    parseQuestionComponents,
    cleanAndDeduplicateOptions,
    categorizeQuestions,
    DEFAULT_OPTIONS
  };
});
