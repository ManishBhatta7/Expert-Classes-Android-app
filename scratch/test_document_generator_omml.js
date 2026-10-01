// Test DocumentGenerator.generateDOCX with OMML Native Math Equations
const DocumentGenerator = require('../chrome-extension/document-generator.js');
const fs = require('fs');
const assert = require('assert');

async function testOmmlExport() {
  console.log("Testing DocumentGenerator.generateDOCX with OMML equations...");

  const mockExportData = {
    metadata: {
      subject: "Mathematics & Physics",
      chapter: "Quadratic Equations and Optics",
      grade: "Class 10",
      session: "2026-2027"
    },
    questions: [
      {
        id: "q1",
        category: "mcq",
        body: "Find the roots of the quadratic equation $ax^2 + bx + c = 0$, given by the quadratic formula $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$.",
        options: [
          { marker: "(a)", text: "$x = \\frac{-b + \\sqrt{D}}{2a}$" },
          { marker: "(b)", text: "$x = \\frac{-b - \\sqrt{D}}{2a}$" },
          { marker: "(c)", text: "Both (a) and (b)" },
          { marker: "(d)", text: "None of these" }
        ],
        marks: 1
      },
      {
        id: "q2",
        category: "sa",
        body: "A ray of light traveling from medium 1 to medium 2 has refractive index $\\mu = \\frac{\\sin i}{\\sin r} = \\frac{v_1}{v_2}$. If $i = 45^\\circ$ and $r = 30^\\circ$, calculate $\\mu$.",
        options: [],
        marks: 2
      }
    ]
  };

  const result = await DocumentGenerator.generateDOCX(mockExportData);
  assert(result.success, "DOCX generation should report success");
  assert(result.blob, "Result should contain generated buffer/blob");
  const blobSize = result.blob.size || result.blob.length;
  assert(blobSize > 5000, `Buffer size (${blobSize}) should be substantial`);

  const buffer = Buffer.isBuffer(result.blob) ? result.blob : Buffer.from(await result.blob.arrayBuffer());
  fs.writeFileSync('test_output.docx', buffer);
  console.log("Saved test_output.docx, size:", blobSize);

  // Inspect the generated XML using zip inspection
  const child_process = require('child_process');
  const psOutput = child_process.execSync(
    'powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip = [System.IO.Compression.ZipFile]::OpenRead(\'test_output.docx\'); $entry = $zip.Entries | Where-Object { $_.FullName -eq \'word/document.xml\' }; $reader = New-Object System.IO.StreamReader($entry.Open()); $content = $reader.ReadToEnd(); $reader.Close(); $zip.Dispose(); Write-Output (\'m:oMath count: \' + ([regex]::Matches($content, \'<m:oMath>\').Count)); Write-Output (\'m:f count: \' + ([regex]::Matches($content, \'<m:f>\').Count)); Write-Output (\'m:rad count: \' + ([regex]::Matches($content, \'<m:rad>\').Count)); Write-Output (\'m:sSup count: \' + ([regex]::Matches($content, \'<m:sSup>\').Count));"'
  ).toString();

  console.log(psOutput);

  assert(psOutput.includes("m:oMath count:"), "Should contain m:oMath");
  assert(!psOutput.includes("m:oMath count: 0"), "Should have non-zero m:oMath count");
  assert(!psOutput.includes("m:f count: 0"), "Should have non-zero m:f (fractions) count");
  assert(!psOutput.includes("m:rad count: 0"), "Should have non-zero m:rad (radicals) count");

  // Clean up
  fs.unlinkSync('test_output.docx');
  console.log("✅ Feature 5: Native Word Math Equations (OMML) Successfully Verified!");
}

testOmmlExport().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
