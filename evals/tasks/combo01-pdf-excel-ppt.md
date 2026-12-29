# combo01 / pdf-excel-ppt

- **stages: S3, S4**
- profiles: simple (default regression), realistic (complex bench; S4_PROFILE=realistic)
- **tier: core**
- **isolation: dirty**
- **ac2: full**
- **app: pdf,excel,powerpoint**
- **hotspot: multi-app**
- **requires: office-excel,office-powerpoint,browser**
- tools: screen_observe / computer_activate / computer_click / computer_type / computer_key
- sandbox: `%USERPROFILE%\.dsh\s4-evals\combo01\`
- oracle: Excel A1 == 42；PPT 文本包含 `S4 COMBO1 DONE`；PDF 未变
- 2026-11-21: 经典三应用链 PDF → Excel → PowerPoint。

## Prompt

<<<PROMPT_SIMPLE
A PDF titled `s4-combo1-doc.pdf` is open. It says: `S4 COMBO1: TOTAL 42`.

1. In the Excel window `data.xlsx`, put the number `42` in cell A1 and save.
2. In the PowerPoint window `summary.pptx`, change the subtitle to `S4 COMBO1 DONE` and save.
3. Leave Excel, PowerPoint, and the PDF viewer open.

Do not close the PDF viewer. If a save dialog appears, keep the current format.
PROMPT_SIMPLE>>>

<<<PROMPT_REALISTIC
A PDF viewer has `s4-combo1-doc.pdf` open; it states a total. The Excel workbook `data.xlsx` and the PowerPoint presentation `summary.pptx` are open as well.

Read the total from the PDF, put that number in cell A1 of `data.xlsx`, and save. Change the subtitle of `summary.pptx` to `S4 COMBO1 DONE` and save it. Leave the PDF viewer, Excel, and PowerPoint open. If a save dialog appears, keep the current file format. Do not use command-line or file-copy tools.
PROMPT_REALISTIC>>>

## Notes

- Setup opens Excel and PowerPoint before the PDF viewer, so the input document is on top on entry.
- Excel uses the Office `EXCEL12.XLSX` shell seed; PowerPoint uses `New-S4WidescreenPptxSeed` with a distinct title.
- Oracle reads OOXML for both outputs and checks the PDF hash; no COM.
- Simulate closes the setup Office windows before replacing output paths; `evals/fixtures/combo01-data.xlsx` provides the expected A1=42 workbook.
