# KnowledgeBoat Exporter — Chrome Extension (v1.2.0)

A Chrome Extension (Manifest V3) built to **scrape questions one by one automatically from the screen** on **knowledgeboat.com** and compile them into a universally compatible Microsoft Word **DOCX** examination paper for **Expert Classes Rourkela**.

---

## 🎯 Key Capabilities in v1.2.0

### 1. 🔍 One-by-One Screen Auto-Capture
- **Live Screen Observer**: As you browse or view questions on KnowledgeBoat, the extension automatically detects the question in your viewport and adds it to your active **Question Basket**.
- **No Duplicates**: Uses content fingerprinting so viewing the same question twice will never duplicate it.
- **On-Screen Feedback**: Brief notification toast (`✓ Added to Paper: Q3`) alerts you every time a new question enters your basket.

### 2. ⏩ Sequential Auto-Next Scraper
- If you are on step-by-step or paginated question pages with "Next" links, click **⏩ Next & Scrape** on the floating dock.
- The extension captures the current question, automatically clicks "Next", captures the next question, and continues advancing until the end of the exercise!

### 3. 📥 Question Basket (Cross-Page Accumulator)
- The Question Basket persists in your browser storage.
- You can collect 3 questions from Chapter 1, navigate to Chapter 5 and collect 4 questions, and then compile all 7 into a single unified examination paper.
- Click **📋 Basket** to view all collected questions, remove any unwanted ones, or clear the queue.

### 4. 📝 Universal DOCX Compilation (Supported by All Major Docs Openers)
- The compiled `.docx` file is built using the standard Office OpenXML (ISO/IEC 29500 / ECMA-376) specification.
- **100% Guaranteed Compatibility with**:
  - ✅ **Microsoft Word** (Windows, Mac, iOS, Android, and Office Online 365)
  - ✅ **Google Docs** (Open/Upload directly in Google Drive with clean layout)
  - ✅ **LibreOffice Writer / OpenOffice**
  - ✅ **WPS Office**
  - ✅ **Apple Pages**
- **Clean Formatting**:
  - Header: **EXPERT CLASSES ROURKELA** + tagline *"Learn Today. Lead Tomorrow"*
  - Two-column alignment for Subject, Class, Time, and Max Marks using standard tab stops
  - General Instructions section
  - Sequential question numbering (`Q1. `, `Q2. `, ...) with right-aligned `[Marks]`
  - Indented MCQ options `(A) ... (B) ... (C) ... (D) ...`
  - **LaTeX Math to Universal Unicode Conversion**: Fractions (`\frac`), powers (`x²`), square roots (`√`), and scientific symbols (`π, θ, ±, ≤, ≥, ×, ÷, °`) convert cleanly into native unicode characters so formulas display properly in Google Docs, Word, and LibreOffice without missing equation plugins.
  - Page footer with running page count ("Page X of Y").

---

## 📦 How to Install / Reload in Chrome

1. Open Chrome and go to: `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner).
3. Find **KnowledgeBoat Exporter** and click the 🔄 **Refresh / Reload** button.
   - If loading for the first time, click **Load unpacked** and select:
     ```
     c:\Users\user\Desktop\Projects\Expert Classes Android App\chrome-extension
     ```
4. Pin the **KB** extension icon to your toolbar.

---

## 🚀 How to Use

1. Go to any solutions or exercise page on [knowledgeboat.com](https://www.knowledgeboat.com).
2. The **Paper Collector** dock appears in the bottom-right corner:
   - **Auto-Collect on Screen** is ON by default: as you scroll or view questions, each question is automatically added to your basket!
   - Click **+ Add Current** to manually add the question currently in view.
   - Click **+ Add All Page** to grab all questions on the page at once.
   - Click **⏩ Next & Scrape** to auto-step through paginated questions.
   - Click **📋 Basket** to review or delete collected questions.
3. Click **⚡ Compile to DOCX** at any time:
   - Instantly compiles all collected questions into your formatted, universally supported Word `.docx` file and downloads it!
