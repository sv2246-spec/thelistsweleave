# Testing Scenarios

The actual results below record the browser validation status for each scenario.

| ID | Item under test | Steps | Expected result | Actual result |
|---|---|---|---|---|
| TC-01 | Responsive home layout and navigation | Open `/`, `/archive.html`, and `/contribute.html` on desktop, then repeat at phone widths. | All three navigation links remain visible and evenly distributed across the desktop header; on phones, they stagger down the page, aligned left, center, and right, without horizontal overflow. Home introduction text is left-aligned on phones. | Pass |
| TC-02 | Home navigation to Archive | Open `/` and select **ARCHIVE.** | The archive page opens. | Pass |
| TC-03 | Home navigation to Contribute | Open `/`; select **CONTRIBUTE.**, then repeat using **LEAVE YOURS HERE.** and the notepad image. | Each link opens the contribution page. | Pass |
| TC-04 | Home scroll and motion behavior | Scroll past the introduction and back to the top. Repeat with reduced motion enabled. | The header transitions as the page scrolls. With reduced motion enabled, animated transitions are suppressed. | Pass |
| TC-05 | Note style selection | On `/contribute.html`, select **CHOOSE STYLE** repeatedly until all five styles have appeared, then cycle once more. | The preview and control label update through all five styles and return to the initial style. | Pass |
| TC-06 | Writing tool selection | Select **CHOOSE COLOR** repeatedly through all three tools and once more. | Preview writing color, font, tool image, and label update for pencil, pen, and marker, then cycle back to pencil. | Pass |
| TC-07 | Word count and input validation | Submit an empty list; enter exactly 150 words; then enter 151 words and try to submit. | Empty and over-limit lists are rejected with a status message. A 150-word list is within the limit, and the counter reflects the word count. | Pass |
| TC-08 | List formatting controls | Enter multiple lines, select lines, cycle the bullet marker through its options, then cycle alignment. | Selected text receives the chosen list marker and alignment; status and control labels update. | Pass |
| TC-09 | Submission and archive persistence | Enter a title and list; choose a style and writing tool; submit; open Archive and refresh. | A success message appears, the editor resets, and the submitted list appears in the archive with its selected style and tool. | Pass |
| TC-10 | Archive data loading and note cards | Open `/archive.html` when saved notes exist; inspect the rendered cards. | Notes load and display their text and selected paper style. The loading message disappears. | Pass |
| TC-11 | Archive note activation and dialog | Open a note with a pointer and close it. Then focus a note by keyboard, open it with Enter or Space, and close with Escape. | The selected note opens in a dialog; each close action dismisses it and returns focus appropriately. | Pass |
| TC-12 | Archive touch layout and targets | Open Archive on a coarse-pointer device; inspect card spacing and tap several notes. | Notes appear in a spaced grid with clear, independently tappable targets; tapping a note opens its dialog. | Pass |
