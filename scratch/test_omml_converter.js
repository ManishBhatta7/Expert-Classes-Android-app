// Prototype for LaTeX to Docx OMML conversion
const docx = require('../chrome-extension/libs/docx.umd.js');
const {
  Document,
  Paragraph,
  TextRun,
  Math: DocxMath,
  MathRun,
  MathFraction,
  MathRadical,
  MathSuperScript,
  MathSubScript,
  MathSubSuperScript,
  Packer
} = docx;

const GREEK_AND_SYMBOLS = {
  '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\epsilon': 'ε',
  '\\varepsilon': 'ε', '\\zeta': 'ζ', '\\eta': 'η', '\\theta': 'θ', '\\vartheta': 'ϑ',
  '\\iota': 'ι', '\\kappa': 'κ', '\\lambda': 'λ', '\\mu': 'μ', '\\nu': 'ν',
  '\\xi': 'ξ', '\\pi': 'π', '\\rho': 'ρ', '\\sigma': 'σ', '\\tau': 'τ',
  '\\upsilon': 'υ', '\\phi': 'φ', '\\varphi': 'ϕ', '\\chi': 'χ', '\\psi': 'ψ',
  '\\omega': 'ω', '\\Gamma': 'Γ', '\\Delta': 'Δ', '\\Theta': 'Θ', '\\Lambda': 'Λ',
  '\\Xi': 'Ξ', '\\Pi': 'Π', '\\Sigma': 'Σ', '\\Upsilon': 'Υ', '\\Phi': 'Φ',
  '\\Psi': 'Ψ', '\\Omega': 'Ω',
  // Operators & Relations
  '\\pm': '±', '\\mp': '∓', '\\times': '×', '\\div': '÷', '\\cdot': '·',
  '\\ast': '*', '\\star': '⋆', '\\circ': '°', '\\degree': '°',
  '\\leq': '≤', '\\le': '≤', '\\geq': '≥', '\\ge': '≥', '\\neq': '≠', '\\ne': '≠',
  '\\approx': '≈', '\\sim': '∼', '\\equiv': '≡', '\\propto': '∝',
  '\\infty': '∞', '\\forall': '∀', '\\exists': '∃', '\\in': '∈', '\\notin': '∉',
  '\\subset': '⊂', '\\subseteq': '⊆', '\\cup': '∪', '\\cap': '∩',
  '\\rightarrow': '→', '\\to': '→', '\\leftarrow': '←', '\\gets': '←',
  '\\Rightarrow': '⇒', '\\Leftarrow': '⇐', '\\Leftrightarrow': '⇔',
  '\\rightleftharpoons': '⇌', '\\uparrow': '↑', '\\downarrow': '↓'
};

function extractGroup(str, startIdx, openChar = '{', closeChar = '}') {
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

function parseLatexToOmmlElements(latex) {
  if (!latex) return [];
  const elements = [];
  let i = 0;
  let textBuffer = "";

  function flushText() {
    if (textBuffer.length > 0) {
      elements.push(new MathRun(textBuffer));
      textBuffer = "";
    }
  }

  while (i < latex.length) {
    // 1. Fractions: \frac{num}{den}, \dfrac, \cfrac
    const fracMatch = /^\\(?:d|c)?frac\s*\{/.exec(latex.substring(i));
    if (fracMatch) {
      flushText();
      const brace1 = latex.indexOf('{', i);
      const arg1 = extractGroup(latex, brace1);
      if (arg1) {
        let brace2 = -1;
        for (let j = arg1.endIdx + 1; j < latex.length; j++) {
          if (latex[j] === '{') { brace2 = j; break; }
          else if (!/\s/.test(latex[j])) break;
        }
        if (brace2 !== -1) {
          const arg2 = extractGroup(latex, brace2);
          if (arg2) {
            const numElems = parseLatexToOmmlElements(arg1.content);
            const denElems = parseLatexToOmmlElements(arg2.content);
            elements.push(new MathFraction({
              numerator: numElems.length > 0 ? numElems : [new MathRun('1')],
              denominator: denElems.length > 0 ? denElems : [new MathRun('1')]
            }));
            i = arg2.endIdx + 1;
            continue;
          }
        }
      }
    }

    // Single-digit/char fraction shorthand: \frac12
    const shortFracMatch = /^\\(?:d|c)?frac\s*([a-zA-Z0-9])\s*([a-zA-Z0-9])/.exec(latex.substring(i));
    if (shortFracMatch) {
      flushText();
      elements.push(new MathFraction({
        numerator: [new MathRun(shortFracMatch[1])],
        denominator: [new MathRun(shortFracMatch[2])]
      }));
      i += shortFracMatch[0].length;
      continue;
    }

    // 2. Radicals: \sqrt[n]{x} or \sqrt{x}
    const sqrtMatch = /^\\sqrt\s*(\[[^\]]*\])?\s*\{/.exec(latex.substring(i));
    if (sqrtMatch) {
      flushText();
      let degreeElems = null;
      if (sqrtMatch[1]) {
        const degText = sqrtMatch[1].slice(1, -1);
        degreeElems = parseLatexToOmmlElements(degText);
      }
      const braceStart = latex.indexOf('{', i + (sqrtMatch[1] ? sqrtMatch[1].length : 0));
      const radArg = extractGroup(latex, braceStart);
      if (radArg) {
        const radElems = parseLatexToOmmlElements(radArg.content);
        const radOpts = {
          children: radElems.length > 0 ? radElems : [new MathRun('x')]
        };
        if (degreeElems && degreeElems.length > 0) {
          radOpts.degree = degreeElems;
        }
        elements.push(new MathRadical(radOpts));
        i = radArg.endIdx + 1;
        continue;
      }
    }

    // 3. Subscripts and Superscripts: x^2, x_1, x_1^2, x^2_1
    // Look ahead if current character or textBuffer last char has ^ or _
    if (latex[i] === '^' || latex[i] === '_') {
      const firstIsSup = latex[i] === '^';
      i++; // skip ^ or _
      
      // Get the base: pop last element or last char from textBuffer
      let baseElem;
      if (textBuffer.length > 0) {
        const lastChar = textBuffer.slice(-1);
        textBuffer = textBuffer.slice(0, -1);
        flushText();
        baseElem = new MathRun(lastChar);
      } else if (elements.length > 0) {
        baseElem = elements.pop();
      } else {
        baseElem = new MathRun(' ');
      }

      // Extract first script
      let firstScriptStr = "";
      if (latex[i] === '{') {
        const group = extractGroup(latex, i);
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

      // Check if immediately followed by second script (_ if first was ^, or ^ if first was _)
      const secondChar = firstIsSup ? '_' : '^';
      let secondScriptStr = null;
      if (i < latex.length && latex[i] === secondChar) {
        i++;
        if (latex[i] === '{') {
          const group = extractGroup(latex, i);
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
        const supElems = parseLatexToOmmlElements(supStr);
        const subElems = parseLatexToOmmlElements(subStr);
        elements.push(new MathSubSuperScript({
          children: [baseElem],
          superScript: supElems.length > 0 ? supElems : [new MathRun('')],
          subScript: subElems.length > 0 ? subElems : [new MathRun('')]
        }));
      } else if (firstIsSup) {
        const supElems = parseLatexToOmmlElements(firstScriptStr);
        elements.push(new MathSuperScript({
          children: [baseElem],
          superScript: supElems.length > 0 ? supElems : [new MathRun('')]
        }));
      } else {
        const subElems = parseLatexToOmmlElements(firstScriptStr);
        elements.push(new MathSubScript({
          children: [baseElem],
          subScript: subElems.length > 0 ? subElems : [new MathRun('')]
        }));
      }
      continue;
    }

    // 4. Text wrappers: \text{...}, \mathrm{...}, \mathbf{...}, \ce{...}
    const textWrapperMatch = /^\\(text|mathrm|mathbf|mathit|textbf|textrm|textit|ce)\s*\{/.exec(latex.substring(i));
    if (textWrapperMatch) {
      flushText();
      const braceStart = latex.indexOf('{', i);
      const group = extractGroup(latex, braceStart);
      if (group) {
        elements.push(new MathRun(group.content));
        i = group.endIdx + 1;
        continue;
      }
    }

    // 5. Greek letters & symbols
    let matchedSymbol = false;
    for (const [cmd, sym] of Object.entries(GREEK_AND_SYMBOLS)) {
      if (latex.startsWith(cmd, i)) {
        // verify command boundary
        const nextChar = latex[i + cmd.length];
        if (!nextChar || !/[a-zA-Z]/.test(nextChar)) {
          flushText();
          elements.push(new MathRun(sym));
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
        textBuffer += latex[i] === '\\' && latex[i+1] === '{' ? '{' : latex[i];
        i += (latex[i] === '\\' && latex[i+1] === '{') ? 2 : 1;
      }
      continue;
    }
    if (latex.startsWith('\\right', i)) {
      i += 6;
      while (latex[i] === ' ') i++;
      if (i < latex.length) {
        textBuffer += latex[i] === '\\' && latex[i+1] === '}' ? '}' : latex[i];
        i += (latex[i] === '\\' && latex[i+1] === '}') ? 2 : 1;
      }
      continue;
    }

    // 8. Other backslash escapes or commands
    if (latex[i] === '\\') {
      const cmdMatch = /^\\[a-zA-Z]+/.exec(latex.substring(i));
      if (cmdMatch) {
        // Skip unknown macro or append text
        i += cmdMatch[0].length;
        continue;
      } else {
        // Escaped character like \{ or \% or \$
        i++;
        if (i < latex.length) {
          textBuffer += latex[i];
          i++;
        }
        continue;
      }
    }

    // Normal character
    textBuffer += latex[i];
    i++;
  }

  flushText();
  return elements;
}

// Helper to convert a string with mixed text and LaTeX ($...$, $$...$$, \(...\), \[...\]) into Paragraph children
function parseTextToParagraphRuns(text, baseStyle = {}) {
  const runs = [];
  if (!text) return runs;

  // Regex to split by math delimiters
  // 1. $$...$$ or \[...\]
  // 2. $...$ or \(...\)
  const mathRegex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$\n]+?\$|\\\(.+?\\\))/g;

  let lastIdx = 0;
  let match;

  while ((match = mathRegex.exec(text)) !== null) {
    const rawMatch = match[0];
    const matchIdx = match.index;

    // Plain text before this math block
    if (matchIdx > lastIdx) {
      const plainText = text.substring(lastIdx, matchIdx);
      if (plainText.length > 0) {
        runs.push(new TextRun({
          text: plainText,
          size: baseStyle.size || 21,
          font: baseStyle.font || "Calibri",
          color: baseStyle.color || "111111",
          bold: baseStyle.bold || false,
          italics: baseStyle.italics || false
        }));
      }
    }

    // Strip delimiters to extract LaTeX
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

    const ommlElements = parseLatexToOmmlElements(latexContent);
    if (ommlElements.length > 0) {
      runs.push(new DocxMath({ children: ommlElements }));
    } else {
      runs.push(new TextRun({
        text: rawMatch,
        size: baseStyle.size || 21,
        font: baseStyle.font || "Calibri",
        color: baseStyle.color || "111111"
      }));
    }

    lastIdx = matchIdx + rawMatch.length;
  }

  // Trailing plain text
  if (lastIdx < text.length) {
    const trailing = text.substring(lastIdx);
    if (trailing.length > 0) {
      runs.push(new TextRun({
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

// Test script
console.log("Testing OMML Parser...");

const testString1 = "Find the roots of the quadratic equation: $ax^2 + bx + c = 0$, where $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$.";
const runs1 = parseTextToParagraphRuns(testString1);
console.log("Test 1 runs count:", runs1.length);

const testString2 = "The wavelength is given by $\\lambda = \\frac{h}{p}$ where $p = m v_1$.";
const runs2 = parseTextToParagraphRuns(testString2);
console.log("Test 2 runs count:", runs2.length);

const p1 = new Paragraph({ children: runs1 });
const p2 = new Paragraph({ children: runs2 });

const doc = new Document({ sections: [{ children: [p1, p2] }] });
Packer.toBuffer(doc).then(buf => {
  console.log("Successfully generated DOCX with parsed OMML! Output size in bytes:", buf.length);
  process.exit(0);
}).catch(err => {
  console.error("Error packing docx:", err);
  process.exit(1);
});
