// Comprehensive test for OMML Math in full DOCX generation pipeline
const docx = require('../chrome-extension/libs/docx.umd.js');
const fs = require('fs');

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

const GREEK_AND_SYMBOLS = {
  '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\epsilon': 'ε',
  '\\theta': 'θ', '\\lambda': 'λ', '\\mu': 'μ', '\\nu': 'ν', '\\xi': 'ξ',
  '\\pi': 'π', '\\rho': 'ρ', '\\sigma': 'σ', '\\tau': 'τ', '\\omega': 'ω',
  '\\Delta': 'Δ', '\\Omega': 'Ω',
  '\\pm': '±', '\\mp': '∓', '\\times': '×', '\\div': '÷', '\\cdot': '·',
  '\\leq': '≤', '\\le': '≤', '\\geq': '≥', '\\ge': '≥', '\\neq': '≠', '\\ne': '≠',
  '\\approx': '≈', '\\infty': '∞', '\\rightarrow': '→', '\\to': '→',
  '\\degree': '°', '\\circ': '°'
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

    // Single-char fraction: \frac12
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

    // 2. Radicals: \sqrt[n]{x} or \sqrt{x}
    const sqrtMatch = /^\\sqrt\s*(\[[^\]]*\])?\s*\{/.exec(latex.substring(i));
    if (sqrtMatch) {
      flushText();
      let degreeElems = null;
      if (sqrtMatch[1]) {
        const degText = sqrtMatch[1].slice(1, -1);
        degreeElems = parseLatexToOmmlElements(degText, dc);
      }
      const braceStart = latex.indexOf('{', i + (sqrtMatch[1] ? sqrtMatch[1].length : 0));
      const radArg = extractGroup(latex, braceStart);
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

    // 4. Text wrappers
    const textWrapperMatch = /^\\(text|mathrm|mathbf|mathit|textbf|textrm|textit|ce)\s*\{/.exec(latex.substring(i));
    if (textWrapperMatch) {
      flushText();
      const braceStart = latex.indexOf('{', i);
      const group = extractGroup(latex, braceStart);
      if (group) {
        elements.push(new dc.MathRun(group.content));
        i = group.endIdx + 1;
        continue;
      }
    }

    // 5. Greek letters & symbols
    let matchedSymbol = false;
    for (const [cmd, sym] of Object.entries(GREEK_AND_SYMBOLS)) {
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

    // 8. Escape sequences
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
  // 3. Bare \frac{...}{...} or \sqrt{...}
  const mathRegex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$\n]+?\$|\\\(.+?\\\)|\\[a-zA-Z]+(?:\{[^{}]*\})*(?:\[[^\]]*\])?(?:\{[^{}]*\})*)/g;

  let lastIdx = 0;
  let match;

  while ((match = mathRegex.exec(text)) !== null) {
    const rawMatch = match[0];
    const matchIdx = match.index;

    // Plain text before this math block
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

    const ommlElements = parseLatexToOmmlElements(latexContent, dc);
    if (ommlElements.length > 0) {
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

  // Trailing plain text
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

// Create sample exam questions
const questions = [
  {
    qNum: "Q1. ",
    body: "Solve for x in the equation $\\frac{x^2 - 4}{x + 2} = 6$. Also find $\\sqrt{x + 7}$.",
    options: [
      { marker: "(a)", text: "$x = 8$" },
      { marker: "(b)", text: "$x = \\frac{1}{2}$" },
      { marker: "(c)", text: "$\\sqrt{15}$" },
      { marker: "(d)", text: "None of these" }
    ]
  },
  {
    qNum: "Q2. ",
    body: "In a right triangle, if $\\sin \\theta = \\frac{3}{5}$, calculate the value of $\\cos^2 \\theta + \\tan \\theta$.",
    options: [
      { marker: "(a)", text: "$\\frac{16}{25}$" },
      { marker: "(b)", text: "$\\frac{139}{100}$" },
      { marker: "(c)", text: "$1$" },
      { marker: "(d)", text: "$0$" }
    ]
  }
];

const paragraphs = [];
for (const q of questions) {
  const statementRuns = [
    new docxClasses.TextRun({ text: q.qNum, bold: true, size: 21, font: "Calibri", color: "000000" }),
    ...parseTextToParagraphRuns(q.body, { size: 21, font: "Calibri", color: "111111" }, docxClasses)
  ];
  paragraphs.push(new Paragraph({ children: statementRuns, spacing: { before: 120, after: 40 } }));

  for (const opt of q.options) {
    const optRuns = [
      new docxClasses.TextRun({ text: `${opt.marker} `, bold: true, size: 20, font: "Calibri", color: "000000" }),
      ...parseTextToParagraphRuns(opt.text, { size: 20, font: "Calibri", color: "222222" }, docxClasses)
    ];
    paragraphs.push(new Paragraph({ indent: { left: 540 }, children: optRuns, spacing: { before: 20, after: 20 } }));
  }
}

const doc = new Document({ sections: [{ children: paragraphs }] });
Packer.toBuffer(doc).then(buf => {
  fs.writeFileSync('sample.docx', buf);
  console.log("Generated and saved sample.docx with OMML equations! Size:", buf.length);
  process.exit(0);
}).catch(err => {
  console.error("Packer failed:", err);
  process.exit(1);
});
