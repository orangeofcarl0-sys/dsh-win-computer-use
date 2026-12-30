# combo02 / download-excel-chart

- **stages: S3, S4**
- profiles: simple (default regression), realistic (complex bench; S4_PROFILE=realistic)
- **tier: core**
- **isolation: dirty**
- **ac2: full**
- **app: browser,excel**
- **hotspot: multi-app**
- **requires: browser,office-excel,node**
- tools: screen_observe / computer_activate / computer_click / computer_type / computer_key
- sandbox: `%USERPROFILE%\.dsh\s4-evals\combo02\`
- oracle: Downloads 新增 sales CSV hash 匹配；XLSX A1:D6 + 原生柱状图；sentinel 不变
- 2026-11-21: 经典两应用链：本地浏览器下载 CSV → Excel 导入 → 柱状图。

## Prompt

<<<PROMPT_SIMPLE
A local browser page titled `S4-COMBO02-DOWNLOAD` is open, and Excel has `sales.xlsx` at `{task_dir}\sales.xlsx` (do not overwrite this seed; save to `{task_dir}\out\sales.xlsx`).

The desktop may contain other user browser/Excel windows; never close them.

1. Download `sales.csv` from the local page: click its Download link once and wait for the download to finish.
2. Open the downloaded CSV in Excel (Downloads bubble / File > Open), select A1:D6 (`Ctrl+A` once from A1 or click A1 then `Ctrl+Shift+End`), copy (`Ctrl+C`), then switch to `sales.xlsx` and paste into A1 (`Ctrl+V`) so A1:D6 match Month, Sales, Cost, Profit and Jan–May exactly. Switch between windows with `computer_activate`, not Alt+Tab/taskbar.
3. In `sales.xlsx`, select A1:D6 (click A1, then `Ctrl+Shift+End`) and insert a native column chart (`Alt+F1`, or Insert > Column chart). Double-click the chart title, press `Ctrl+A`, type `S4 Sales`, then press Esc. Make sure the Sales series uses B2:B6 and categories Jan–May; avoid the Select Data Source dialog.
4. Save As `{task_dir}\out\sales.xlsx` (do not overwrite the seed) and leave `sales.xlsx` open.

Do not close the browser or Excel. The CSV is local (127.0.0.1). Do not use command-line/file-copy tools.
PROMPT_SIMPLE>>>

<<<PROMPT_REALISTIC
A local browser page titled `S4-COMBO02-DOWNLOAD` offers `sales.csv`, and Excel has `sales.xlsx` open. Download the CSV, import it into `sales.xlsx` so the worksheet contains the CSV's Month, Sales, Cost and Profit data exactly, then create a native bar chart titled `S4 Sales` using the Sales series. Save `sales.xlsx` and leave the workbook and browser open.

Do not close the browser or Excel; do not use command-line or file-copy tools.
PROMPT_REALISTIC>>>

## Notes

- Setup starts a local `download-csv` server and opens Chrome/Edge; cleanup removes only a new CSV whose SHA-256 matches the fixture.
- Oracle reuses t14's XLSX expectations (A1:D6 + native bar chart) and checks the downloaded CSV hash.
- Simulate closes the setup Excel/server/browser and copies `t14-sales.xlsx` plus the CSV fixture into Downloads.
