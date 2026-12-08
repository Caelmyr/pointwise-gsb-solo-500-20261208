# Ratchet Deck

Ratchet Deck 在浏览器里记录原齿圈的卷绕行程，并能把原件装到独立验夹。手柄、原行程表和验夹分成三个工作区。

在项目根目录运行 `python3 -m http.server 8000`，用浏览器打开 `http://localhost:8000/`。页面直接加载本地模块。

- 在手柄台操作原齿圈，查看实际手柄位、承位和行程记录。
- 从旧行程表查看本次操作证据和导出；声音和图面与当前行程对应。
- 在验夹区选择 Even、Offset 或 Covered，按夹台操作查看起位、承位和回退记录。验夹另有自己的读数表与存票。

运行 `node --test --test-reporter=tap test/deck.test.mjs` 检查普通齿圈、行程、验夹、记录和存开。
