"use strict";

const {
  Plugin,
  openTab,
  showMessage,
  fetchSyncPost,
  getActiveEditor,
  getFrontend,
  Menu,
  Dialog,
} = require("siyuan");
const fs = require("fs");
const path = require("path");

const BRAND_NAME = "Lin-K";
const BRAND_ID = "lin-k";
const TAB_TYPE = `${BRAND_ID}-tab`;
const DATA_KEYS = {
  state: "lin-k-state",
  words: "lin-k-known-words",
  phrases: "lin-k-known-phrases",
  aiConfig: "lin-k-ai-config",
  aiLogs: "lin-k-ai-logs",
  flashcards: "lin-k-flashcards",
  settings: "lin-k-settings",
  courses: "lin-k-courses",
};
const LEGACY_SETTINGS_KEYS = {
  aiConfig: "lingq-lite-ai-config",
  settings: "lingq-lite-settings",
};

const DEFAULT_SETTINGS = {
  baseUrl: "https://api.moleapi.com/v1/chat/completions",
  apiKey: "",
  model: "gpt-5-mini",
  aiTimeoutMs: 30000,
  flashcardDocPath: "/Lin-K/Flashcards",
  flashcardNotebookId: "",
};
const DEFAULT_RIFF_DECK_ID = "20230218211946-2kw8jgx";

const AI_LOG_FILE_NAME = "ai-debug.log";

const TOPBAR_ICON_ID = "iconLinK";
const LEARNING_DOCK_ICON_ID = "iconLinKLearning";
const TOPBAR_ICON_SYMBOL = `
  <symbol id="${TOPBAR_ICON_ID}" viewBox="0 0 32 32">
    <rect x="3" y="3" width="26" height="26" rx="8" fill="#B74D2C"></rect>
    <path d="M11 8.5V23.5H21" fill="none" stroke="#FFF8F2" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"></path>
  </symbol>
  <symbol id="${LEARNING_DOCK_ICON_ID}" viewBox="0 0 32 32">
    <rect x="4" y="4" width="24" height="24" rx="7" fill="#F5E7D4" stroke="#B74D2C" stroke-width="2"></rect>
    <path d="M10 10.5V21.5H20.5" fill="none" stroke="#8F381E" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path>
    <path d="M22 11L23.8 12.8L18.2 18.4L15.4 15.6" fill="none" stroke="#D1843F" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path>
  </symbol>
`;

const APP_HTML = `
  <div class="page-shell">
    <section id="libraryView" class="app-view">
      <section class="panel panel-library">
        <div class="section-heading">
          <div>
            <h2 id="libraryTitle">Learning Library</h2>
            <p id="libraryCopy" class="utility-copy">Import materials here, then open one to start reading.</p>
          </div>
          <div class="top-actions">
            <button id="openSettingsBtn" class="ghost-button" type="button">Open Settings</button>
          </div>
        </div>

        <section class="library-import">
          <div class="section-heading">
            <h3 id="lessonInputTitle">Lesson Input</h3>
            <button id="loadSampleBtn" class="ghost-button" type="button">Load Sample</button>
          </div>
          <label id="lessonTitleLabel" class="field-label" for="lessonTitle">Title</label>
          <input id="lessonTitle" class="text-input" type="text" placeholder="Example: A Short Story About Language">
          <div class="section-heading compact">
            <label id="lessonFileLabel" class="field-label no-margin" for="lessonFile">Import File</label>
            <span id="importStatus" class="hint-text">Supports .txt, .srt, and .epub</span>
          </div>
          <input id="lessonFile" class="file-input" type="file" accept=".txt,.srt,.epub,text/plain,application/x-subrip,application/epub+zip">
          <label id="lessonTextLabel" class="field-label" for="lessonText">Text</label>
          <textarea id="lessonText" class="text-area compact-input" placeholder="Paste an article, transcript, or subtitle text"></textarea>
          <div class="editor-actions">
            <button id="renderLessonBtn" class="primary-button" type="button">Save To Library</button>
            <button id="importCurrentDocBtn" class="ghost-button" type="button">Import Current Doc</button>
            <button id="clearLessonBtn" class="ghost-button" type="button">Clear Text</button>
          </div>
        </section>

        <section class="library-shelf">
          <div class="section-heading settings-heading">
            <h3 id="courseLibraryTitle">Library Shelf</h3>
          </div>
          <div class="course-table-wrap">
            <table class="course-table">
              <thead>
                <tr>
                  <th id="courseTitleHeader">Course</th>
                  <th id="courseCategoryHeader">Category</th>
                  <th id="courseStatusHeader">Status</th>
                  <th id="courseNewHeader">New</th>
                  <th id="courseLearningHeader">Learning</th>
                  <th id="courseKnownHeader">Known</th>
                  <th id="courseUpdatedHeader">Updated</th>
                  <th id="courseActionHeader">Open</th>
                </tr>
              </thead>
              <tbody id="courseLibraryBody"></tbody>
            </table>
            <div id="courseLibraryEmpty" class="empty-state">No saved courses yet.</div>
          </div>
        </section>

        <p id="aiLogPathNote" class="hint-text"></p>
      </section>
    </section>

    <section id="readerView" class="app-view hidden">
      <main class="layout">
        <section class="panel panel-reader">
          <div class="section-heading">
            <div class="top-actions">
              <button id="backToLibraryBtn" class="ghost-button" type="button">Back To Library</button>
            </div>
            <div class="top-actions">
              <button id="resetProgressBtn" class="ghost-button danger" type="button">Reset Progress</button>
            </div>
          </div>
          <div class="section-heading compact">
            <h2 id="readerTitle">Reader</h2>
          </div>

          <div id="readerEmpty" class="empty-state">
            After you add text, words become clickable so you can label and review them.
          </div>

          <div id="sentenceControls" class="sentence-controls hidden">
            <button id="prevSentenceBtn" class="ghost-button" type="button">Previous Page</button>
            <div class="sentence-meta">
              <strong id="sentenceCounter">Page 1 / 1</strong>
              <span id="sentenceModeLabel" class="hint-text">Reading chunk</span>
            </div>
            <button id="nextSentenceBtn" class="ghost-button" type="button">Next Page</button>
          </div>
          <article id="readerContent" class="reader-content" aria-live="polite"></article>
        </section>

        <aside class="sidebar-stack">
          <section class="panel panel-inspector">
            <div class="section-heading">
              <h2 id="wordPanelTitle">Word Panel</h2>
            </div>
            <div id="wordEmpty" class="empty-state">
              Click a word in the reader first.
            </div>
            <div id="wordCard" class="word-card hidden">
              <div class="word-header">
                <strong id="selectedWord">word</strong>
                <span id="selectedStatusBadge" class="status-badge">New</span>
              </div>
              <div class="section-heading compact">
                <label id="wordMeaningLabel" class="field-label no-margin" for="wordMeaning">Chinese Meaning</label>
                <button id="aiExplainBtn" class="ghost-button" type="button">AI Explain</button>
              </div>
              <textarea id="wordMeaning" class="note-area" placeholder="Chinese meaning or your own notes"></textarea>
              <label id="wordAnalysisLabel" class="field-label" for="wordAnalysis">Analysis</label>
              <textarea id="wordAnalysis" class="note-area analysis-area" placeholder="Part of speech, nuance, usage, memory hooks"></textarea>
              <label id="wordContextLabel" class="field-label">Latest Context</label>
              <p id="wordContext" class="context-card">No context yet.</p>
              <div class="status-actions">
                <button id="togglePhraseModeBtn" class="ghost-button" type="button">Phrase Mode</button>
                <button id="addPhraseBtn" class="primary-button hidden" type="button">Add Phrase</button>
                <button class="status-button status-new" data-status="new" type="button">Mark New</button>
                <button class="status-button status-learning" data-status="learning" type="button">Mark Learning</button>
                <button class="status-button status-known" data-status="known" type="button">Mark Known</button>
              </div>
            </div>
          </section>

          <details class="panel panel-review review-panel">
            <summary class="utility-summary">
              <div>
                <strong id="reviewQueueTitle">Review Queue & More</strong>
                <p id="reviewQueueCopy" class="utility-copy">Expand to show more options.</p>
                <div class="review-summary-stats">
                  <span class="summary-pill"><strong id="knownCount">0</strong><label id="knownCountLabel">Known</label></span>
                  <span class="summary-pill"><strong id="learningCount">0</strong><label id="learningCountLabel">Learning</label></span>
                  <span class="summary-pill"><strong id="newCount">0</strong><label id="newCountLabel">New</label></span>
                </div>
              </div>
              <span class="utility-toggle"></span>
            </summary>
            <div class="utility-body review-body">
              <section class="utility-section">
                <div class="section-heading settings-heading">
                  <h2 id="reviewQueueInnerTitle">Review Queue</h2>
                </div>
                <div class="top-actions review-tools">
                  <button id="addLearningToFlashcardsBtn" class="ghost-button" type="button">Add Learning To Flashcards</button>
                  <button id="exportCardsBtn" class="ghost-button" type="button">Export Flashcards</button>
                  <button id="shuffleReviewBtn" class="ghost-button" type="button">Shuffle</button>
                </div>
                <div id="reviewEmpty" class="empty-state">
                  No review words yet. Mark a few words as new or learning.
                </div>
                <div id="reviewList" class="review-list"></div>
              </section>

              <section class="utility-section">
                <div class="section-heading settings-heading">
                  <h2 id="aiConfigTitle">AI & Flashcard Settings</h2>
                  <div class="top-actions">
                    <button id="readerOpenSettingsBtn" class="ghost-button" type="button">Open Settings</button>
                  </div>
                </div>
                <p id="settingsManageHint" class="hint-text"></p>
              </section>
            </div>
          </details>
        </aside>
      </main>
    </section>
  </div>

  <template id="reviewItemTemplate">
    <article class="review-item">
      <div>
        <h3 class="review-word"></h3>
        <p class="review-meta"></p>
        <p class="review-status-line"><span class="review-status-badge status-badge"></span></p>
        <p class="review-meaning"></p>
        <p class="review-context"></p>
      </div>
      <div class="review-actions">
        <button class="mini-button" data-action="known" type="button">Known</button>
      </div>
    </article>
  </template>
`;

const APP_CSS = `
  :host {
    --bg: #f7f1e8;
    --bg-accent: #efe2cd;
    --panel: rgba(255, 250, 242, 0.84);
    --panel-border: rgba(86, 52, 31, 0.15);
    --text: #2e2218;
    --muted: #6e5a49;
    --primary: #b74d2c;
    --primary-strong: #8f381e;
    --learning: #cc8b1f;
    --known: #2e7d5a;
    --new: #7a5cdb;
    --shadow: 0 20px 45px rgba(80, 47, 29, 0.12);
    --radius: 24px;
    display: block;
    min-height: 100%;
    color: var(--text);
    font-family: "Trebuchet MS", "Segoe UI", sans-serif;
    background:
      radial-gradient(circle at top left, rgba(183, 77, 44, 0.12), transparent 26%),
      radial-gradient(circle at bottom right, rgba(122, 92, 219, 0.12), transparent 22%),
      linear-gradient(135deg, #f9f4ec 0%, #efe2cd 48%, #f7f1e8 100%);
  }

  * {
    box-sizing: border-box;
  }

  .page-shell {
    width: min(1320px, calc(100% - 24px));
    margin: 18px auto 28px;
    padding-bottom: 18px;
  }

  .hero {
    display: grid;
    grid-template-columns: 1.6fr 1fr;
    gap: 20px;
    padding: 28px;
    border: 1px solid var(--panel-border);
    border-radius: 32px;
    background: linear-gradient(145deg, rgba(255, 248, 239, 0.94), rgba(247, 235, 219, 0.82));
    box-shadow: var(--shadow);
  }

  .compact-hero {
    grid-template-columns: 1fr auto;
    align-items: end;
    padding: 18px 20px;
    margin-bottom: 14px;
  }

  .hero-title-group {
    min-width: 0;
  }

  .eyebrow,
  .field-label,
  .status-badge,
  .stat-card label {
    letter-spacing: 0.08em;
    text-transform: uppercase;
    font-size: 0.74rem;
  }

  .eyebrow {
    margin: 0 0 10px;
    color: var(--primary);
    font-weight: 700;
  }

  h1,
  h2,
  h3 {
    font-family: Georgia, "Times New Roman", serif;
    margin: 0;
  }

  h1 {
    font-size: clamp(2rem, 3vw, 3rem);
    line-height: 0.95;
    margin-bottom: 8px;
  }

  .hero-copy {
    max-width: 760px;
    margin: 0;
    color: var(--muted);
    font-size: 0.94rem;
    line-height: 1.5;
  }

  .hero-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    align-self: end;
  }

  .stat-card,
  .panel {
    border: 1px solid var(--panel-border);
    background: var(--panel);
    backdrop-filter: blur(14px);
    box-shadow: var(--shadow);
  }

  .stat-card {
    min-width: 96px;
    padding: 12px 14px;
    border-radius: 18px;
    text-align: center;
  }

  .stat-card span {
    display: block;
    font-family: Georgia, "Times New Roman", serif;
    font-size: 1.5rem;
    margin-bottom: 4px;
  }

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(320px, 0.9fr);
    gap: 16px;
    align-items: start;
    margin-top: 14px;
  }

  .app-view {
    display: block;
  }

  .panel-library {
    display: grid;
    gap: 18px;
  }

  .library-import,
  .library-shelf {
    padding: 16px;
    border-radius: 20px;
    background: rgba(255, 250, 242, 0.52);
    border: 1px solid rgba(86, 52, 31, 0.08);
  }

  .panel {
    padding: 18px;
    border-radius: var(--radius);
  }

  .utility-panel {
    margin-bottom: 14px;
    padding: 0;
    overflow: hidden;
  }

  .review-panel {
    padding: 0;
    overflow: hidden;
  }

  .utility-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    list-style: none;
    padding: 16px 18px;
    cursor: pointer;
  }

  .utility-summary::-webkit-details-marker {
    display: none;
  }

  .utility-summary strong {
    display: block;
    font-size: 0.98rem;
  }

  .review-summary-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }

  .summary-pill {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
    padding: 6px 10px;
    border-radius: 999px;
    background: rgba(87, 56, 36, 0.08);
  }

  .summary-pill strong {
    font-size: 1rem;
  }

  .summary-pill label {
    color: var(--muted);
  }

  .utility-copy {
    margin: 6px 0 0;
    color: var(--muted);
    font-size: 0.9rem;
  }

  .utility-toggle {
    color: var(--primary-strong);
    font-size: 0.84rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .utility-panel[open] .utility-toggle::after {
    content: "收起";
  }

  .utility-panel:not([open]) .utility-toggle::after {
    content: "展开";
  }

  .review-panel[open] .utility-toggle::after {
    content: "收起";
  }

  .review-panel:not([open]) .utility-toggle::after {
    content: "展开";
  }

  .utility-body {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    padding: 0 18px 18px;
    border-top: 1px solid rgba(87, 56, 36, 0.08);
  }

  .review-body {
    display: block;
    padding: 0 18px 18px;
    border-top: 1px solid rgba(87, 56, 36, 0.08);
  }

  .review-tools {
    margin-bottom: 12px;
  }

  .compact-input {
    min-height: 120px;
  }

  .course-table-wrap {
    margin-top: 14px;
  }

  .course-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
  }

  .course-table th,
  .course-table td {
    padding: 10px 8px;
    border-bottom: 1px solid rgba(87, 56, 36, 0.08);
    text-align: left;
    vertical-align: top;
  }

  .course-table th {
    color: var(--muted);
    font-weight: 700;
  }

  .course-row-active td:first-child {
    color: var(--primary-strong);
    font-weight: 700;
  }

  .course-meta-cell {
    color: var(--muted);
    font-size: 0.85rem;
  }

  .course-open-button {
    white-space: nowrap;
  }

  .utility-section {
    min-width: 0;
  }

  .sidebar-stack {
    display: grid;
    gap: 16px;
    align-self: start;
    position: sticky;
    top: 12px;
  }

  .section-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }

  .section-heading.compact {
    margin-top: 8px;
    margin-bottom: 6px;
  }

  .field-label {
    display: block;
    color: var(--muted);
    margin: 10px 0 5px;
    font-weight: 700;
  }

  .field-label.no-margin {
    margin: 0;
  }

  .hint-text {
    color: var(--muted);
    font-size: 0.92rem;
  }

  .text-input,
  .text-area,
  .note-area,
  .file-input {
    width: 100%;
    border: 1px solid rgba(87, 56, 36, 0.16);
    border-radius: 18px;
    background: rgba(255, 253, 249, 0.88);
    color: var(--text);
    font: inherit;
    padding: 10px 13px;
  }

  .text-input:focus,
  .text-area:focus,
  .note-area:focus {
    outline: 2px solid rgba(183, 77, 44, 0.22);
    border-color: rgba(183, 77, 44, 0.45);
  }

  .text-area {
    min-height: 180px;
    resize: vertical;
  }

  .note-area {
    min-height: 72px;
    resize: vertical;
  }

  .analysis-area {
    min-height: 92px;
  }

  .log-box {
    margin: 0;
    padding: 16px;
    min-height: 120px;
    max-height: 220px;
    overflow: auto;
    border-radius: 18px;
    border: 1px solid rgba(87, 56, 36, 0.16);
    background: #241b15;
    color: #f3e7d7;
    font: 0.9rem/1.5 Consolas, "Courier New", monospace;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .file-input {
    padding: 12px 14px;
  }

  .editor-actions,
  .status-actions,
  .review-actions,
  .top-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  button {
    border: 0;
    cursor: pointer;
    transition: transform 160ms ease, opacity 160ms ease, background 160ms ease;
  }

  button:hover {
    transform: translateY(-1px);
  }

  .primary-button,
  .ghost-button,
  .status-button,
  .mini-button {
    border-radius: 999px;
    padding: 9px 13px;
    font: inherit;
  }

  .primary-button {
    background: linear-gradient(135deg, var(--primary), var(--primary-strong));
    color: #fff8f2;
  }

  .ghost-button {
    background: rgba(183, 77, 44, 0.08);
    color: var(--primary-strong);
  }

  .ghost-button.danger {
    background: rgba(169, 44, 44, 0.1);
    color: #932121;
  }

  .empty-state {
    padding: 18px;
    border-radius: 20px;
    background: rgba(110, 90, 73, 0.08);
    color: var(--muted);
    line-height: 1.6;
  }

  .ai-help {
    margin-bottom: 6px;
  }

  .sentence-controls,
  .sentence-meta,
  .word-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .sentence-controls {
    margin-bottom: 18px;
  }

  .reader-content {
    min-height: 58vh;
    max-height: 58vh;
    overflow: hidden;
    padding: 8px 6px 4px;
  }

  .reader-paragraph {
    margin: 0 0 18px;
    font-size: 1.03rem;
    line-height: 1.9;
    color: rgba(46, 34, 24, 0.95);
  }

  .inline-word {
    display: inline;
    padding: 0 4px;
    margin: 0 -1px;
    border-radius: 10px;
    cursor: pointer;
    user-select: text;
    -webkit-user-select: text;
    transition: background 120ms ease, color 120ms ease, transform 120ms ease;
  }

  .inline-word:hover {
    transform: translateY(-1px);
    background: rgba(183, 77, 44, 0.12);
  }

  .phrase-selection-mode .inline-word {
    cursor: text;
  }

  .inline-word.status-new {
    background: rgba(122, 92, 219, 0.14);
    color: #513a9a;
  }

  .inline-word.status-learning {
    background: rgba(204, 139, 31, 0.16);
    color: #8a5c0e;
  }

  .inline-word.status-known {
    background: transparent;
    color: inherit;
  }

  .inline-word.is-selected {
    outline: 2px solid rgba(46, 34, 24, 0.45);
    outline-offset: 1px;
  }

  .status-badge {
    padding: 7px 10px;
    border-radius: 999px;
    background: rgba(110, 90, 73, 0.12);
    color: var(--muted);
  }

  .status-badge.status-new,
  .status-button.status-new {
    background: rgba(122, 92, 219, 0.14);
    color: #513a9a;
  }

  .status-badge.status-learning,
  .status-button.status-learning {
    background: rgba(204, 139, 31, 0.16);
    color: #8a5c0e;
  }

  .status-badge.status-known,
  .status-button.status-known {
    background: rgba(46, 125, 90, 0.14);
    color: #1f684a;
  }

  .word-card {
    display: grid;
    gap: 8px;
  }

  .context-card {
    margin: 0;
    padding: 10px 12px;
    border-radius: 16px;
    background: rgba(255, 253, 249, 0.72);
    border: 1px solid rgba(87, 56, 36, 0.1);
    line-height: 1.5;
  }

  .review-list {
    display: grid;
    gap: 12px;
    max-height: 52vh;
    overflow: auto;
    padding-right: 4px;
  }

  .review-item {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 18px;
    border-radius: 20px;
    border: 1px solid rgba(87, 56, 36, 0.12);
    background: rgba(255, 251, 245, 0.88);
  }

  .review-word {
    margin-bottom: 6px;
  }

  .review-meaning,
  .review-meta,
  .review-context {
    margin: 0;
    color: var(--muted);
    line-height: 1.6;
  }

  .review-meta {
    margin: 6px 0 0;
    font-size: 0.86rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .review-context {
    margin-top: 8px;
    font-size: 0.94rem;
  }

  .mini-button {
    background: rgba(46, 34, 24, 0.08);
    color: var(--text);
  }

  .hidden {
    display: none !important;
  }

  code {
    font-size: 0.92em;
    padding: 0.15em 0.4em;
    border-radius: 6px;
    background: rgba(46, 34, 24, 0.08);
  }

  @media (max-width: 1100px) {
    .layout {
      grid-template-columns: 1fr;
    }

    .utility-body {
      grid-template-columns: 1fr;
    }

    .sidebar-stack {
      position: static;
    }
  }

  @media (max-width: 720px) {
    .page-shell {
      width: min(100%, calc(100% - 18px));
      margin: 12px auto 24px;
    }

    .panel {
      padding: 16px;
      border-radius: 20px;
    }

    .section-heading,
    .sentence-controls,
    .word-header,
    .review-item {
      flex-direction: column;
      align-items: stretch;
    }

    .utility-summary {
      flex-direction: column;
      align-items: stretch;
    }
  }
`;

const SAMPLE_LESSON = {
  title: "The Slow Strength of Daily Reading",
  text: `Learning a language rarely feels dramatic. Most days it looks like ten quiet minutes with a paragraph, a few words that do not stick, and one sentence that suddenly makes sense.

That small moment matters. When reading becomes regular, the language stops feeling like a puzzle made for someone else. It starts becoming familiar, flexible, and usable.

Some progress is invisible while it is happening. You only notice it later, when a line that looked dense last week feels ordinary today.`,
};

function tokenize(text) {
  return text.match(/[\p{L}\p{N}'-]+|[^\s]/gu) || [];
}

function isWordToken(token) {
  return /[\p{L}\p{N}]/u.test(token);
}

function normalizeWord(word) {
  return String(word || "").toLowerCase();
}

function countWords(text) {
  return tokenize(text).filter(isWordToken).length;
}

function splitIntoParagraphs(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function splitIntoSentences(text) {
  return String(text || "")
    .replace(/\r/g, " ")
    .split(/(?<=[.!?])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function getSentenceContextFromTokenIndex(text, tokenIndex) {
  const tokens = tokenize(text);
  if (!tokens.length) {
    return String(text || "").trim();
  }
  const safeIndex = Math.max(0, Math.min(Number(tokenIndex) || 0, tokens.length - 1));
  let start = safeIndex;
  while (start > 0) {
    if (/[.!?。！？]/.test(tokens[start - 1])) {
      break;
    }
    start -= 1;
  }
  let end = safeIndex + 1;
  while (end < tokens.length) {
    if (/[.!?。！？]/.test(tokens[end - 1])) {
      break;
    }
    end += 1;
  }
  return reconstructTextFromTokens(tokens.slice(start, end)).trim() || String(text || "").trim();
}

function parseSrt(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => block.split("\n").slice(2).join(" ").trim())
    .filter(Boolean)
    .join("\n\n");
}

function dirname(path) {
  const normalized = String(path || "").replace(/\\/g, "/");
  const lastSlash = normalized.lastIndexOf("/");
  return lastSlash === -1 ? "" : normalized.slice(0, lastSlash);
}

function resolvePath(base, target) {
  if (!target) {
    return base || "";
  }

  const cleanedTarget = String(target).replace(/\\/g, "/");
  if (/^[a-z]+:/i.test(cleanedTarget)) {
    return cleanedTarget;
  }

  const stack = [];
  const baseParts = String(base || "").split("/").filter(Boolean);
  const targetParts = cleanedTarget.split("/").filter(Boolean);
  if (!cleanedTarget.startsWith("/")) {
    stack.push(...baseParts);
  }

  targetParts.forEach((part) => {
    if (part === ".") {
      return;
    }
    if (part === "..") {
      stack.pop();
      return;
    }
    stack.push(part);
  });

  return stack.join("/");
}

function splitParagraphIntoChunks(paragraph) {
  const TARGET_CHUNK_WORDS = 70;
  const MAX_CHUNK_WORDS = 100;
  const tokens = tokenize(paragraph);
  if (!tokens.length) {
    return [];
  }
  const chunks = [];
  let currentTokens = [];
  let currentWordCount = 0;

  tokens.forEach((token, index) => {
    currentTokens.push(token);
    if (isWordToken(token)) {
      currentWordCount += 1;
    }
    const nextToken = tokens[index + 1] || "";
    const isSentenceBoundary = /[.!?。！？]/.test(token) || !nextToken;
    if ((currentWordCount >= TARGET_CHUNK_WORDS && isSentenceBoundary) || currentWordCount >= MAX_CHUNK_WORDS) {
      chunks.push({
        text: reconstructTextFromTokens(currentTokens),
        wordCount: currentWordCount,
      });
      currentTokens = [];
      currentWordCount = 0;
    }
  });

  if (currentTokens.length) {
    chunks.push({
      text: reconstructTextFromTokens(currentTokens),
      wordCount: currentWordCount,
    });
  }

  return chunks;
}

function createPageObjectsFromChunks(chunks) {
  const pages = [];
  let currentParagraphs = [];
  let currentWordCount = 0;

  chunks.forEach((chunk) => {
    currentParagraphs.push(chunk.text);
    currentWordCount += chunk.wordCount;
  });

  if (currentParagraphs.length) {
    pages.push({
      paragraphs: currentParagraphs,
      wordCount: currentWordCount,
    });
  }

  return pages;
}

function buildPagesFromChunks(chunks, measureFn) {
  if (!chunks.length) {
    return [];
  }
  const pages = [];
  let currentParagraphs = [];
  let currentWordCount = 0;

  chunks.forEach((chunk) => {
    const nextParagraphs = [...currentParagraphs, chunk.text];
    const wouldOverflow = currentParagraphs.length > 0 && measureFn(nextParagraphs);
    if (wouldOverflow) {
      pages.push({
        paragraphs: currentParagraphs,
        wordCount: currentWordCount,
      });
      currentParagraphs = [];
      currentWordCount = 0;
    }
    currentParagraphs.push(chunk.text);
    currentWordCount += chunk.wordCount;
  });

  if (currentParagraphs.length) {
    pages.push({
      paragraphs: currentParagraphs,
      wordCount: currentWordCount,
    });
  }

  return pages.length ? pages : createPageObjectsFromChunks(chunks);
}

function buildPages(text) {
  const paragraphs = splitIntoParagraphs(text);
  if (!paragraphs.length) {
    return [];
  }
  const chunks = paragraphs.flatMap((paragraph) => splitParagraphIntoChunks(paragraph));
  return buildPagesFromChunks(chunks, () => false);
}

function buildPageWordKeys(paragraphs) {
  const keys = new Set();
  paragraphs.forEach((paragraph) => {
    tokenize(paragraph).forEach((token) => {
      if (isWordToken(token)) {
        keys.add(normalizeWord(token));
      }
    });
  });
  return [...keys];
}

function needsSpaceBeforeToken(token, previousToken) {
  if (!previousToken) {
    return false;
  }
  if (/^[,.;:!?%)\]"']$/.test(token)) {
    return false;
  }
  if (/^[([{"]$/.test(previousToken)) {
    return false;
  }
  return true;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeMarkdownText(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\*/g, "\\*")
    .replace(/_/g, "\\_")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/`/g, "\\`");
}

function escapeSqlText(value) {
  return String(value || "").replace(/'/g, "''");
}

function normalizeMatchToken(token) {
  return isWordToken(token) ? normalizeWord(token) : String(token || "");
}

function buildTokenSequenceKey(tokens) {
  return (tokens || []).map((token) => normalizeMatchToken(token)).join("\u241F");
}

function reconstructTextFromTokens(tokens) {
  return (tokens || []).reduce((text, token, index) => {
    const previousToken = index > 0 ? tokens[index - 1] : "";
    return `${text}${needsSpaceBeforeToken(token, previousToken) ? " " : ""}${token}`;
  }, "");
}

function compactSelectionText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function singleLineText(value, fallback = "") {
  const text = String(value == null ? fallback : value)
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text || String(fallback || "").trim();
}

function makeCourseId(title, text) {
  const titlePart = singleLineText(title, "course").toLowerCase().slice(0, 80);
  const textPart = String(text || "").replace(/\s+/g, " ").trim().slice(0, 200).toLowerCase();
  const raw = `${titlePart}::${textPart}`;
  let hash = 0;
  for (let index = 0; index < raw.length; index += 1) {
    hash = ((hash << 5) - hash + raw.charCodeAt(index)) | 0;
  }
  return `course-${Math.abs(hash)}`;
}

function formatCourseTimestamp(value) {
  if (!value) {
    return "-";
  }
  try {
    return new Date(value).toLocaleString();
  } catch (error) {
    return String(value);
  }
}

function formatDisplayLogPath(fullPath) {
  const normalized = String(fullPath || "").replace(/\\/g, "/");
  const pluginMarker = "/plugins/";
  const pluginMarkerIndex = normalized.indexOf(pluginMarker);
  if (pluginMarkerIndex >= 0) {
    return normalized.slice(pluginMarkerIndex + 1);
  }
  const marker = "/data/plugins/";
  const markerIndex = normalized.indexOf(marker);
  if (markerIndex >= 0) {
    return normalized.slice(markerIndex + 1);
  }
  return normalized;
}

function stripLeadingFrontMatter(value) {
  const text = String(value || "").replace(/^\uFEFF/, "");
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) {
    return text;
  }
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trimStart();
}

async function ensureJsZip() {
  if (window.JSZip) {
    return window.JSZip;
  }

  await new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-lin-k-jszip="true"]');
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", () => reject(new Error("JSZip failed to load.")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
    script.async = true;
    script.setAttribute("data-lin-k-jszip", "true");
    script.onload = resolve;
    script.onerror = () => reject(new Error("JSZip failed to load."));
    document.head.appendChild(script);
  });

  if (!window.JSZip) {
    throw new Error("JSZip failed to load.");
  }
  return window.JSZip;
}

async function parseEpub(file) {
  const JSZip = await ensureJsZip();
  const zip = await JSZip.loadAsync(file);
  const containerFile = zip.file("META-INF/container.xml");
  if (!containerFile) {
    throw new Error("Invalid EPUB: missing container.xml");
  }

  const parser = new DOMParser();
  const containerXml = await containerFile.async("string");
  const containerDoc = parser.parseFromString(containerXml, "application/xml");
  const opfPath = containerDoc.querySelector("rootfile")?.getAttribute("full-path");
  if (!opfPath) {
    throw new Error("Invalid EPUB: missing OPF package path");
  }

  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error("Invalid EPUB: OPF package not found");
  }

  const opfXml = await opfFile.async("string");
  const opfDoc = parser.parseFromString(opfXml, "application/xml");
  const metadataRoot = opfDoc.querySelector("metadata") || opfDoc;
  const metadataTitle = metadataRoot.getElementsByTagName("title")[0]?.textContent?.trim()
    || metadataRoot.getElementsByTagNameNS("*", "title")[0]?.textContent?.trim()
    || "";
  const metadataAuthor = metadataRoot.getElementsByTagName("creator")[0]?.textContent?.trim()
    || metadataRoot.getElementsByTagNameNS("*", "creator")[0]?.textContent?.trim()
    || "";
  const opfDir = dirname(opfPath);

  const manifestMap = new Map(
    [...opfDoc.querySelectorAll("manifest > item")].map((item) => [
      item.getAttribute("id"),
      {
        href: item.getAttribute("href") || "",
        mediaType: item.getAttribute("media-type") || "",
      },
    ]),
  );

  const spineItems = [...opfDoc.querySelectorAll("spine > itemref")]
    .map((itemRef) => manifestMap.get(itemRef.getAttribute("idref")))
    .filter((item) => item && /html|xhtml/i.test(item.mediaType));

  const sections = [];
  for (const item of spineItems) {
    const sectionPath = resolvePath(opfDir, item.href);
    const sectionFile = zip.file(sectionPath);
    if (!sectionFile) {
      continue;
    }
    const sectionHtml = await sectionFile.async("string");
    const doc = parser.parseFromString(sectionHtml, "text/html");
    const blocks = [...doc.body.querySelectorAll("p, div, li, h1, h2, h3, h4, h5, h6, blockquote")]
      .map((node) => node.textContent.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const text = blocks.length
      ? blocks.join("\n\n")
      : doc.body.textContent.replace(/\s+/g, " ").trim();
    if (text) {
      sections.push(text);
    }
  }

  if (!sections.length) {
    throw new Error("EPUB contains no readable text sections");
  }

  return {
    title: metadataTitle || file.name.replace(/\.[^.]+$/, ""),
    text: sections.join("\n\n"),
    sourceTitle: metadataTitle || file.name.replace(/\.[^.]+$/, ""),
    sourceAuthor: metadataAuthor || "",
  };
}

function extractOutputText(payload) {
  if (typeof payload?.output_text === "string" && payload.output_text) {
    return payload.output_text;
  }

  const outputs = Array.isArray(payload?.output) ? payload.output : [];
  for (const item of outputs) {
    const contentItems = Array.isArray(item?.content) ? item.content : [];
    for (const content of contentItems) {
      if (typeof content?.text === "string" && content.text) {
        return content.text;
      }
    }
  }
  return "";
}

function extractChatCompletionText(payload) {
  const choice = Array.isArray(payload?.choices) ? payload.choices[0] : null;
  return choice?.message?.content || "";
}

function extractPlainText(value) {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    return String(value);
  }
  if (!value || typeof value !== "object") {
    return "";
  }

  const preferredKeys = [
    "content",
    "markdown",
    "md",
    "text",
    "kramdown",
    "rootTitle",
    "title",
    "name",
    "value",
  ];

  for (const key of preferredKeys) {
    const nextValue = extractPlainText(value[key]);
    if (nextValue) {
      return nextValue;
    }
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const nextValue = extractPlainText(item);
      if (nextValue) {
        return nextValue;
      }
    }
  }

  return "";
}

class LinKPlugin extends Plugin {
  constructor(...args) {
    super(...args);
    this.topBarButton = null;
    this.activeApp = null;
    this.activeTabModel = null;
    this.activeTabElement = null;
    this.pendingLesson = null;
    this.pendingLearningDockFocus = null;
    this.learningDockPanel = null;
    this.learningDockRefreshTimer = null;
    this.titleIconEventBindThis = this.handleEditorTitleIcon.bind(this);
    this.contentMenuEventBindThis = this.handleContentMenu.bind(this);
    this.settingsDialog = null;
  }

  async onload() {
    try {
      const plugin = this;
      const frontEnd = getFrontend();
      this.isMobile = frontEnd === "mobile" || frontEnd === "browser-mobile";
      this.addIcons(TOPBAR_ICON_SYMBOL);
      console.info(`[${BRAND_NAME}] onload start`);
      showMessage(this.i18n.pluginLoadedMessage || `${BRAND_NAME} loaded`);

      this.addCommand({
        langKey: "openLinK",
        hotkey: "⇧⌘L",
        callback: () => {
          this.openLinKTab();
        },
      });

      this.addCommand({
        langKey: "openLinKSettings",
        hotkey: "⇧⌘;",
        callback: () => {
          this.openSettingsDialog();
        },
      });

      this.topBarButton = this.addTopBar({
        icon: TOPBAR_ICON_ID,
        title: this.i18n.openLinK,
        position: "right",
        callback: () => {
          this.toggleLinKTab();
        },
      });
      this.topBarButton?.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        let rect = this.topBarButton?.getBoundingClientRect?.();
        if (!this.isMobile && rect?.width === 0) {
          rect = document.querySelector("#barMore")?.getBoundingClientRect?.() || rect;
        }
        if (!this.isMobile && rect?.width === 0) {
          rect = document.querySelector("#barPlugins")?.getBoundingClientRect?.() || rect;
        }
        this.openTopBarMenu(rect);
      });
      console.info(`[${BRAND_NAME}] top bar registered`, Boolean(this.topBarButton));

      this.eventBus.on("click-editortitleicon", this.titleIconEventBindThis);
      this.eventBus.on("open-menu-content", this.contentMenuEventBindThis);

      this.addTab({
        type: TAB_TYPE,
        init() {
          plugin.activeTabModel = this;
          plugin.activeTabElement = this.element;
          const host = document.createElement("div");
          host.className = "lin-k-host";
          host.dataset.linKTabId = plugin.getLinKTabId();
          this.element.appendChild(host);
          const shadow = host.attachShadow({ mode: "open" });
          shadow.innerHTML = `<style>${APP_CSS}</style>${APP_HTML}`;
          const cleanup = createLinKApp({
            plugin,
            root: shadow,
          });
          host.__linKCleanup = cleanup;
        },
        destroy() {
          const host = this.element.querySelector(".lin-k-host");
          host?.__linKCleanup?.();
          if (plugin.activeTabModel === this) {
            plugin.activeTabModel = null;
          }
          if (plugin.activeTabElement === this.element) {
            plugin.activeTabElement = null;
          }
        },
      });
    } catch (error) {
      console.error(`[${BRAND_NAME}] onload failed`, error);
      showMessage(`${this.i18n.pluginLoadFailedMessage || `${BRAND_NAME} load failed`}: ${error.message || "unknown error"}`);
      throw error;
    }
  }

  onunload() {
    this.eventBus.off("click-editortitleicon", this.titleIconEventBindThis);
    this.eventBus.off("open-menu-content", this.contentMenuEventBindThis);
    if (this.learningDockRefreshTimer) {
      clearTimeout(this.learningDockRefreshTimer);
      this.learningDockRefreshTimer = null;
    }
    this.learningDockPanel?.destroy?.();
    this.learningDockPanel = null;
    this.settingsDialog?.destroy?.();
  }

  async loadJson(key, fallback) {
    try {
      const value = await this.loadData(key);
      return value == null ? fallback : value;
    } catch (error) {
      console.error(`[${BRAND_NAME}] Failed to load ${key}`, error);
      return fallback;
    }
  }

  async saveJson(key, value) {
    await this.saveData(key, value);
  }

  getPluginDir() {
    const workspaceDir = globalThis?.siyuan?.config?.system?.workspaceDir;
    if (workspaceDir) {
      return path.join(workspaceDir, "data", "plugins", this.name);
    }
    return __dirname;
  }

  getAiLogFilePath() {
    return path.join(this.getPluginDir(), AI_LOG_FILE_NAME);
  }

  async appendAiLog(message, extra = null) {
    const line = [
      `[${new Date().toISOString()}]`,
      message,
      extra ? JSON.stringify(extra) : "",
    ].filter(Boolean).join(" ") + "\n";
    const logPath = this.getAiLogFilePath();
    fs.appendFileSync(logPath, line, "utf8");
    return this.getAiLogs();
  }

  async getAiLogs() {
    const logPath = this.getAiLogFilePath();
    if (!fs.existsSync(logPath)) {
      return [];
    }
    return fs.readFileSync(logPath, "utf8").split(/\r?\n/).filter(Boolean).slice(-120);
  }

  async getAiConfig() {
    return this.getSettings();
  }

  async getSettings() {
    let legacyAiConfig = await this.loadJson(DATA_KEYS.aiConfig, null);
    let settings = await this.loadJson(DATA_KEYS.settings, null);
    if (!legacyAiConfig) {
      try {
        legacyAiConfig = await this.loadData(LEGACY_SETTINGS_KEYS.aiConfig);
      } catch (error) {}
    }
    if (!settings) {
      try {
        settings = await this.loadData(LEGACY_SETTINGS_KEYS.settings);
      } catch (error) {}
    }
    return {
      ...DEFAULT_SETTINGS,
      ...(legacyAiConfig || {}),
      ...(settings || {}),
    };
  }

  async saveAiConfig(config) {
    return this.saveSettings(config);
  }

  async saveSettings(config) {
    const nextConfig = {
      baseUrl: String(config?.baseUrl || "").trim() || DEFAULT_SETTINGS.baseUrl,
      apiKey: String(config?.apiKey || "").trim(),
      model: String(config?.model || "").trim() || DEFAULT_SETTINGS.model,
      aiTimeoutMs: Math.max(5000, Number(config?.aiTimeoutMs) || DEFAULT_SETTINGS.aiTimeoutMs),
      flashcardDocPath: String(config?.flashcardDocPath || "").trim() || DEFAULT_SETTINGS.flashcardDocPath,
      flashcardNotebookId: String(config?.flashcardNotebookId || "").trim(),
    };
    await this.saveJson(DATA_KEYS.settings, nextConfig);
    await this.saveJson(DATA_KEYS.aiConfig, {
      baseUrl: nextConfig.baseUrl,
      apiKey: nextConfig.apiKey,
      model: nextConfig.model,
    });
    await this.appendAiLog("Settings saved", {
      baseUrl: nextConfig.baseUrl,
      model: nextConfig.model,
      hasApiKey: Boolean(nextConfig.apiKey),
      aiTimeoutMs: nextConfig.aiTimeoutMs,
      flashcardDocPath: nextConfig.flashcardDocPath,
      flashcardNotebookId: nextConfig.flashcardNotebookId,
    });
    return nextConfig;
  }

  async getKnownWords() {
    const payload = await this.loadJson(DATA_KEYS.words, { words: {} });
    return payload?.words && typeof payload.words === "object" ? payload : { words: {} };
  }

  async saveKnownWords(words) {
    const payload = { words: words && typeof words === "object" ? words : {} };
    await this.saveJson(DATA_KEYS.words, payload);
    return payload;
  }

  async getKnownPhrases() {
    const payload = await this.loadJson(DATA_KEYS.phrases, { phrases: {} });
    return payload?.phrases && typeof payload.phrases === "object" ? payload : { phrases: {} };
  }

  async saveKnownPhrases(phrases) {
    const payload = { phrases: phrases && typeof phrases === "object" ? phrases : {} };
    await this.saveJson(DATA_KEYS.phrases, payload);
    return payload;
  }

  async getLessonState() {
    return this.loadJson(DATA_KEYS.state, {
      lessonTitle: "",
      lessonText: "",
      words: {},
      phrases: {},
      currentPageIndex: 0,
      reviewShuffleSeed: 0,
      currentView: "library",
      activeCourseId: "",
    });
  }

  async saveLessonState(state) {
    await this.saveJson(DATA_KEYS.state, state);
  }

  async getCourseLibrary() {
    const payload = await this.loadJson(DATA_KEYS.courses, { courses: [] });
    return {
      courses: Array.isArray(payload?.courses) ? payload.courses : [],
    };
  }

  async saveCourseLibrary(courses) {
    const payload = {
      courses: Array.isArray(courses) ? courses : [],
    };
    await this.saveJson(DATA_KEYS.courses, payload);
    return payload;
  }

  async upsertCourseSnapshot(snapshot) {
    if (!snapshot?.id) {
      return this.getCourseLibrary();
    }
    const payload = await this.getCourseLibrary();
    const existing = (payload.courses || []).find((item) => item?.id === snapshot.id) || {};
    const nextSnapshot = {
      ...existing,
      ...snapshot,
      category: snapshot.category ?? existing.category ?? "",
      studyStatus: snapshot.studyStatus ?? existing.studyStatus ?? "to-study",
    };
    const nextCourses = (payload.courses || []).filter((item) => item?.id !== snapshot.id);
    nextCourses.unshift(nextSnapshot);
    return this.saveCourseLibrary(nextCourses.slice(0, 100));
  }

  async getFlashcardStore() {
    const store = await this.loadJson(DATA_KEYS.flashcards, {
      notebookId: "",
      docId: "",
      docPath: "",
      records: {},
    });
    return {
      notebookId: String(store?.notebookId || ""),
      docId: String(store?.docId || ""),
      docPath: String(store?.docPath || ""),
      records: store?.records && typeof store.records === "object" ? store.records : {},
    };
  }

  async saveFlashcardStore(store) {
    await this.saveJson(DATA_KEYS.flashcards, {
      notebookId: store?.notebookId || "",
      docId: store?.docId || "",
      docPath: store?.docPath || "",
      records: store?.records && typeof store.records === "object" ? store.records : {},
    });
  }

  onLayoutReady() {
    this.addDock({
      config: {
        position: "RightBottom",
        size: {
          width: 320,
          height: 0,
        },
        icon: LEARNING_DOCK_ICON_ID,
        title: this.i18n.learningDockTitle || "Learning Words",
      },
      data: {
        text: "",
      },
      type: `${BRAND_ID}-learning-dock`,
      init: (dock) => {
        const host = document.createElement("div");
        host.style.height = "100%";
        dock.element.appendChild(host);
        this.learningDockPanel = new LinKLearningDock({
          plugin: this,
          host,
        });
      },
      destroy: () => {
        this.learningDockPanel?.destroy?.();
        this.learningDockPanel = null;
      },
    });
  }

  scheduleLearningDockRefresh() {
    if (this.learningDockRefreshTimer) {
      clearTimeout(this.learningDockRefreshTimer);
    }
    this.learningDockRefreshTimer = setTimeout(() => {
      this.learningDockRefreshTimer = null;
      this.learningDockPanel?.refresh?.();
    }, 120);
  }

  async getLearningDockData() {
    if (this.activeApp?.getLearningDockData) {
      return this.activeApp.getLearningDockData();
    }

    const savedState = await this.getLessonState();
    const coursePayload = await this.getCourseLibrary();
    const flashcardStore = await this.getFlashcardStore();
    const activeCourseId = String(savedState.activeCourseId || "").trim();
    const activeCourse = activeCourseId
      ? (coursePayload.courses || []).find((item) => item?.id === activeCourseId)
      : null;
    const lessonSource = activeCourse || (savedState.lessonText ? {
      id: activeCourseId || makeCourseId(savedState.lessonTitle || "", savedState.lessonText || ""),
      title: savedState.lessonTitle || "",
      words: savedState.words || {},
      content: savedState.lessonText || "",
    } : null);

    const words = lessonSource?.words && typeof lessonSource.words === "object" ? lessonSource.words : {};
    const items = Object.entries(words)
      .filter(([, entry]) => entry?.status === "learning" && entry?.original)
      .map(([key, entry]) => {
        const flashcardKey = this.getFlashcardKey({
          word: entry.original || key,
          context: entry.context || "",
        });
        const flashcardRecord = flashcardStore.records?.[flashcardKey] || null;
        return {
          key,
          original: entry.original || key,
          meaning: entry.meaning || "",
          analysis: entry.analysis || "",
          context: entry.context || "",
          flashcardReady: Boolean(flashcardRecord?.parentBlockId),
          reviewAddedAt: Number(entry.reviewAddedAt || 0),
        };
      })
      .sort((left, right) => {
        const timeDiff = Number(right.reviewAddedAt || 0) - Number(left.reviewAddedAt || 0);
        if (timeDiff !== 0) {
          return timeDiff;
        }
        return String(left.original || "").localeCompare(String(right.original || ""));
      });

    return {
      activeCourseId: lessonSource?.id || "",
      title: lessonSource?.title || this.i18n.learningDockNoCourse || "No active course",
      items,
    };
  }

  async focusLearningDockItem(payload) {
    const nextPayload = payload && typeof payload === "object" ? payload : null;
    if (!nextPayload?.key) {
      return;
    }
    if (this.activeApp?.focusLearningItem) {
      await this.activeApp.focusLearningItem(nextPayload);
      return;
    }
    this.pendingLearningDockFocus = nextPayload;
    this.openLinKTab();
  }

  consumePendingLearningDockFocus() {
    const payload = this.pendingLearningDockFocus;
    this.pendingLearningDockFocus = null;
    return payload;
  }

  async callApi(path, payload) {
    const response = await fetchSyncPost(path, payload);
    if (response?.code !== 0) {
      throw new Error(response?.msg || `Failed request: ${path}`);
    }
    return response.data;
  }

  getCurrentDocId() {
    const editor = getActiveEditor();
    const rootId = editor?.protyle?.block?.rootID || editor?.model?.editor?.protyle?.block?.rootID;
    return rootId || "";
  }

  async getLessonFromDocId(docId) {
    const id = String(docId || "").trim();
    if (!id) {
      throw new Error("No active document");
    }

    const markdownResult = await this.callApi("/api/export/exportMdContent", { id });
    const markdown = stripLeadingFrontMatter(extractPlainText(markdownResult)).trim();
    if (!markdown) {
      throw new Error("Document is empty");
    }

    let title = "";
    try {
      const docInfo = await this.callApi("/api/block/getBlockInfo", { id });
      title = extractPlainText(docInfo).trim();
    } catch (error) {}

    return {
      id,
      title: title || `Doc ${id.slice(0, 8)}`,
      text: markdown,
      sourceTitle: title || `Doc ${id.slice(0, 8)}`,
      sourceAuthor: "",
    };
  }

  async getLessonFromCurrentDoc() {
    return this.getLessonFromDocId(this.getCurrentDocId());
  }

  getSelectedText() {
    const text = globalThis.getSelection?.()?.toString?.() || "";
    return String(text).trim();
  }

  async getLessonFromSelection(docId) {
    const text = this.getSelectedText();
    if (!text) {
      throw new Error("No selected text");
    }

    let title = this.i18n.selectionLessonTitle;
    if (docId) {
      try {
        const docInfo = await this.callApi("/api/block/getBlockInfo", { id: docId });
        const rootTitle = extractPlainText(docInfo).trim();
        if (rootTitle) {
          title = `${rootTitle} - ${this.i18n.selectionLessonTitle}`;
        }
      } catch (error) {}
    }

    return {
      id: docId || this.getCurrentDocId(),
      title,
      text,
      sourceTitle: title,
      sourceAuthor: "",
    };
  }

  getActiveNotebookId() {
    const editor = getActiveEditor();
    return editor?.protyle?.notebookId
      || editor?.model?.notebookId
      || editor?.model?.box
      || editor?.protyle?.options?.notebookId
      || "";
  }

  async resolveFlashcardNotebookId() {
    const settings = await this.getSettings();
    if (settings.flashcardNotebookId) {
      return settings.flashcardNotebookId;
    }

    const activeNotebookId = this.getActiveNotebookId();
    if (activeNotebookId) {
      return activeNotebookId;
    }

    const notebooks = await this.callApi("/api/notebook/lsNotebooks", {});
    const openNotebook = Array.isArray(notebooks) ? notebooks.find((item) => !item.closed) : null;
    if (!openNotebook?.id) {
      throw new Error("No writable notebook available");
    }
    return openNotebook.id;
  }

  getFlashcardKey(entry) {
    return `${normalizeWord(entry.word)}\n${String(entry.context || "").trim()}`;
  }

  async setFlashcardKeyAttr(blockId, key) {
    await this.callApi("/api/attr/setBlockAttrs", {
      id: blockId,
      attrs: {
        "custom-lin-k-key": key,
      },
    });
  }

  async setFlashcardDeckAttr(blockId, deckID) {
    if (!blockId || !deckID) {
      return;
    }
    await this.callApi("/api/attr/setBlockAttrs", {
      id: blockId,
      attrs: {
        "custom-riff-decks": deckID,
      },
    });
  }

  async resolveFlashcardDeckId() {
    const settings = await this.getSettings();
    if (settings.flashcardDeckId) {
      return settings.flashcardDeckId;
    }

    try {
      const rows = await this.callApi("/api/query/sql", {
        stmt: "select value from attributes where name = 'custom-riff-decks' and value != '' limit 1",
      });
      const deckID = Array.isArray(rows) ? String(rows[0]?.value || "").trim() : "";
      if (deckID) {
        return deckID;
      }
    } catch (error) {
      await this.appendAiLog("Flashcard deck detect failed", {
        message: error.message || "unknown error",
      });
    }

    return DEFAULT_RIFF_DECK_ID;
  }

  async findExistingFlashcardBlockByKey(key) {
    const rows = await this.callApi("/api/query/sql", {
      stmt: `select block_id from attributes where name = 'custom-lin-k-key' and value = '${escapeSqlText(key)}' limit 1`,
    });
    return Array.isArray(rows) && rows[0]?.block_id ? rows[0].block_id : "";
  }

  chunkValues(values, size = 100) {
    const list = Array.isArray(values) ? values.filter(Boolean) : [];
    const chunks = [];
    for (let index = 0; index < list.length; index += size) {
      chunks.push(list.slice(index, index + size));
    }
    return chunks;
  }

  async findExistingFlashcardBlocksByKeys(keys) {
    const result = {};
    const chunks = this.chunkValues(keys, 80);
    for (const chunk of chunks) {
      const quoted = chunk.map((key) => `'${escapeSqlText(key)}'`).join(", ");
      const rows = await this.callApi("/api/query/sql", {
        stmt: `select block_id, value from attributes where name = 'custom-lin-k-key' and value in (${quoted})`,
      });
      if (Array.isArray(rows)) {
        rows.forEach((row) => {
          if (row?.value && row?.block_id) {
            result[String(row.value)] = String(row.block_id);
          }
        });
      }
    }
    return result;
  }

  async blockExists(blockId) {
    const id = String(blockId || "").trim();
    if (!id) {
      return false;
    }
    try {
      const rows = await this.callApi("/api/query/sql", {
        stmt: `select id from blocks where id = '${escapeSqlText(id)}' limit 1`,
      });
      return Array.isArray(rows) && !!rows[0]?.id;
    } catch (error) {
      await this.appendAiLog("Flashcard block existence check failed", {
        blockId: id,
        message: error.message || "unknown error",
      });
      return false;
    }
  }

  async getExistingBlockIdSet(blockIds) {
    const result = new Set();
    const chunks = this.chunkValues(blockIds, 120);
    for (const chunk of chunks) {
      const quoted = chunk.map((id) => `'${escapeSqlText(id)}'`).join(", ");
      const rows = await this.callApi("/api/query/sql", {
        stmt: `select id from blocks where id in (${quoted})`,
      });
      if (Array.isArray(rows)) {
        rows.forEach((row) => {
          if (row?.id) {
            result.add(String(row.id));
          }
        });
      }
    }
    return result;
  }

  buildFlashcardMarkdown(entry) {
    const word = escapeMarkdownText(singleLineText(entry.word, "Untitled"));
    const context = escapeMarkdownText(singleLineText(entry.context, "N/A"));
    const meaning = escapeMarkdownText(singleLineText(entry.meaning, "N/A"));
    const analysis = escapeMarkdownText(singleLineText(entry.analysis, "N/A"));
    const sourceTitle = escapeMarkdownText(singleLineText(entry.sourceTitle, ""));
    const sourceAuthor = escapeMarkdownText(singleLineText(entry.sourceAuthor, ""));
    const sourceLine = [sourceTitle, sourceAuthor].filter(Boolean).join(" - ");
    return [
      `* **${word}** ｜ ${context}`,
      `  * Chinese: ${meaning} ｜ Analysis: ${analysis}`,
      ...(sourceLine ? [`  * Source: ${sourceLine}`] : []),
    ].join("\n");
  }

  extractInsertedBlockId(responseData) {
    const operation = Array.isArray(responseData)
      ? responseData[0]?.doOperations?.find((item) => item?.id)
      : null;
    return operation?.id || "";
  }

  async appendMarkdownBlock(parentID, data) {
    const response = await this.callApi("/api/block/appendBlock", {
      parentID,
      dataType: "markdown",
      data,
    });
    const id = this.extractInsertedBlockId(response);
    if (!id) {
      throw new Error("Failed to append block");
    }
    return id;
  }

  async ensureFlashcardDoc(notebookId) {
    const store = await this.getFlashcardStore();
    const settings = await this.getSettings();
    const docPath = settings.flashcardDocPath || DEFAULT_SETTINGS.flashcardDocPath;
    if (store.docId && store.docPath === docPath && (!store.notebookId || store.notebookId === notebookId)) {
      return {
        store,
        docId: store.docId,
        notebookId: store.notebookId || notebookId,
      };
    }

    const docId = await this.callApi("/api/filetree/createDocWithMd", {
      notebook: notebookId,
      path: docPath,
      markdown: `# ${BRAND_NAME} Flashcards`,
    });

    const nextStore = {
      ...store,
      notebookId,
      docId,
      docPath,
    };
    await this.saveFlashcardStore(nextStore);

    return {
      store: nextStore,
      docId,
      notebookId,
    };
  }

  async addBlocksToRiff(blockIds, deckID = "") {
    try {
      const ids = Array.isArray(blockIds) ? blockIds.filter(Boolean) : [];
      if (!ids.length) {
        return false;
      }

      const response = await fetchSyncPost("/api/riff/addRiffCards", {
        deckID,
        blockIDs: ids,
      });

      if (response?.code === 0) {
        await this.appendAiLog("Flashcard riff add succeeded", { ids, deckID });
        return true;
      }
      await this.appendAiLog("Flashcard riff add rejected", {
        ids,
        deckID,
        code: response?.code,
        msg: response?.msg || "",
        data: response?.data || null,
      });
    } catch (error) {
      await this.appendAiLog("Flashcard riff add failed", {
        ids: Array.isArray(blockIds) ? blockIds.filter(Boolean) : [],
        deckID,
        message: error.message || "unknown error",
      });
    }

    return false;
  }

  async addLearningWordsToFlashcards(entries) {
    const learningEntries = Array.isArray(entries)
      ? entries.filter((item) => item?.status === "learning" && item.word && item.context)
      : [];
    if (!learningEntries.length) {
      return {
        created: 0,
        skipped: 0,
        flashcardsAdded: 0,
        docId: "",
      };
    }

    const notebookId = await this.resolveFlashcardNotebookId();
    const deckID = await this.resolveFlashcardDeckId();
    const { store, docId } = await this.ensureFlashcardDoc(notebookId);
    const nextStore = {
      ...store,
      notebookId,
      docId,
      records: {
        ...(store.records || {}),
      },
    };
    const keys = learningEntries.map((entry) => this.getFlashcardKey(entry));
    const existingRecordIds = keys
      .map((key) => nextStore.records[key]?.parentBlockId)
      .filter(Boolean);
    const existingRecordIdSet = await this.getExistingBlockIdSet(existingRecordIds);
    const existingBlockByKey = await this.findExistingFlashcardBlocksByKeys(keys);

    let created = 0;
    let skipped = 0;
    let flashcardsAdded = 0;

    for (const entry of learningEntries) {
      const key = this.getFlashcardKey(entry);
      if (nextStore.records[key]?.parentBlockId) {
        const existingRecord = nextStore.records[key];
        const existingBlockStillPresent = existingRecordIdSet.has(existingRecord.parentBlockId);
        if (!existingBlockStillPresent) {
          delete nextStore.records[key];
        } else {
          if (!existingRecord.flashcardAdded) {
            const reactivated = await this.addBlocksToRiff([existingRecord.parentBlockId], deckID);
            nextStore.records[key] = {
              ...existingRecord,
              flashcardAdded: reactivated || existingRecord.flashcardAdded,
              deckID,
              updatedAt: Date.now(),
            };
            if (reactivated) {
              flashcardsAdded += 1;
            }
          }
          skipped += 1;
          continue;
        }
      }

      const existingBlockId = existingBlockByKey[key] || "";
      if (existingBlockId) {
        const reactivated = await this.addBlocksToRiff([existingBlockId], deckID);
        nextStore.records[key] = {
          word: entry.word,
          context: entry.context,
          parentBlockId: existingBlockId,
          childBlockId: "",
          flashcardAdded: reactivated,
          deckID,
          createdAt: Date.now(),
        };
        if (reactivated) {
          flashcardsAdded += 1;
        }
        skipped += 1;
        continue;
      }

      const parentBlockId = await this.appendMarkdownBlock(docId, this.buildFlashcardMarkdown(entry));
      const childBlockId = "";
      await this.setFlashcardKeyAttr(parentBlockId, key);
      await this.setFlashcardDeckAttr(parentBlockId, deckID);

      const flashcardAdded = await this.addBlocksToRiff([parentBlockId], deckID);
      if (flashcardAdded) {
        flashcardsAdded += 1;
      } else {
        await this.appendAiLog("Flashcard riff activation skipped", {
          parentBlockId,
          deckID,
          word: entry.word,
        });
      }

      nextStore.records[key] = {
        word: entry.word,
        context: entry.context,
        parentBlockId,
        childBlockId,
        flashcardAdded,
        deckID,
        createdAt: Date.now(),
      };
      created += 1;
    }

    await this.saveFlashcardStore(nextStore);
    return {
      created,
      skipped,
      flashcardsAdded,
      flashcardsActivationFailed: Math.max(0, created - flashcardsAdded),
      docId,
      docPath: nextStore.docPath,
      store: nextStore,
    };
  }

  openFlashcardBlock(blockId) {
    const id = String(blockId || "").trim();
    if (!id) {
      return;
    }
    window.location.href = `siyuan://blocks/${id}`;
  }

  async importLessonIntoLinK(lesson) {
    if (!lesson?.text) {
      throw new Error("Document has no readable content");
    }

    this.pendingLesson = {
      title: lesson.title || "Untitled Document",
      text: lesson.text,
      source: "siyuan-doc",
      sourceId: lesson.id || "",
      sourceTitle: lesson.sourceTitle || lesson.title || "Untitled Document",
      sourceAuthor: lesson.sourceAuthor || "",
    };

    this.openLinKTab();
    if (this.activeApp?.applyExternalLesson) {
      await this.activeApp.applyExternalLesson(this.pendingLesson);
      this.pendingLesson = null;
    }
  }

  consumePendingLesson() {
    const lesson = this.pendingLesson;
    this.pendingLesson = null;
    return lesson;
  }

  handleEditorTitleIcon({ detail }) {
    const docId = detail?.data?.id || detail?.protyle?.block?.rootID || "";
    if (!detail?.menu || !docId) {
      return;
    }

    detail.menu.addItem({
      icon: "iconBook",
      label: this.i18n.importCurrentDoc,
      click: async () => {
        try {
          const lesson = await this.getLessonFromDocId(docId);
          await this.importLessonIntoLinK(lesson);
          showMessage(this.i18n.docImported);
        } catch (error) {
          showMessage(error.message || this.i18n.docImportFailed);
        }
      },
    });
  }

  handleContentMenu({ detail }) {
    if (!detail?.menu) {
      return;
    }

    const docId = detail?.protyle?.block?.rootID || this.getCurrentDocId();
    const selectedText = this.getSelectedText();
    if (!selectedText) {
      return;
    }

    detail.menu.addItem({
      icon: "iconQuote",
      label: this.i18n.importSelection,
      click: async () => {
        try {
          const lesson = await this.getLessonFromSelection(docId);
          await this.importLessonIntoLinK(lesson);
          showMessage(this.i18n.selectionImported);
        } catch (error) {
          showMessage(error.message || this.i18n.selectionImportFailed);
        }
      },
    });
  }

  openTopBarMenu(rect) {
    const menu = new Menu("linKTopBar");
    menu.addItem({
      icon: TOPBAR_ICON_ID,
      label: this.findLinKTabHost() ? (this.i18n.closeLinK || `Close ${BRAND_NAME}`) : this.i18n.openLinK,
      click: () => {
        this.toggleLinKTab();
      },
    });
    menu.addItem({
      icon: "iconFile",
      label: this.i18n.importCurrentDoc,
      click: async () => {
        try {
          const lesson = await this.getLessonFromCurrentDoc();
          await this.importLessonIntoLinK(lesson);
          showMessage(this.i18n.docImported);
        } catch (error) {
          showMessage(error.message || this.i18n.docImportFailed);
        }
      },
    });
    menu.addItem({
      icon: "iconQuote",
      label: this.i18n.importSelection,
      click: async () => {
        try {
          const lesson = await this.getLessonFromSelection(this.getCurrentDocId());
          await this.importLessonIntoLinK(lesson);
          showMessage(this.i18n.selectionImported);
        } catch (error) {
          showMessage(error.message || this.i18n.selectionImportFailed);
        }
      },
    });
    menu.addItem({
      icon: "iconRiffCard",
      label: this.i18n.addLearningToFlashcards,
      click: async () => {
        try {
          const result = await this.activeApp?.exportLearningToFlashcards?.();
          if (result) {
            showMessage(`${this.i18n.flashcardCreatedLabel}: ${result.created}, ${this.i18n.flashcardSkippedLabel}: ${result.skipped}`);
          }
        } catch (error) {
          showMessage(error.message || this.i18n.flashcardAddFailed);
        }
      },
    });
    menu.addSeparator();
    menu.addItem({
      icon: "iconSettings",
      label: this.i18n.openLinKSettings,
      click: () => {
        this.openSettingsDialog();
      },
    });

    if (this.isMobile) {
      menu.fullscreen();
      return;
    }

    menu.open({
      x: rect?.right || window.innerWidth / 2,
      y: rect?.bottom || 42,
      isLeft: true,
    });
  }

  async openSettingsDialog() {
    const settings = await this.getSettings();
    this.settingsDialog?.destroy?.();
    this.settingsDialog = new Dialog({
      title: this.i18n.openLinKSettings,
      width: this.isMobile ? "92vw" : "640px",
      height: this.isMobile ? "88vh" : "auto",
      content: `
        <div id="lin-k-settings" class="b3-dialog__content" style="display:flex; flex-direction:column; box-sizing:border-box; max-height:${this.isMobile ? "82vh" : "70vh"}; padding:${this.isMobile ? "16px" : "20px"};">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; padding:0 0 14px 0; border-bottom:1px solid var(--b3-border-color);">
            <div class="b3-label" style="padding:0;">
              <div class="b3-label__text">${escapeHtml(this.i18n.openLinKSettings)}</div>
              <div class="b3-label__text">${escapeHtml(this.i18n.settingsDialogHint || `Adjust AI and flashcard behavior for ${BRAND_NAME}.`)}</div>
            </div>
            <button id="lin-k-settings-close" class="b3-button b3-button--cancel">${escapeHtml(this.i18n.closeLabel || this.i18n.cancelLabel || "Close")}</button>
          </div>

          <div class="fn__flex-column" style="gap:16px; padding:18px 0 14px 0; overflow:auto; min-height:0;">
            <div class="b3-label">
              <div class="b3-label__text">${escapeHtml(this.i18n.aiSettingsSectionTitle || "AI Settings")}</div>
              <div class="b3-label__text">${escapeHtml(this.i18n.aiSettingsSectionHint || "Configure the AI provider used to explain words in context.")}</div>
            </div>
            <label>${this.i18n.settingsSummaryBaseUrlLabel || "Base URL"}</label>
            <input id="lin-k-settings-base-url" class="b3-text-field" placeholder="${escapeHtml(DEFAULT_SETTINGS.baseUrl)}" value="${escapeHtml(settings.baseUrl)}">
            <div class="b3-label__text">${escapeHtml(this.i18n.baseUrlHint || "Use a full Chat Completions or Responses endpoint.")}</div>
            <label>${this.i18n.apiKeyLabel || "API Key"}</label>
            <input id="lin-k-settings-api-key" type="password" class="b3-text-field" value="${escapeHtml(settings.apiKey)}">
            <div class="b3-label__text">${escapeHtml(this.i18n.apiKeyHint || "Stored in plugin data. Leave blank to disable AI explanations.")}</div>
            <label>${this.i18n.settingsSummaryModelLabel || "Model"}</label>
            <input id="lin-k-settings-model" class="b3-text-field" placeholder="${escapeHtml(DEFAULT_SETTINGS.model)}" value="${escapeHtml(settings.model)}">
            <label>${this.i18n.settingsSummaryTimeoutLabel || "AI Timeout"} (ms)</label>
            <input id="lin-k-settings-timeout" type="number" min="5000" step="1000" class="b3-text-field" value="${escapeHtml(settings.aiTimeoutMs)}">

            <div class="b3-label" style="margin-top: 8px;">
              <div class="b3-label__text">${escapeHtml(this.i18n.flashcardSettingsSectionTitle || "Flashcard Output")}</div>
              <div class="b3-label__text">${escapeHtml(this.i18n.flashcardSettingsSectionHint || "Choose where learning words should be written before attempting flashcard activation.")}</div>
            </div>
            <label>${this.i18n.settingsSummaryFlashcardPathLabel || "Flashcard Path"}</label>
            <input id="lin-k-settings-flashcard-doc-path" class="b3-text-field" placeholder="${escapeHtml(DEFAULT_SETTINGS.flashcardDocPath)}" value="${escapeHtml(settings.flashcardDocPath)}">
            <div class="b3-label__text">${escapeHtml(this.i18n.flashcardPathHint || `Use a leading slash path such as /${BRAND_NAME}/Flashcards.`)}</div>
            <label>${this.i18n.flashcardNotebookIdLabel || "Flashcard Notebook ID (optional)"}</label>
            <input id="lin-k-settings-flashcard-notebook-id" class="b3-text-field" value="${escapeHtml(settings.flashcardNotebookId)}">
            <div id="lin-k-settings-error" class="b3-label__text" style="color: var(--b3-theme-error); min-height: 20px;"></div>
          </div>

          <div class="fn__flex" style="justify-content:space-between; gap:8px; padding:14px 0 0 0; border-top:1px solid var(--b3-border-color); margin-top:6px;">
            <button id="lin-k-settings-reset" class="b3-button b3-button--outline">${escapeHtml(this.i18n.resetDefaultsLabel || "Reset Defaults")}</button>
            <div class="fn__flex" style="justify-content: flex-end; gap: 8px;">
              <button id="lin-k-settings-cancel" class="b3-button b3-button--cancel">${this.i18n.cancelLabel}</button>
              <button id="lin-k-settings-save" class="b3-button b3-button--text">${this.i18n.saveSettingsLabel}</button>
            </div>
          </div>
        </div>`,
      destroyCallback: () => {
        this.settingsDialog = null;
      },
    });

    const root = this.settingsDialog.element;
    root.querySelector("#lin-k-settings-close")?.addEventListener("click", () => {
      this.settingsDialog?.destroy();
    });
    const setError = (message = "") => {
      const node = root.querySelector("#lin-k-settings-error");
      if (node) {
        node.textContent = message;
      }
    };
    const applySettingsToForm = (nextSettings) => {
      const baseUrlInput = root.querySelector("#lin-k-settings-base-url");
      const apiKeyInput = root.querySelector("#lin-k-settings-api-key");
      const modelInput = root.querySelector("#lin-k-settings-model");
      const timeoutInput = root.querySelector("#lin-k-settings-timeout");
      const flashcardPathInput = root.querySelector("#lin-k-settings-flashcard-doc-path");
      const flashcardNotebookIdInput = root.querySelector("#lin-k-settings-flashcard-notebook-id");
      if (baseUrlInput) baseUrlInput.value = nextSettings.baseUrl || "";
      if (apiKeyInput) apiKeyInput.value = nextSettings.apiKey || "";
      if (modelInput) modelInput.value = nextSettings.model || "";
      if (timeoutInput) timeoutInput.value = String(nextSettings.aiTimeoutMs || DEFAULT_SETTINGS.aiTimeoutMs);
      if (flashcardPathInput) flashcardPathInput.value = nextSettings.flashcardDocPath || "";
      if (flashcardNotebookIdInput) flashcardNotebookIdInput.value = nextSettings.flashcardNotebookId || "";
      setError("");
    };
    const readFormSettings = () => ({
      baseUrl: root.querySelector("#lin-k-settings-base-url")?.value,
      apiKey: root.querySelector("#lin-k-settings-api-key")?.value,
      model: root.querySelector("#lin-k-settings-model")?.value,
      aiTimeoutMs: root.querySelector("#lin-k-settings-timeout")?.value,
      flashcardDocPath: root.querySelector("#lin-k-settings-flashcard-doc-path")?.value,
      flashcardNotebookId: root.querySelector("#lin-k-settings-flashcard-notebook-id")?.value,
    });
    const validateSettings = (nextSettings) => {
      if (!String(nextSettings.baseUrl || "").trim()) {
        return this.i18n.baseUrlRequired || "Base URL is required";
      }
      const timeout = Number(nextSettings.aiTimeoutMs);
      if (!Number.isFinite(timeout) || timeout < 5000) {
        return this.i18n.timeoutValidationMessage || "AI timeout must be at least 5000 ms";
      }
      const flashcardPath = String(nextSettings.flashcardDocPath || "").trim();
      if (flashcardPath && !flashcardPath.startsWith("/")) {
        return this.i18n.flashcardPathValidationMessage || "Flashcard path must start with /";
      }
      return "";
    };

    root.querySelector("#lin-k-settings-cancel")?.addEventListener("click", () => {
      this.settingsDialog?.destroy();
    });
    root.querySelector("#lin-k-settings-reset")?.addEventListener("click", () => {
      applySettingsToForm(DEFAULT_SETTINGS);
    });
    root.querySelector("#lin-k-settings-save")?.addEventListener("click", async () => {
      try {
        const rawSettings = readFormSettings();
        const validationMessage = validateSettings(rawSettings);
        if (validationMessage) {
          setError(validationMessage);
          return;
        }
        const nextSettings = await this.saveSettings(rawSettings);
        await this.activeApp?.syncSettings?.(nextSettings);
        showMessage(this.i18n.settingsSaved);
        this.settingsDialog?.destroy();
      } catch (error) {
        setError(error.message || this.i18n.settingsSaveFailed);
        showMessage(error.message || this.i18n.settingsSaveFailed);
      }
    });
  }

  async explainWord(payload) {
    const word = String(payload?.word || "").trim();
    const sentence = String(payload?.sentence || "").trim();
    const lessonTitle = String(payload?.lessonTitle || "").trim();
    const aiConfig = await this.getAiConfig();
    const apiKey = aiConfig.apiKey;

    if (!word) {
      await this.appendAiLog("AI explain rejected: missing word");
      throw new Error("Word is required");
    }
    if (!apiKey) {
      await this.appendAiLog("AI explain rejected: missing API key");
      throw new Error("AI API key is not configured");
    }

    const baseUrl = aiConfig.baseUrl || DEFAULT_SETTINGS.baseUrl;
    const usesChatCompletions = /\/chat\/completions\/?$/i.test(baseUrl);
    await this.appendAiLog("AI explain started", {
      word,
        model: aiConfig.model || DEFAULT_SETTINGS.model,
      baseUrl,
      mode: usesChatCompletions ? "chat_completions" : "responses",
    });

    const schema = {
      type: "object",
      additionalProperties: false,
      properties: {
        chinese_meaning: { type: "string" },
        analysis: { type: "string" },
      },
      required: ["chinese_meaning", "analysis"],
    };

    const requestPayload = usesChatCompletions
      ? {
          model: aiConfig.model || DEFAULT_SETTINGS.model,
          messages: [
            {
              role: "system",
              content: "You explain vocabulary for Chinese learners using the provided sentence context. Return only JSON with keys chinese_meaning and analysis. chinese_meaning should be the meaning of the word in this sentence, in concise Chinese. analysis should focus on in-context usage: part of speech and what it means here. If the sentence meaning is close to the word's common/core meaning, just explain it normally and keep analysis minimal. Do not explicitly compare it to the common meaning unless there is a meaningful contextual difference. Only add detailed explanation when the context clearly changes the nuance, tone, or implied meaning. Keep analysis under 120 Chinese characters when possible.",
            },
            {
              role: "user",
              content: `Word: ${word}\nLesson: ${lessonTitle}\nSentence: ${sentence}`,
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "word_explanation",
              strict: true,
              schema,
            },
          },
        }
      : {
          model: aiConfig.model || DEFAULT_SETTINGS.model,
          reasoning: { effort: "low" },
          input: [
            {
              role: "developer",
              content: "You explain vocabulary for Chinese learners using the provided sentence context. Return only JSON with keys chinese_meaning and analysis. chinese_meaning should be the meaning of the word in this sentence, in concise Chinese. analysis should focus on in-context usage: part of speech and what it means here. If the sentence meaning is close to the word's common/core meaning, just explain it normally and keep analysis minimal. Do not explicitly compare it to the common meaning unless there is a meaningful contextual difference. Only add detailed explanation when the context clearly changes the nuance, tone, or implied meaning. Keep analysis under 120 Chinese characters when possible.",
            },
            {
              role: "user",
              content: `Word: ${word}\nLesson: ${lessonTitle}\nSentence: ${sentence}`,
            },
          ],
          text: {
            format: {
              type: "json_schema",
              name: "word_explanation",
              strict: true,
              schema,
            },
          },
        };

    let response;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), aiConfig.aiTimeoutMs || DEFAULT_SETTINGS.aiTimeoutMs);
      try {
        response = await fetch(baseUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(requestPayload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (error) {
      await this.appendAiLog("AI request failed", {
        message: error.message || "Network error",
      });
      throw error;
    }

    const rawText = await response.text();
    if (!response.ok) {
      let detail = rawText || "";
      try {
        const parsedError = JSON.parse(rawText);
        detail = parsedError.error?.message || parsedError.error || rawText;
      } catch (error) {}
      await this.appendAiLog("AI upstream error", {
        statusCode: response.status,
        detail,
      });
      throw new Error(detail || "AI request failed");
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (error) {
      await this.appendAiLog("AI parse failed", {
        outputPreview: rawText.slice(0, 400),
      });
      throw new Error("AI response is not valid JSON");
    }

    const outputText = usesChatCompletions ? extractChatCompletionText(parsed) : extractOutputText(parsed);
    await this.appendAiLog("AI raw response received", {
      outputPreview: String(outputText || "").slice(0, 400),
    });

    let result;
    try {
      result = JSON.parse(outputText);
    } catch (error) {
      throw new Error("AI response JSON schema parse failed");
    }

    await this.appendAiLog("AI explain succeeded", {
      word,
      chinese_meaning: result.chinese_meaning,
      analysis: result.analysis,
    });
    return result;
  }

  openLinKTab() {
    openTab({
      app: this.app,
      custom: {
        icon: "iconBook",
        title: this.i18n.openLinK,
        id: this.getLinKTabId(),
        data: {},
      },
    });
  }

  getLinKTabId() {
    return `${this.name}${TAB_TYPE}`;
  }

  findLinKTabHost() {
    return document.querySelector(`.lin-k-host[data-lin-k-tab-id="${this.getLinKTabId()}"]`)
      || document.querySelector(".lin-k-host");
  }

  findLinKTabHeader() {
    const tabId = this.getLinKTabId();
    const exactHeader = document.querySelector(`[data-id="${tabId}"]`) || document.querySelector(`[data-node-id="${tabId}"]`);
    if (exactHeader) {
      return exactHeader.closest(".item") || exactHeader;
    }
    const title = this.i18n.openLinK || BRAND_NAME;
    const headers = Array.from(document.querySelectorAll(".layout-tab-bar .item, .fn__flex .item, .item"));
    return headers.find((header) => {
      const text = `${header.getAttribute("title") || ""} ${header.textContent || ""}`;
      return text.includes(title) && header.querySelector(".item__close");
    }) || null;
  }

  closeLinKTab() {
    const model = this.activeTabModel;
    const attempts = [
      () => model?.parent?.removeTab?.(model.id),
      () => model?.parent?.removeTab?.(model),
      () => model?.parent?.removeModel?.(model),
      () => model?.parent?.removeModel?.(model.id),
      () => model?.parent?.removeChild?.(model),
    ];
    for (const attempt of attempts) {
      try {
        if (!model) {
          break;
        }
        attempt();
        return true;
      } catch (error) {
        console.debug(`[${BRAND_NAME}] close tab attempt failed`, error);
      }
    }
    const header = this.findLinKTabHeader();
    const closeButton = header?.querySelector(".item__close");
    if (closeButton) {
      closeButton.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      return true;
    }
    return false;
  }

  toggleLinKTab() {
    if (!this.closeLinKTab()) {
      this.openLinKTab();
    }
  }
}

class LinKLearningDock {
  constructor({ plugin, host }) {
    this.plugin = plugin;
    this.host = host;
    this.root = document.createElement("div");
    this.root.className = "lin-k-learning-dock";
    this.root.style.cssText = [
      "height:100%",
      "display:flex",
      "flex-direction:column",
      "box-sizing:border-box",
      "padding:16px",
      "gap:12px",
      "background:var(--b3-theme-background)",
      "color:var(--b3-theme-on-background)",
      "overflow:hidden",
    ].join(";");
    this.host.appendChild(this.root);
    this.refresh();
  }

  destroy() {
    this.root?.remove?.();
  }

  createPill(text, tone = "default") {
    const pill = document.createElement("span");
    const tones = {
      default: "background:var(--b3-theme-surface-lighter);color:var(--b3-theme-on-surface);",
      ready: "background:rgba(34, 197, 94, 0.12);color:#15803d;",
      missing: "background:rgba(180, 83, 9, 0.12);color:#b45309;",
    };
    pill.textContent = text;
    pill.style.cssText = [
      "display:inline-flex",
      "align-items:center",
      "padding:4px 10px",
      "border-radius:999px",
      "font-size:12px",
      "font-weight:600",
      tones[tone] || tones.default,
    ].join(";");
    return pill;
  }

  createCard(item, courseId) {
    const card = document.createElement("button");
    card.type = "button";
    card.style.cssText = [
      "width:100%",
      "text-align:left",
      "border:1px solid var(--b3-border-color)",
      "border-radius:14px",
      "padding:12px",
      "background:var(--b3-theme-surface)",
      "display:flex",
      "flex-direction:column",
      "gap:8px",
      "cursor:pointer",
    ].join(";");

    const topRow = document.createElement("div");
    topRow.style.cssText = "display:flex;align-items:flex-start;justify-content:space-between;gap:8px;";

    const word = document.createElement("strong");
    word.textContent = item.original;
    word.style.cssText = "font-size:16px;line-height:1.3;color:var(--b3-theme-on-surface);";
    topRow.appendChild(word);
    topRow.appendChild(this.createPill(
      item.flashcardReady
        ? (this.plugin.i18n.learningDockFlashcardReady || "Flashcard ready")
        : (this.plugin.i18n.learningDockFlashcardMissing || "Not in flashcards"),
      item.flashcardReady ? "ready" : "missing",
    ));

    card.appendChild(topRow);

    if (item.meaning) {
      const meaning = document.createElement("div");
      meaning.textContent = item.meaning;
      meaning.style.cssText = "font-size:13px;line-height:1.5;color:var(--b3-theme-on-surface-light);";
      card.appendChild(meaning);
    }

    if (item.context) {
      const context = document.createElement("div");
      context.textContent = item.context;
      context.style.cssText = [
        "font-size:12px",
        "line-height:1.5",
        "color:var(--b3-theme-on-surface-light)",
        "padding:8px 10px",
        "border-radius:10px",
        "background:var(--b3-theme-background)",
      ].join(";");
      card.appendChild(context);
    }

    card.addEventListener("click", async () => {
      await this.plugin.focusLearningDockItem({
        courseId,
        key: item.key,
      });
    });

    return card;
  }

  async refresh() {
    const data = await this.plugin.getLearningDockData();
    this.root.innerHTML = "";

    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:flex-start;justify-content:space-between;gap:12px;";

    const titleWrap = document.createElement("div");
    titleWrap.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:0;";

    const title = document.createElement("strong");
    title.textContent = this.plugin.i18n.learningDockTitle || "Learning Words";
    title.style.cssText = "font-size:18px;line-height:1.2;";
    titleWrap.appendChild(title);

    const courseTitle = document.createElement("div");
    courseTitle.textContent = data.title || this.plugin.i18n.learningDockNoCourse || "No active course";
    courseTitle.style.cssText = "font-size:13px;line-height:1.4;color:var(--b3-theme-on-surface-light);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
    titleWrap.appendChild(courseTitle);

    const refreshButton = document.createElement("button");
    refreshButton.type = "button";
    refreshButton.textContent = this.plugin.i18n.refreshLabel || "Refresh";
    refreshButton.style.cssText = [
      "border:none",
      "border-radius:999px",
      "padding:7px 12px",
      "cursor:pointer",
      "background:var(--b3-theme-surface-lighter)",
      "color:var(--b3-theme-on-surface)",
      "font-size:12px",
      "font-weight:600",
    ].join(";");
    refreshButton.addEventListener("click", () => {
      this.refresh();
    });

    header.appendChild(titleWrap);
    header.appendChild(refreshButton);
    this.root.appendChild(header);

    const summary = document.createElement("div");
    summary.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;";
    summary.appendChild(this.createPill(
      `${data.items.length} ${this.plugin.i18n.learningDockItemsLabel || "learning words"}`,
      "default",
    ));
    this.root.appendChild(summary);

    const list = document.createElement("div");
    list.style.cssText = "flex:1;overflow:auto;display:flex;flex-direction:column;gap:10px;padding-right:2px;";
    this.root.appendChild(list);

    if (!data.items.length) {
      const empty = document.createElement("div");
      empty.textContent = this.plugin.i18n.learningDockEmpty || "No learning words in the active course.";
      empty.style.cssText = [
        "padding:16px",
        "border:1px dashed var(--b3-border-color)",
        "border-radius:14px",
        "font-size:13px",
        "line-height:1.6",
        "color:var(--b3-theme-on-surface-light)",
        "background:var(--b3-theme-surface)",
      ].join(";");
      list.appendChild(empty);
      return;
    }

    data.items.forEach((item) => {
      list.appendChild(this.createCard(item, data.activeCourseId));
    });
  }
}

function createLinKApp({ plugin, root }) {
  function t(key, fallback) {
    return plugin.i18n?.[key] || fallback;
  }

  const state = {
    currentView: "library",
    lessonTitle: "",
    lessonText: "",
    sourceTitle: "",
    sourceAuthor: "",
    pages: [],
    currentPageIndex: 0,
    pageLayoutKey: "",
    selectedWord: null,
    selectedPhrase: null,
    phraseDraft: null,
    words: {},
    knownWords: {},
    phrases: {},
    knownPhrases: {},
    flashcardRecords: {},
    clientLogs: [],
    reviewShuffleSeed: 0,
    courseLibrary: [],
    activeCourseId: "",
    phraseSelectionMode: false,
    highlightablePhrasesCache: null,
    pagePrepVersion: 0,
    autoExplainInFlight: {},
  };

  const persistState = {
    timer: null,
    saveLesson: false,
    saveKnown: false,
    saveKnownPhrases: false,
    pendingResolvers: [],
  };

  const courseSyncState = {
    timer: null,
  };

  const elements = {
    libraryView: root.getElementById("libraryView"),
    readerView: root.getElementById("readerView"),
    libraryTitle: root.getElementById("libraryTitle"),
    libraryCopy: root.getElementById("libraryCopy"),
    lessonTitle: root.getElementById("lessonTitle"),
    lessonText: root.getElementById("lessonText"),
    lessonFile: root.getElementById("lessonFile"),
    importStatus: root.getElementById("importStatus"),
    renderLessonBtn: root.getElementById("renderLessonBtn"),
    importCurrentDocBtn: root.getElementById("importCurrentDocBtn"),
    clearLessonBtn: root.getElementById("clearLessonBtn"),
    loadSampleBtn: root.getElementById("loadSampleBtn"),
    openSettingsBtn: root.getElementById("openSettingsBtn"),
    readerOpenSettingsBtn: root.getElementById("readerOpenSettingsBtn"),
    backToLibraryBtn: root.getElementById("backToLibraryBtn"),
    aiConfigTitle: root.getElementById("aiConfigTitle"),
    settingsManageHint: root.getElementById("settingsManageHint"),
    aiLogPathNote: root.getElementById("aiLogPathNote"),
    readerTitle: root.getElementById("readerTitle"),
    readerEmpty: root.getElementById("readerEmpty"),
    sentenceControls: root.getElementById("sentenceControls"),
    prevSentenceBtn: root.getElementById("prevSentenceBtn"),
    nextSentenceBtn: root.getElementById("nextSentenceBtn"),
    sentenceCounter: root.getElementById("sentenceCounter"),
    sentenceModeLabel: root.getElementById("sentenceModeLabel"),
    readerContent: root.getElementById("readerContent"),
    pageShell: root.querySelector(".page-shell"),
    wordEmpty: root.getElementById("wordEmpty"),
    wordCard: root.getElementById("wordCard"),
    selectedWord: root.getElementById("selectedWord"),
    selectedStatusBadge: root.getElementById("selectedStatusBadge"),
    aiExplainBtn: root.getElementById("aiExplainBtn"),
    wordMeaning: root.getElementById("wordMeaning"),
    wordAnalysis: root.getElementById("wordAnalysis"),
    wordContext: root.getElementById("wordContext"),
    addPhraseBtn: root.getElementById("addPhraseBtn"),
    togglePhraseModeBtn: root.getElementById("togglePhraseModeBtn"),
    knownCount: root.getElementById("knownCount"),
    learningCount: root.getElementById("learningCount"),
    newCount: root.getElementById("newCount"),
    reviewEmpty: root.getElementById("reviewEmpty"),
    reviewList: root.getElementById("reviewList"),
    reviewPanel: root.querySelector(".review-panel"),
    addLearningToFlashcardsBtn: root.getElementById("addLearningToFlashcardsBtn"),
    exportCardsBtn: root.getElementById("exportCardsBtn"),
    shuffleReviewBtn: root.getElementById("shuffleReviewBtn"),
    resetProgressBtn: root.getElementById("resetProgressBtn"),
    reviewItemTemplate: root.getElementById("reviewItemTemplate"),
    courseLibraryBody: root.getElementById("courseLibraryBody"),
    courseLibraryEmpty: root.getElementById("courseLibraryEmpty"),
  };

  const cleanupCallbacks = [];
  let resizeRenderTimer = null;

  function on(target, event, handler) {
    target.addEventListener(event, handler);
    cleanupCallbacks.push(() => target.removeEventListener(event, handler));
  }

  function isEditableEventTarget(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [event.target];
    return path.some((node) => {
      if (!node || typeof node !== "object") {
        return false;
      }
      const tagName = node?.tagName?.toLowerCase?.() || "";
      return tagName === "input" || tagName === "textarea" || Boolean(node?.isContentEditable);
    });
  }

  function hasReaderSelection() {
    const selection = root.getSelection?.() || globalThis.getSelection?.();
    return Boolean(selection && !selection.isCollapsed && String(selection.toString() || "").trim());
  }

  function isReviewPanelExpanded() {
    return Boolean(elements.reviewPanel?.open);
  }

  function isReaderViewActive() {
    return state.currentView === "reader" && !elements.readerView?.classList.contains("hidden");
  }

  function isReaderRenderable() {
    return isReaderViewActive()
      && (elements.readerContent?.clientWidth || 0) > 0
      && (elements.readerContent?.clientHeight || 0) > 0;
  }

  function updatePhraseModeUI() {
    elements.pageShell?.classList.toggle("phrase-selection-mode", state.phraseSelectionMode);
    if (elements.togglePhraseModeBtn) {
      elements.togglePhraseModeBtn.textContent = state.phraseSelectionMode
        ? t("phraseModeOnLabel", "Phrase Mode On")
        : t("phraseModeOffLabel", "Phrase Mode");
    }
  }

  function clampPageIndex() {
    if (!state.pages.length) {
      state.currentPageIndex = 0;
      return;
    }
    if (state.currentPageIndex < 0) {
      state.currentPageIndex = 0;
    }
    if (state.currentPageIndex > state.pages.length) {
      state.currentPageIndex = state.pages.length;
    }
  }

  function getPageMeasurementKey() {
    if (!isReaderRenderable()) {
      return state.pageLayoutKey || `${state.lessonText.length}:hidden`;
    }
    const width = Math.round(elements.readerContent?.clientWidth || 0);
    const height = Math.round(elements.readerContent?.clientHeight || 0);
    return `${state.lessonText.length}:${width}:${height}`;
  }

  function enrichPage(page) {
    if (!page || page.prepared) {
      return page;
    }
    page.fullText = page.paragraphs.join(" ");
    page.wordKeys = buildPageWordKeys(page.paragraphs);
    page.prepared = true;
    return page;
  }

  function scheduleBackgroundPagePreparation() {
    const version = ++state.pagePrepVersion;
    let pageIndex = 1;

    const run = () => {
      if (version !== state.pagePrepVersion) {
        return;
      }
      const maxIndex = Math.min(pageIndex + 1, state.pages.length);
      for (; pageIndex < maxIndex; pageIndex += 1) {
        enrichPage(state.pages[pageIndex]);
      }
      if (pageIndex < state.pages.length) {
        setTimeout(run, 0);
      }
    };

    if (state.pages[0]) {
      enrichPage(state.pages[0]);
    }
    if (state.pages.length > 1) {
      setTimeout(run, 0);
    }
  }

  function buildMeasuredPages(text) {
    const paragraphs = splitIntoParagraphs(text);
    if (!paragraphs.length) {
      return [];
    }
    const chunks = paragraphs.flatMap((paragraph) => splitParagraphIntoChunks(paragraph));
    const targetWidth = Math.max(320, Math.round(elements.readerContent?.clientWidth || 720));
    const targetHeight = Math.max(220, Math.round(elements.readerContent?.clientHeight || 0) || 560);
    const measureHost = document.createElement("div");
    measureHost.className = "reader-content";
    measureHost.style.position = "absolute";
    measureHost.style.visibility = "hidden";
    measureHost.style.pointerEvents = "none";
    measureHost.style.left = "-99999px";
    measureHost.style.top = "0";
    measureHost.style.width = `${targetWidth}px`;
    measureHost.style.height = `${targetHeight}px`;
    measureHost.style.maxHeight = `${targetHeight}px`;
    measureHost.style.overflow = "hidden";
    root.appendChild(measureHost);

    const wouldOverflow = (paragraphsToMeasure) => {
      measureHost.innerHTML = "";
      paragraphsToMeasure.forEach((paragraph) => {
        const paragraphElement = document.createElement("p");
        paragraphElement.className = "reader-paragraph";
        paragraphElement.textContent = paragraph;
        measureHost.appendChild(paragraphElement);
      });
      return measureHost.scrollHeight > targetHeight;
    };

    const pages = buildPagesFromChunks(chunks, wouldOverflow);
    measureHost.remove();
    return pages;
  }

  function ensurePages() {
    const text = state.lessonText.trim();
    const nextKey = getPageMeasurementKey();
    if (!text) {
      state.pages = [];
      state.pageLayoutKey = nextKey;
      return;
    }
    if (!isReaderRenderable() && state.pages.length) {
      return;
    }
    if (state.pageLayoutKey === nextKey && state.pages.length) {
      return;
    }
    state.pages = buildMeasuredPages(text);
    state.pageLayoutKey = nextKey;
    scheduleBackgroundPagePreparation();
    clampPageIndex();
  }

  function mergeWords(target, source) {
    Object.entries(source || {}).forEach(([key, value]) => {
      const existingStatus = target[key]?.status;
      target[key] = {
        ...(target[key] || {}),
        ...value,
      };
      if (existingStatus && existingStatus !== "known") {
        target[key].status = existingStatus;
      }
    });
  }

  function normalizeKnownStores() {
    Object.entries(state.words || {}).forEach(([key, entry]) => {
      if (entry?.status !== "known") {
        delete state.knownWords[key];
      }
    });
    Object.entries(state.phrases || {}).forEach(([key, entry]) => {
      if (entry?.status !== "known") {
        delete state.knownPhrases[key];
      }
    });
  }

  function getStatusLabel(status) {
    if (status === "known") return t("statusKnown", "Known");
    if (status === "learning") return t("statusLearning", "Learning");
    return t("statusNew", "New");
  }

  function getKnownWordEntry(key) {
    const knownEntry = state.knownWords[key];
    if (!knownEntry) {
      return null;
    }
    return {
      original: knownEntry.original || key,
      status: "known",
      meaning: knownEntry.meaning || "",
      analysis: knownEntry.analysis || "",
      context: knownEntry.context || "",
      reviewAddedAt: knownEntry.reviewAddedAt || 0,
    };
  }

  function getKnownPhraseEntry(key) {
    const knownEntry = state.knownPhrases[key];
    if (!knownEntry) {
      return null;
    }
    return {
      original: knownEntry.original || "",
      status: "known",
      meaning: knownEntry.meaning || "",
      analysis: knownEntry.analysis || "",
      context: knownEntry.context || "",
      reviewAddedAt: knownEntry.reviewAddedAt || 0,
      type: "phrase",
      matchTokens: Array.isArray(knownEntry.matchTokens) ? knownEntry.matchTokens : tokenize(knownEntry.original || ""),
    };
  }

  function getPhraseDraft(text, context = "") {
    const original = compactSelectionText(text);
    const matchTokens = tokenize(original);
    const wordCount = matchTokens.filter(isWordToken).length;
    if (!original || wordCount < 2) {
      return null;
    }
    return {
      key: buildTokenSequenceKey(matchTokens),
      original,
      status: "draft",
      meaning: "",
      analysis: "",
      context,
      reviewAddedAt: Date.now(),
      type: "phrase",
      matchTokens,
    };
  }

  function getPhraseEntryByKey(key, context = "") {
    const knownEntry = getKnownPhraseEntry(key);
    if (!state.phrases[key] && knownEntry) {
      state.phrases[key] = { ...knownEntry };
    }
    if (state.phrases[key] && context && !state.phrases[key].context) {
      state.phrases[key].context = context;
    }
    return state.phrases[key] || knownEntry || null;
  }

  function ensurePhraseEntryFromDraft(draft, status = "learning") {
    const knownEntry = getKnownPhraseEntry(draft.key);
    const existing = state.phrases[draft.key] || knownEntry || {};
    state.phrases[draft.key] = {
      original: draft.original,
      status: existing.status === "known" ? "known" : (existing.status || status),
      meaning: existing.meaning || draft.meaning || "",
      analysis: existing.analysis || draft.analysis || "",
      context: draft.context || existing.context || "",
      reviewAddedAt: existing.reviewAddedAt || Date.now(),
      type: "phrase",
      matchTokens: Array.isArray(draft.matchTokens) ? draft.matchTokens : tokenize(draft.original || ""),
    };
    invalidatePhraseHighlightCache();
    return state.phrases[draft.key];
  }

  function clearPhraseSelection() {
    state.selectedPhrase = null;
    state.phraseDraft = null;
  }

  function getSelectedItem() {
    if (state.selectedPhrase) {
      const entry = getPhraseEntryByKey(state.selectedPhrase);
      if (entry) {
        return { kind: "phrase", key: state.selectedPhrase, entry, isDraft: false };
      }
    }
    if (state.phraseDraft) {
      return { kind: "phrase", key: state.phraseDraft.key, entry: state.phraseDraft, isDraft: true };
    }
    if (state.selectedWord) {
      const entry = state.words[state.selectedWord];
      if (entry) {
        return { kind: "word", key: state.selectedWord, entry, isDraft: false };
      }
    }
    return null;
  }

  function selectWord(key) {
    state.selectedWord = key;
    clearPhraseSelection();
  }

  function selectPhraseDraftOrEntry(draft) {
    const existing = getPhraseEntryByKey(draft.key, draft.context);
    state.selectedWord = null;
    if (existing) {
      state.selectedPhrase = draft.key;
      state.phraseDraft = null;
      if (draft.context && !existing.context) {
        existing.context = draft.context;
      }
      return;
    }
    state.selectedPhrase = null;
    state.phraseDraft = draft;
  }

  function invalidatePhraseHighlightCache() {
    state.highlightablePhrasesCache = null;
  }

  function sentenceContainsWord(sentence, word) {
    const normalized = normalizeWord(word);
    return tokenize(sentence).some((token) => isWordToken(token) && normalizeWord(token) === normalized);
  }

  function getSentenceContext(text, word) {
    const sentences = splitIntoSentences(text);
    return sentences.find((sentence) => sentenceContainsWord(sentence, word)) || text;
  }

  function sentenceContainsPhrase(sentence, phraseText) {
    return String(sentence || "").toLowerCase().includes(String(phraseText || "").toLowerCase());
  }

  function getPhraseContext(text, phraseText) {
    const sentences = splitIntoSentences(text);
    return sentences.find((sentence) => sentenceContainsPhrase(sentence, phraseText)) || text;
  }

  function getWordEntry(word, context = "") {
    const key = normalizeWord(word);
    const knownEntry = getKnownWordEntry(key);

    if (!state.words[key]) {
      state.words[key] = knownEntry || {
        original: word,
        status: "new",
        meaning: "",
        analysis: "",
        context,
        reviewAddedAt: Date.now(),
      };
    }

    if (!state.words[key].original) {
      state.words[key].original = word;
    }

    if (knownEntry && state.words[key].status !== "learning") {
      state.words[key].status = "known";
      state.words[key].meaning = state.words[key].meaning || knownEntry.meaning;
      state.words[key].analysis = state.words[key].analysis || knownEntry.analysis;
    }

    if (context) {
      state.words[key].context = context;
    }

    return state.words[key];
  }

  function getPageWordKeys(page) {
    return enrichPage(page)?.wordKeys || [];
  }

  function primeCurrentPageWords(index = state.currentPageIndex) {
    const page = state.pages[index];
    if (!page) {
      return;
    }
    const keys = getPageWordKeys(page);
    keys.forEach((key) => {
      const context = page.paragraphs
        .map((paragraph) => getSentenceContext(paragraph, key))
        .find(Boolean) || page.paragraphs[0] || "";
      const entry = getWordEntry(key, context);
      if (!entry.reviewAddedAt) {
        entry.reviewAddedAt = Date.now();
      }
    });
  }

  function snapshotLessonState() {
    return {
      currentView: state.currentView,
      activeCourseId: state.activeCourseId,
      lessonTitle: state.lessonTitle,
      lessonText: state.lessonText,
      sourceTitle: state.sourceTitle,
      sourceAuthor: state.sourceAuthor,
      words: state.words,
      phrases: state.phrases,
      currentPageIndex: state.currentPageIndex,
      reviewShuffleSeed: state.reviewShuffleSeed,
    };
  }

  function snapshotKnownWords() {
    return state.knownWords;
  }

  function snapshotKnownPhrases() {
    return state.knownPhrases;
  }

  function applyItemStatus(store, knownStore, key, nextStatus, kind = "word") {
    const entry = store[key];
    if (!entry) {
      return;
    }
    entry.status = nextStatus;
    if (nextStatus === "learning" || nextStatus === "new") {
      entry.reviewAddedAt = Date.now();
      delete knownStore[key];
      if (kind === "phrase") {
        invalidatePhraseHighlightCache();
      }
      return;
    }
    knownStore[key] = {
      original: entry.original || key,
      status: "known",
      meaning: entry.meaning || "",
      analysis: entry.analysis || "",
      context: entry.context || "",
      reviewAddedAt: entry.reviewAddedAt || 0,
      ...(kind === "phrase" ? { matchTokens: entry.matchTokens || [] } : {}),
    };
    if (kind === "phrase") {
      invalidatePhraseHighlightCache();
    }
  }

  async function persistSnapshot({ saveLesson = false, saveKnown = false, saveKnownPhrases = false } = {}) {
    persistState.saveLesson = persistState.saveLesson || saveLesson;
    persistState.saveKnown = persistState.saveKnown || saveKnown;
    persistState.saveKnownPhrases = persistState.saveKnownPhrases || saveKnownPhrases;
    return new Promise((resolve) => {
      persistState.pendingResolvers.push(resolve);
      if (persistState.timer) {
        clearTimeout(persistState.timer);
      }
      persistState.timer = setTimeout(async () => {
        const nextSaveLesson = persistState.saveLesson;
        const nextSaveKnown = persistState.saveKnown;
        const nextSaveKnownPhrases = persistState.saveKnownPhrases;
        const resolvers = [...persistState.pendingResolvers];
        persistState.timer = null;
        persistState.saveLesson = false;
        persistState.saveKnown = false;
        persistState.saveKnownPhrases = false;
        persistState.pendingResolvers = [];
        try {
          const tasks = [];
          if (nextSaveLesson) {
            tasks.push(plugin.saveLessonState(snapshotLessonState()));
          }
          if (nextSaveKnown) {
            tasks.push(plugin.saveKnownWords(snapshotKnownWords()));
          }
          if (nextSaveKnownPhrases) {
            tasks.push(plugin.saveKnownPhrases(snapshotKnownPhrases()));
          }
          await Promise.all(tasks);
          if (nextSaveLesson) {
            if (courseSyncState.timer) {
              clearTimeout(courseSyncState.timer);
            }
            courseSyncState.timer = setTimeout(() => {
              syncCurrentCourseLibrary();
            }, 1200);
          }
          plugin.scheduleLearningDockRefresh?.();
        } finally {
          resolvers.forEach((done) => done());
        }
      }, 500);
    });
  }

  async function refreshAiLogs() {
    return plugin.getAiLogs();
  }

  function logClient(message, extra = "") {
    const line = [`[${new Date().toISOString()}]`, message, extra].filter(Boolean).join(" ");
    state.clientLogs = [line, ...state.clientLogs].slice(0, 80);
  }

  function renderWordPanel() {
    const selected = getSelectedItem();
    if (!selected) {
      elements.wordEmpty.style.display = "block";
      elements.wordCard.classList.add("hidden");
      elements.addPhraseBtn.classList.add("hidden");
      root.querySelectorAll(".status-button").forEach((button) => button.classList.remove("hidden"));
      updatePhraseModeUI();
      return;
    }
    const entry = selected.entry;

    elements.wordEmpty.style.display = "none";
    elements.wordCard.classList.remove("hidden");
    elements.selectedWord.textContent = entry.original;
    elements.selectedStatusBadge.textContent = selected.isDraft
      ? t("selectedPhraseStatus", "Selected Phrase")
      : getStatusLabel(entry.status);
    elements.selectedStatusBadge.className = selected.isDraft
      ? "status-badge"
      : `status-badge status-${entry.status}`;
    elements.wordMeaning.value = entry.meaning || "";
    elements.wordAnalysis.value = entry.analysis || "";
    elements.wordContext.textContent = entry.context || t("noContextYet", "No context yet.");
    if (selected.kind === "phrase" && selected.isDraft) {
      elements.addPhraseBtn.classList.remove("hidden");
      root.querySelectorAll(".status-button").forEach((button) => button.classList.add("hidden"));
    } else {
      elements.addPhraseBtn.classList.add("hidden");
      root.querySelectorAll(".status-button").forEach((button) => button.classList.remove("hidden"));
    }
    updatePhraseModeUI();
  }

  function renderStats() {
    const entries = [...Object.values(state.words), ...Object.values(state.phrases)];
    const counts = entries.reduce((acc, item) => {
      acc[item.status] += 1;
      return acc;
    }, { new: 0, learning: 0, known: 0 });

    elements.newCount.textContent = counts.new;
    elements.learningCount.textContent = counts.learning;
    elements.knownCount.textContent = counts.known;
  }

  function getStatusCounts() {
    return [...Object.values(state.words), ...Object.values(state.phrases)].reduce((acc, item) => {
      acc[item.status] += 1;
      return acc;
    }, { new: 0, learning: 0, known: 0 });
  }

  function getCountsForStores(words = {}, phrases = {}) {
    return [...Object.values(words || {}), ...Object.values(phrases || {})].reduce((acc, item) => {
      const status = item?.status;
      if (status === "new" || status === "learning" || status === "known") {
        acc[status] += 1;
      }
      return acc;
    }, { new: 0, learning: 0, known: 0 });
  }

  function getCurrentCourseSnapshot() {
    if (!state.lessonText.trim()) {
      return null;
    }
    const counts = getStatusCounts();
    const existing = (state.courseLibrary || []).find((item) => item.id === state.activeCourseId) || {};
    const derivedStatus = state.currentPageIndex >= state.pages.length && (counts.learning || 0) === 0
      ? "completed"
      : ((counts.learning || 0) > 0 || state.currentPageIndex > 0 ? "in-progress" : "to-study");
    return {
      id: makeCourseId(state.lessonTitle, state.lessonText),
      title: singleLineText(state.lessonTitle, t("untitledCourseLabel", "Untitled Course")),
      content: state.lessonText,
      words: state.words,
      phrases: state.phrases,
      currentPageIndex: state.currentPageIndex,
      reviewShuffleSeed: state.reviewShuffleSeed,
      updatedAt: new Date().toISOString(),
      lastReadAt: new Date().toISOString(),
      lessonLength: countWords(state.lessonText),
      counts,
      sourceTitle: state.sourceTitle || state.lessonTitle || "",
      sourceAuthor: state.sourceAuthor || "",
      category: existing.category || "",
      studyStatus: existing.studyStatus || derivedStatus,
    };
  }

  async function syncCurrentCourseLibrary() {
    const snapshot = getCurrentCourseSnapshot();
    if (!snapshot) {
      return;
    }
    state.activeCourseId = snapshot.id;
    const payload = await plugin.upsertCourseSnapshot(snapshot);
    state.courseLibrary = payload.courses || [];
    renderCourseLibrary();
    plugin.scheduleLearningDockRefresh?.();
  }

  function getStudyStatusLabel(status) {
    if (status === "completed") {
      return t("studyStatusCompleted", "Completed");
    }
    if (status === "in-progress") {
      return t("studyStatusInProgress", "In Progress");
    }
    return t("studyStatusTodo", "To Study");
  }

  function renderCourseLibrary() {
    if (!elements.courseLibraryBody || !elements.courseLibraryEmpty) {
      return;
    }
    elements.courseLibraryBody.innerHTML = "";
    const courses = Array.isArray(state.courseLibrary) ? state.courseLibrary : [];
    if (!courses.length) {
      elements.courseLibraryEmpty.style.display = "block";
      return;
    }
    elements.courseLibraryEmpty.style.display = "none";
    courses.forEach((course) => {
      const row = document.createElement("tr");
      if (course.id === state.activeCourseId) {
        row.className = "course-row-active";
      }
      row.innerHTML = `
        <td>${escapeHtml(course.title || t("untitledCourseLabel", "Untitled Course"))}<div class="course-meta-cell">${course.lessonLength || 0} ${escapeHtml(t("wordsLabel", "words"))}</div></td>
        <td>${escapeHtml(course.category || t("uncategorizedLabel", "Uncategorized"))}</td>
        <td>${escapeHtml(getStudyStatusLabel(course.studyStatus))}</td>
        <td>${Number(course.counts?.new || 0)}</td>
        <td>${Number(course.counts?.learning || 0)}</td>
        <td>${Number(course.counts?.known || 0)}</td>
        <td class="course-meta-cell">${escapeHtml(formatCourseTimestamp(course.updatedAt || course.lastReadAt))}</td>
        <td><button class="mini-button course-open-button" type="button" data-open-course="${escapeHtml(course.id)}">${escapeHtml(t("openCourseLabel", "Open"))}</button></td>
      `;
      elements.courseLibraryBody.appendChild(row);
    });
  }

  function renderView() {
    elements.libraryView?.classList.toggle("hidden", state.currentView !== "library");
    elements.readerView?.classList.toggle("hidden", state.currentView !== "reader");
  }

  async function switchView(nextView) {
    state.currentView = nextView;
    renderView();
    if (nextView === "reader") {
      state.pageLayoutKey = "";
      setTimeout(() => {
        if (isReaderRenderable()) {
          renderReader();
        }
      }, 0);
    }
    persistSnapshot({ saveLesson: true });
  }

  async function openCourseFromLibrary(courseId) {
    const course = (state.courseLibrary || []).find((item) => item.id === courseId);
    if (!course) {
      return;
    }
    state.lessonTitle = course.title || "";
    state.lessonText = course.content || "";
    state.words = course.words && typeof course.words === "object" ? course.words : { ...state.knownWords };
    state.phrases = course.phrases && typeof course.phrases === "object" ? course.phrases : { ...state.knownPhrases };
    state.currentPageIndex = Number(course.currentPageIndex || 0);
    state.reviewShuffleSeed = Number(course.reviewShuffleSeed || 0);
    state.selectedWord = null;
    state.selectedPhrase = null;
    state.phraseDraft = null;
    state.activeCourseId = course.id;
    state.pageLayoutKey = "";
    state.pages = [];
    invalidatePhraseHighlightCache();
    elements.lessonTitle.value = state.lessonTitle;
    elements.lessonText.value = state.lessonText;
    renderAll();
    renderCourseLibrary();
    await switchView("reader");
  }

  function countOccurrencesInText(text, key) {
    return tokenize(text).reduce((total, token) => {
      if (!isWordToken(token)) {
        return total;
      }
      return total + (normalizeWord(token) === key ? 1 : 0);
    }, 0);
  }

  function matchesTokenSequence(tokens, startIndex, sequence) {
    if (startIndex + sequence.length > tokens.length) {
      return false;
    }
    for (let index = 0; index < sequence.length; index += 1) {
      if (normalizeMatchToken(tokens[startIndex + index]) !== normalizeMatchToken(sequence[index])) {
        return false;
      }
    }
    return true;
  }

  function countSequenceOccurrencesInText(text, sequence) {
    const tokens = tokenize(text);
    let total = 0;
    for (let index = 0; index <= tokens.length - sequence.length; index += 1) {
      if (matchesTokenSequence(tokens, index, sequence)) {
        total += 1;
        index += sequence.length - 1;
      }
    }
    return total;
  }

  function countFutureOccurrences(item) {
    return state.pages.slice(state.currentPageIndex + 1).reduce((total, page) => {
      const preparedPage = enrichPage(page);
      if (item.type === "phrase") {
        return total + countSequenceOccurrencesInText(preparedPage.fullText || page.paragraphs.join(" "), item.matchTokens || []);
      }
      return total + countOccurrencesInText(preparedPage.fullText || page.paragraphs.join(" "), item.key);
    }, 0);
  }

  function shuffle(items) {
    const list = [...items];
    let seed = state.reviewShuffleSeed || Date.now();
    for (let index = list.length - 1; index > 0; index -= 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const swapIndex = seed % (index + 1);
      [list[index], list[swapIndex]] = [list[swapIndex], list[index]];
    }
    return list;
  }

  function renderReviewList() {
    if (!isReviewPanelExpanded()) {
      return;
    }
    const reviewWordEntries = Object.entries(state.words)
      .filter(([, item]) => item.status === "learning")
      .map(([key, item]) => ({
        key,
        type: "word",
        word: item.original || key,
        ...item,
      }));
    const reviewPhraseEntries = Object.entries(state.phrases)
      .filter(([, item]) => item.status === "learning")
      .map(([key, item]) => ({
        key,
        type: "phrase",
        word: item.original || key,
        ...item,
      }));

    let reviewWords = [...reviewWordEntries, ...reviewPhraseEntries]
      .map((item) => ({
        ...item,
        futureCount: countFutureOccurrences(item),
      }))
      .sort((left, right) => {
        if (right.futureCount !== left.futureCount) {
          return right.futureCount - left.futureCount;
        }
        return (right.reviewAddedAt || 0) - (left.reviewAddedAt || 0);
      });

    if (state.reviewShuffleSeed) {
      reviewWords = shuffle(reviewWords);
    }

    elements.reviewList.innerHTML = "";
    if (!reviewWords.length) {
      elements.reviewEmpty.style.display = "block";
      return;
    }

    elements.reviewEmpty.style.display = "none";
    reviewWords.forEach((item) => {
      const flashcardRecord = getFlashcardRecordForEntry(item);
      const fragment = elements.reviewItemTemplate.content.cloneNode(true);
      fragment.querySelector(".review-word").textContent = item.original;
      fragment.querySelector(".review-meta").textContent = flashcardRecord?.parentBlockId
        ? plugin.i18n.flashcardReadyLabel
        : plugin.i18n.flashcardMissingLabel;
      const reviewStatusBadge = fragment.querySelector(".review-status-badge");
      if (reviewStatusBadge) {
        reviewStatusBadge.textContent = getStatusLabel(item.status);
        reviewStatusBadge.className = `review-status-badge status-badge status-${item.status}`;
      }
      fragment.querySelector(".review-meaning").textContent = item.meaning || t("noNoteYet", "No note yet.");
      fragment.querySelector(".review-context").textContent = [item.context || t("noSavedContext", "No saved context."), item.analysis || ""]
        .filter(Boolean)
        .join(" | ");

      fragment.querySelectorAll(".mini-button").forEach((button) => {
        if (button.dataset.action === "known") {
          button.textContent = t("statusKnown", "Known");
        }
        button.addEventListener("click", async () => {
          const store = item.type === "phrase" ? state.phrases : state.words;
          const knownStore = item.type === "phrase" ? state.knownPhrases : state.knownWords;
          applyItemStatus(store, knownStore, item.key, button.dataset.action, item.type);
          if (state.selectedWord === item.key || state.selectedPhrase === item.key) {
            renderWordPanel();
          }
          persistSnapshot({ saveLesson: true, saveKnown: true, saveKnownPhrases: item.type === "phrase" });
          refreshVisibleState(item.type === "phrase"
            ? { forceReader: true }
            : { kind: "word", key: item.key });
          renderStats();
          renderReviewList();
        });
      });

      if (flashcardRecord?.parentBlockId) {
        const jumpButton = document.createElement("button");
        jumpButton.className = "mini-button";
        jumpButton.type = "button";
        jumpButton.textContent = plugin.i18n.openFlashcardLabel;
        jumpButton.addEventListener("click", () => {
          plugin.openFlashcardBlock(flashcardRecord.parentBlockId);
        });
        fragment.querySelector(".review-actions")?.appendChild(jumpButton);
      }

      elements.reviewList.appendChild(fragment);
    });
  }

  function updateReaderSelectionClasses() {
    root.querySelectorAll(".inline-word.is-selected").forEach((node) => node.classList.remove("is-selected"));
    if (state.selectedWord) {
      root.querySelectorAll(`.inline-word[data-word="${CSS.escape(state.selectedWord)}"]`).forEach((node) => node.classList.add("is-selected"));
    }
    if (state.selectedPhrase) {
      root.querySelectorAll(`.inline-word[data-phrase="${CSS.escape(state.selectedPhrase)}"]`).forEach((node) => node.classList.add("is-selected"));
    }
  }

  function setNodeStatusClass(node, status) {
    node.classList.remove("status-new", "status-learning", "status-known");
    node.classList.add(`status-${status}`);
  }

  function updateVisibleWordStatusByKey(key) {
    const status = state.words[key]?.status || state.knownWords[key]?.status || "";
    root.querySelectorAll(`.inline-word[data-word="${CSS.escape(key)}"]`).forEach((node) => {
      node.classList.remove("status-new", "status-learning", "status-known");
      if (status) {
        node.classList.add(`status-${status}`);
      }
    });
  }

  function updateVisiblePhraseStatusByKey(key) {
    const status = state.phrases[key]?.status || state.knownPhrases[key]?.status || "learning";
    root.querySelectorAll(`.inline-word[data-phrase="${CSS.escape(key)}"]`).forEach((node) => {
      setNodeStatusClass(node, status);
    });
  }

  function refreshVisibleState(options = {}) {
    if (options.forceReader) {
      renderReader();
      return;
    }
    if (options.kind === "word" && options.key) {
      updateVisibleWordStatusByKey(options.key);
      updateReaderSelectionClasses();
      return;
    }
    if (options.kind === "phrase" && options.key) {
      updateVisiblePhraseStatusByKey(options.key);
      updateReaderSelectionClasses();
      return;
    }
    updateReaderSelectionClasses();
  }

  function getHighlightablePhrases() {
    if (state.highlightablePhrasesCache) {
      return state.highlightablePhrasesCache;
    }
    state.highlightablePhrasesCache = Object.entries(state.phrases)
      .filter(([, entry]) => entry.status !== "known" && Array.isArray(entry.matchTokens) && entry.matchTokens.length > 1)
      .map(([key, entry]) => ({
        key,
        ...entry,
      }))
      .sort((left, right) => right.matchTokens.length - left.matchTokens.length);
    return state.highlightablePhrasesCache;
  }

  function findPhraseMatch(tokens, startIndex, candidates) {
    if (!isWordToken(tokens[startIndex])) {
      return null;
    }
    for (const entry of candidates) {
      if (matchesTokenSequence(tokens, startIndex, entry.matchTokens)) {
        return {
          key: entry.key,
          entry,
          tokens: tokens.slice(startIndex, startIndex + entry.matchTokens.length),
          length: entry.matchTokens.length,
        };
      }
    }
    return null;
  }

  function appendParagraphContent(paragraphElement, paragraph, highlightablePhrases) {
    const tokens = tokenize(paragraph);
    for (let index = 0; index < tokens.length; index += 1) {
      const previousToken = index > 0 ? tokens[index - 1] : "";
      const phraseMatch = findPhraseMatch(tokens, index, highlightablePhrases);
      if (phraseMatch) {
        if (needsSpaceBeforeToken(phraseMatch.tokens[0], previousToken)) {
          paragraphElement.appendChild(document.createTextNode(" "));
        }
        paragraphElement.appendChild(createPhraseNode(phraseMatch, paragraph));
        index += phraseMatch.length - 1;
        continue;
      }

      const token = tokens[index];
      if (needsSpaceBeforeToken(token, previousToken)) {
        paragraphElement.appendChild(document.createTextNode(" "));
      }
      paragraphElement.appendChild(createTokenNode(token, paragraph, index));
    }
  }

  function createTokenNode(token, context, tokenIndex) {
    if (!isWordToken(token)) {
      return document.createTextNode(token);
    }

    const key = normalizeWord(token);
    const currentEntry = state.words[key] || state.knownWords[key] || null;
    const span = document.createElement("span");
    span.textContent = token;
    span.className = currentEntry ? `inline-word status-${currentEntry.status}` : "inline-word";
    if (state.selectedWord === key) {
      span.classList.add("is-selected");
    }
    span.dataset.word = key;
    span.dataset.original = token;
    span.dataset.context = context;
    span.dataset.tokenIndex = String(tokenIndex);
    return span;
  }

  function createPhraseNode(match, context) {
    const entry = state.phrases[match.key] || state.knownPhrases[match.key] || match.entry;
    const span = document.createElement("span");
    span.textContent = reconstructTextFromTokens(match.tokens);
    span.className = `inline-word inline-phrase status-${entry.status}`;
    if (state.selectedPhrase === match.key) {
      span.classList.add("is-selected");
    }
    span.dataset.phrase = match.key;
    span.dataset.context = context;
    return span;
  }

  function renderReader() {
    if (!isReaderViewActive()) {
      return;
    }
    const text = state.lessonText.trim();
    const title = state.lessonTitle.trim() || t("readerFallbackTitle", "Reader");
    ensurePages();
    primeCurrentPageWords();

    elements.readerTitle.textContent = title;
    elements.readerContent.innerHTML = "";

    if (!text || !state.pages.length) {
      elements.readerEmpty.style.display = "block";
      elements.sentenceControls.classList.add("hidden");
      return;
    }

    elements.readerEmpty.style.display = "none";
    elements.sentenceControls.classList.remove("hidden");
    elements.sentenceCounter.textContent = `${t("pageLabel", "Page")} ${Math.min(state.currentPageIndex + 1, state.pages.length + 1)} / ${state.pages.length + 1}`;
    elements.prevSentenceBtn.disabled = state.currentPageIndex === 0;
    elements.nextSentenceBtn.disabled = state.currentPageIndex >= state.pages.length;

    if (state.currentPageIndex >= state.pages.length) {
      elements.sentenceModeLabel.textContent = t("lessonCompletedMeta", "Material completed");
      const completionElement = document.createElement("div");
      completionElement.className = "empty-state";
      completionElement.textContent = t("lessonCompletedMessage", "This material has been fully processed.");
      elements.readerContent.appendChild(completionElement);
      return;
    }

    const activePage = state.pages[state.currentPageIndex];
    const highlightablePhrases = getHighlightablePhrases();
    elements.sentenceModeLabel.textContent =
      `${activePage.wordCount} ${t("wordsLabel", "words")}, ${activePage.paragraphs.length} ${t("paragraphsLabel", "paragraphs")}`;

    activePage.paragraphs.forEach((paragraph) => {
      const paragraphElement = document.createElement("p");
      paragraphElement.className = "reader-paragraph";
      appendParagraphContent(paragraphElement, paragraph, highlightablePhrases);
      elements.readerContent.appendChild(paragraphElement);
    });
  }

  function renderAll() {
    renderReader();
    renderWordPanel();
    renderStats();
    renderReviewList();
  }

  async function finalizePage(index) {
    const page = state.pages[index];
    if (!page) {
      return;
    }

    const keys = getPageWordKeys(page);
    keys.forEach((key) => {
      const context = page.paragraphs
        .map((paragraph) => getSentenceContext(paragraph, key))
        .find(Boolean) || page.paragraphs[0] || "";
      const entry = state.words[key] || getWordEntry(key, context);
      entry.context = context;

      if (entry.status === "learning") {
        delete state.knownWords[key];
        return;
      }

      entry.status = "known";
      state.knownWords[key] = {
        original: entry.original || key,
        status: "known",
        meaning: entry.meaning || "",
        analysis: entry.analysis || "",
        context,
        reviewAddedAt: entry.reviewAddedAt || 0,
      };
    });

    await persistSnapshot({ saveLesson: true, saveKnown: true });
    renderStats();
    renderReviewList();
    renderWordPanel();
  }

  async function setLessonContent(title, text, sourceMeta = {}) {
    state.lessonTitle = title;
    state.lessonText = text;
    state.sourceTitle = String(sourceMeta?.sourceTitle || title || "").trim();
    state.sourceAuthor = String(sourceMeta?.sourceAuthor || "").trim();
    state.pagePrepVersion += 1;
    state.pageLayoutKey = "";
    state.pages = [];
    state.currentPageIndex = 0;
    state.words = { ...state.knownWords };
    state.phrases = { ...state.knownPhrases };
    state.selectedWord = null;
    state.selectedPhrase = null;
    state.phraseDraft = null;
    state.activeCourseId = makeCourseId(title, text);
    invalidatePhraseHighlightCache();
    elements.lessonTitle.value = title;
    elements.lessonText.value = text;

    state.pages.forEach((page) => {
      page.paragraphs.forEach((paragraph) => {
        tokenize(paragraph).forEach((token) => {
          if (isWordToken(token)) {
            getWordEntry(token, getSentenceContext(paragraph, token));
          }
        });
      });
    });

    await persistSnapshot({ saveLesson: true });
    await syncCurrentCourseLibrary();
    renderAll();
    renderCourseLibrary();
    plugin.scheduleLearningDockRefresh?.();
  }

  function getReaderSelection() {
    const selection = root.getSelection?.() || globalThis.getSelection?.();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      return null;
    }
    const range = selection.getRangeAt(0);
    if (!elements.readerContent.contains(range.commonAncestorContainer)) {
      return null;
    }
    const text = compactSelectionText(selection.toString());
    if (!text) {
      return null;
    }
    return { selection, text };
  }

  function getPhraseDraftContext(phraseText) {
    const activePage = state.pages[Math.min(state.currentPageIndex, Math.max(0, state.pages.length - 1))];
    if (!activePage) {
      return phraseText;
    }
    const matchingParagraph = activePage.paragraphs.find((paragraph) => paragraph.includes(phraseText))
      || activePage.paragraphs.find((paragraph) => paragraph.toLowerCase().includes(phraseText.toLowerCase()))
      || activePage.paragraphs[0]
      || phraseText;
    return getPhraseContext(matchingParagraph, phraseText);
  }

  function handleReaderSelection() {
    if (!state.phraseSelectionMode) {
      return;
    }
    const selectionState = getReaderSelection();
    if (!selectionState) {
      return;
    }
    const draft = getPhraseDraft(selectionState.text, getPhraseDraftContext(selectionState.text));
    if (!draft) {
      return;
    }
    selectPhraseDraftOrEntry(draft);
    updateReaderSelectionClasses();
    renderWordPanel();
  }

  async function importCurrentDoc() {
    const lesson = await plugin.getLessonFromCurrentDoc();
    await setLessonContent(lesson.title, lesson.text, {
      sourceTitle: lesson.sourceTitle || lesson.title || "",
      sourceAuthor: lesson.sourceAuthor || "",
    });
    await switchView("library");
    elements.importStatus.textContent = `${t("importedCurrentDocumentLabel", "Imported current document")}: ${lesson.title}`;
  }

  async function goToPage(nextIndex) {
    if (state.currentPageIndex < state.pages.length) {
      await finalizePage(state.currentPageIndex);
    }
    state.currentPageIndex = nextIndex;
    clampPageIndex();
    await persistSnapshot({ saveLesson: true });
    renderReader();
    renderStats();
    persistSnapshot({ saveLesson: true });
  }

  function saveSelectedWordDetails() {
    const selected = getSelectedItem();
    if (!selected) {
      return;
    }

    const store = selected.kind === "phrase"
      ? (selected.isDraft ? null : state.phrases)
      : state.words;
    if (selected.kind === "phrase" && selected.isDraft) {
      state.phraseDraft.meaning = elements.wordMeaning.value;
      state.phraseDraft.analysis = elements.wordAnalysis.value;
      return;
    }
    store[selected.key].meaning = elements.wordMeaning.value;
    store[selected.key].analysis = elements.wordAnalysis.value;
    if (store[selected.key].status === "known") {
      const knownStore = selected.kind === "phrase" ? state.knownPhrases : state.knownWords;
      knownStore[selected.key] = {
        original: store[selected.key].original,
        status: "known",
        meaning: store[selected.key].meaning || "",
        analysis: store[selected.key].analysis || "",
        context: store[selected.key].context || "",
        reviewAddedAt: store[selected.key].reviewAddedAt || 0,
        ...(selected.kind === "phrase" ? { matchTokens: store[selected.key].matchTokens || [] } : {}),
      };
    }
  }

  function getExportableWords() {
    return getLearningWords().map((item) => ({
      word: item.word,
      sentence: item.context || "",
      chinese: item.meaning || "",
      analysis: item.analysis || "",
      status: item.status || "learning",
      sourceTitle: item.sourceTitle || state.sourceTitle || state.lessonTitle || "",
      sourceAuthor: item.sourceAuthor || state.sourceAuthor || "",
    }));
  }

  function getLearningWords() {
    const learningWords = Object.entries(state.words)
      .filter(([, item]) => item.status === "learning")
      .map(([key, item]) => ({
        key,
        type: "word",
        word: item.original || key,
        context: item.context || "",
        meaning: item.meaning || "",
        analysis: item.analysis || "",
        status: item.status,
        sourceTitle: state.sourceTitle || state.lessonTitle || "",
        sourceAuthor: state.sourceAuthor || "",
      }));
    const learningPhrases = Object.entries(state.phrases)
      .filter(([, item]) => item.status === "learning")
      .map(([key, item]) => ({
        key,
        type: "phrase",
        word: item.original || key,
        context: item.context || "",
        meaning: item.meaning || "",
        analysis: item.analysis || "",
        status: item.status,
        matchTokens: item.matchTokens || [],
        sourceTitle: state.sourceTitle || state.lessonTitle || "",
        sourceAuthor: state.sourceAuthor || "",
      }));
    return [...learningWords, ...learningPhrases];
  }

  function getLearningDockData() {
    const items = Object.entries(state.words)
      .filter(([, item]) => item.status === "learning")
      .map(([key, item]) => {
        const flashcardRecord = getFlashcardRecordForEntry({
          word: item.original || key,
          context: item.context || "",
        });
        return {
          key,
          original: item.original || key,
          meaning: item.meaning || "",
          analysis: item.analysis || "",
          context: item.context || "",
          flashcardReady: Boolean(flashcardRecord?.parentBlockId),
          reviewAddedAt: Number(item.reviewAddedAt || 0),
        };
      })
      .sort((left, right) => {
        const timeDiff = Number(right.reviewAddedAt || 0) - Number(left.reviewAddedAt || 0);
        if (timeDiff !== 0) {
          return timeDiff;
        }
        return String(left.original || "").localeCompare(String(right.original || ""));
      });

    return {
      activeCourseId: state.activeCourseId || makeCourseId(state.lessonTitle || "", state.lessonText || ""),
      title: state.lessonTitle || t("learningDockNoCourse", "No active course"),
      items,
    };
  }

  async function focusLearningItem({ courseId, key }) {
    if (!key) {
      return;
    }
    if (courseId && courseId !== state.activeCourseId) {
      await openCourseFromLibrary(courseId);
    } else if (state.currentView !== "reader") {
      await switchView("reader");
    }

    ensurePages();
    const targetPageIndex = state.pages.findIndex((page) => getPageWordKeys(page).includes(key));
    if (targetPageIndex >= 0 && targetPageIndex !== state.currentPageIndex) {
      await goToPage(targetPageIndex);
    } else {
      renderReader();
    }

    state.selectedPhrase = null;
    state.phraseDraft = null;
    selectWord(key);
    updateReaderSelectionClasses();
    renderWordPanel();
    renderStats();
  }

  function getFlashcardRecordForEntry(entry) {
    const key = `${normalizeWord(entry.word)}\n${String(entry.context || "").trim()}`;
    return state.flashcardRecords[key] || null;
  }

  async function refreshFlashcardRecords() {
    const store = await plugin.getFlashcardStore();
    state.flashcardRecords = store.records || {};
    plugin.scheduleLearningDockRefresh?.();
  }

  function downloadTextFile(filename, content, type = "text/plain;charset=utf-8") {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function exportFlashcards() {
    const cards = getExportableWords();
    if (!cards.length) {
      elements.importStatus.textContent = t("noMarkedWordsToExport", "No marked words to export");
      return;
    }

    const markdown = [
      `# ${BRAND_NAME} Flashcards`,
      "",
      cards.map((card) => [
        `* **${escapeMarkdownText(singleLineText(card.word, "Untitled"))}** ｜ ${escapeMarkdownText(singleLineText(card.sentence, "N/A"))}`,
        `  * Chinese: ${escapeMarkdownText(singleLineText(card.chinese, "N/A"))} ｜ Analysis: ${escapeMarkdownText(singleLineText(card.analysis, "N/A"))}`,
      ].join("\n")).join("\n\n"),
      "",
    ].join("\n");

    const jsonExport = cards.map((card) => ({
      word: card.word,
      sentence: card.sentence || "",
      chinese: card.chinese || "",
      analysis: card.analysis || "",
      status: card.status || "learning",
      sourceTitle: card.sourceTitle || "",
      sourceAuthor: card.sourceAuthor || "",
    }));

    downloadTextFile("lin-k-siyuan-flashcards.md", markdown, "text/markdown;charset=utf-8");
    downloadTextFile("lin-k-flashcards.json", JSON.stringify(jsonExport, null, 2), "application/json;charset=utf-8");
    elements.importStatus.textContent = `${t("exportedLabel", "Exported")} ${cards.length} ${t("flashcardsLabel", "flashcards")} · ${t("siyuanDocExportedLabel", "SiYuan markdown ready")}`;
  }

  async function requestAiExplanation(item) {
    const selected = typeof item === "string" ? null : item;
    const entry = selected?.entry || state.words[item] || state.phrases[item];
    const label = entry?.original || String(item || "");
    logClient("AI request started", `item=${label}`);
    const result = await plugin.explainWord({
      word: label,
      sentence: entry?.context || "",
      lessonTitle: state.lessonTitle || "",
    });
    logClient("AI response parsed", `item=${label}`);
    return result;
  }

  function queueAutoAiExplain(kind, key) {
    const flightKey = `${kind}:${key}`;
    if (state.autoExplainInFlight[flightKey]) {
      return;
    }
    state.autoExplainInFlight[flightKey] = true;
    const store = kind === "phrase" ? state.phrases : state.words;
    const knownStore = kind === "phrase" ? state.knownPhrases : state.knownWords;
    const entry = store[key];
    if (!entry) {
      delete state.autoExplainInFlight[flightKey];
      return;
    }

    const isCurrentSelection = (kind === "word" && state.selectedWord === key)
      || (kind === "phrase" && state.selectedPhrase === key);
    const previousButtonText = elements.aiExplainBtn ? elements.aiExplainBtn.textContent : "";
    if (isCurrentSelection && elements.aiExplainBtn) {
      elements.aiExplainBtn.disabled = true;
      elements.aiExplainBtn.textContent = plugin.i18n.aiThinkingLabel;
    }

    Promise.resolve()
      .then(async () => {
        const result = await requestAiExplanation({ kind, key, entry, isDraft: false });
        const target = store[key];
        if (!target) {
          return;
        }
        target.meaning = result.chinese_meaning || target.meaning || "";
        target.analysis = result.analysis || target.analysis || "";
        if (target.status === "known") {
          knownStore[key] = {
            original: target.original || key,
            status: "known",
            meaning: target.meaning || "",
            analysis: target.analysis || "",
            context: target.context || "",
            reviewAddedAt: target.reviewAddedAt || 0,
            ...(kind === "phrase" ? { matchTokens: target.matchTokens || [] } : {}),
          };
          persistSnapshot({ saveLesson: true, saveKnown: kind === "word", saveKnownPhrases: kind === "phrase" });
        } else {
          persistSnapshot({ saveLesson: true });
        }
        if ((kind === "word" && state.selectedWord === key) || (kind === "phrase" && state.selectedPhrase === key)) {
          renderWordPanel();
        }
        if (isReviewPanelExpanded()) {
          renderReviewList();
        }
        elements.importStatus.textContent = `${t("aiExplainedLabel", "AI explained")} ${target.original}`;
      })
      .catch((error) => {
        logClient("Auto AI explain failed", error?.message || String(error));
        elements.importStatus.textContent = error?.message || t("aiExplainFailedLabel", "AI Explain failed");
        if (isCurrentSelection && elements.aiExplainBtn) {
          showMessage(`${plugin.i18n.aiExplainFailedLabel}: ${error?.message || plugin.i18n.unknownErrorLabel}`);
        }
      })
      .finally(() => {
        delete state.autoExplainInFlight[flightKey];
        if (isCurrentSelection && elements.aiExplainBtn) {
          elements.aiExplainBtn.disabled = false;
          elements.aiExplainBtn.textContent = previousButtonText || plugin.i18n.aiExplainButton;
        }
      });
  }

  function renderSettingsSummary(settings) {
    if (elements.settingsManageHint) {
      elements.settingsManageHint.textContent = t("settingsManageHint", "AI and flashcard configuration is managed in plugin settings.");
    }
  }

  function localizeStaticText() {
    const textMap = {
      libraryTitle: t("libraryTitle", "Learning Library"),
      libraryCopy: t("libraryCopy", "Import materials here, then open one to start reading."),
      knownCountLabel: t("statusKnown", "Known"),
      learningCountLabel: t("statusLearning", "Learning"),
      newCountLabel: t("statusNew", "New"),
      lessonInputTitle: t("lessonInputTitle", "Lesson Input"),
      loadSampleBtn: t("loadSample", "Load Sample"),
      lessonTitleLabel: t("lessonTitleLabel", "Title"),
      lessonFileLabel: t("importFileLabel", "Import File"),
      lessonTextLabel: t("lessonTextLabel", "Text"),
      renderLessonBtn: t("saveToLibraryLabel", "Save To Library"),
      clearLessonBtn: t("clearText", "Clear Text"),
      aiConfigTitle: t("aiConfigTitle", "AI & Flashcard Settings"),
      settingsManageHint: t("settingsManageHint", "AI and flashcard configuration is managed in plugin settings."),
      resetProgressBtn: t("resetProgress", "Reset Progress"),
      backToLibraryBtn: t("backToLibraryLabel", "Back To Library"),
      readerEmpty: t("readerEmpty", "After you add text, words become clickable so you can label and review them."),
      prevSentenceBtn: t("prevPage", "Previous Page"),
      nextSentenceBtn: t("nextPage", "Next Page"),
      wordPanelTitle: t("wordPanelTitle", "Word Panel"),
      wordEmpty: t("wordEmpty", "Click a word or select a phrase in the reader first."),
      togglePhraseModeBtn: state.phraseSelectionMode ? t("phraseModeOnLabel", "Phrase Mode On") : t("phraseModeOffLabel", "Phrase Mode"),
      addPhraseBtn: t("addPhraseLabel", "Add Phrase"),
      wordMeaningLabel: t("wordMeaningLabel", "Chinese Meaning"),
      aiExplainBtn: t("aiExplainButton", "AI Explain"),
      wordAnalysisLabel: t("wordAnalysisLabel", "Analysis"),
      wordContextLabel: t("wordContextLabel", "Latest Context"),
      reviewQueueTitle: t("reviewQueueTitle", "Review Queue & More"),
      reviewQueueInnerTitle: t("reviewQueueInnerTitle", "Review Queue"),
      reviewQueueCopy: t("reviewQueueCopy", "Expand to show more options."),
      exportCardsBtn: t("exportFlashcards", "Export Flashcards"),
      shuffleReviewBtn: t("shuffleLabel", "Shuffle"),
      reviewEmpty: t("reviewEmpty", "No review words yet. Mark a few words as new or learning."),
      courseLibraryTitle: t("courseLibraryTitle", "Course Library"),
      courseTitleHeader: t("courseTitleHeader", "Course"),
      courseCategoryHeader: t("courseCategoryHeader", "Category"),
      courseStatusHeader: t("courseStatusHeader", "Status"),
      courseNewHeader: t("statusNew", "New"),
      courseLearningHeader: t("statusLearning", "Learning"),
      courseKnownHeader: t("statusKnown", "Known"),
      courseUpdatedHeader: t("courseUpdatedHeader", "Updated"),
      courseActionHeader: t("courseActionHeader", "Open"),
      courseLibraryEmpty: t("courseLibraryEmpty", "No saved courses yet."),
      aiLogPathNote: t("aiLogPathLabel", "AI debug log path"),
    };

    Object.entries(textMap).forEach(([id, value]) => {
      const node = root.getElementById(id);
      if (node) {
        node.textContent = value;
      }
    });

    const placeholders = {
      lessonTitle: t("lessonTitlePlaceholder", "Example: A Short Story About Language"),
      lessonText: t("lessonTextPlaceholder", "Paste an article, transcript, or subtitle text"),
      wordMeaning: t("wordMeaningPlaceholder", "Chinese meaning or your own notes"),
      wordAnalysis: t("wordAnalysisPlaceholder", "Part of speech, nuance, usage, memory hooks"),
    };

    Object.entries(placeholders).forEach(([id, value]) => {
      const node = root.getElementById(id);
      if (node) {
        node.placeholder = value;
      }
    });

    if (elements.importStatus) {
      elements.importStatus.textContent = t("importSupportHint", "Supports .txt, .srt, and .epub");
    }

    if (elements.aiLogPathNote) {
      elements.aiLogPathNote.textContent = `${t("aiLogPathLabel", "AI debug log path")}: ${formatDisplayLogPath(plugin.getAiLogFilePath())}`;
    }

    root.querySelectorAll(".status-button").forEach((button) => {
      if (button.dataset.status === "new") {
        button.textContent = t("markNew", "Mark New");
      } else if (button.dataset.status === "learning") {
        button.textContent = t("markLearning", "Mark Learning");
      } else if (button.dataset.status === "known") {
        button.textContent = t("markKnown", "Mark Known");
      }
    });
  }

  async function init() {
    const savedState = await plugin.getLessonState();
    const knownPayload = await plugin.getKnownWords();
    const knownPhrasePayload = await plugin.getKnownPhrases();
    let coursePayload = await plugin.getCourseLibrary();
    const settings = await plugin.getSettings();
    await refreshFlashcardRecords();

    const legacyCourseId = savedState.lessonText
      ? makeCourseId(savedState.lessonTitle || "", savedState.lessonText || "")
      : "";
    const hasLegacyLesson = Boolean(savedState.lessonText && savedState.lessonText.trim());
    const legacyAlreadyStored = legacyCourseId
      ? (coursePayload.courses || []).some((item) => item?.id === legacyCourseId)
      : false;
    if (hasLegacyLesson && !legacyAlreadyStored) {
      const legacyCounts = getCountsForStores(savedState.words || {}, savedState.phrases || {});
      const legacyStudyStatus = savedState.currentPageIndex > 0 || legacyCounts.learning > 0
        ? "in-progress"
        : "to-study";
      coursePayload = await plugin.upsertCourseSnapshot({
        id: legacyCourseId,
        title: singleLineText(savedState.lessonTitle || "", t("untitledCourseLabel", "Untitled Course")),
        content: savedState.lessonText || "",
        words: savedState.words || {},
        phrases: savedState.phrases || {},
        currentPageIndex: Number(savedState.currentPageIndex || 0),
        reviewShuffleSeed: Number(savedState.reviewShuffleSeed || 0),
        updatedAt: new Date().toISOString(),
        lastReadAt: new Date().toISOString(),
        lessonLength: countWords(savedState.lessonText || ""),
        counts: legacyCounts,
        sourceTitle: savedState.sourceTitle || savedState.lessonTitle || "",
        sourceAuthor: savedState.sourceAuthor || "",
        category: "",
        studyStatus: legacyStudyStatus,
      });
    }

    state.currentView = savedState.currentView || (savedState.lessonText ? "reader" : "library");
    state.knownWords = knownPayload.words || {};
    state.knownPhrases = knownPhrasePayload.phrases || {};
    state.courseLibrary = coursePayload.courses || [];
    state.selectedWord = null;
    state.selectedPhrase = null;
    state.phraseDraft = null;
    state.activeCourseId = savedState.activeCourseId || legacyCourseId || "";
    const activeCourse = state.activeCourseId
      ? state.courseLibrary.find((item) => item.id === state.activeCourseId)
      : null;
    state.lessonTitle = activeCourse?.title || savedState.lessonTitle || "";
    state.lessonText = activeCourse?.content || savedState.lessonText || "";
    state.sourceTitle = activeCourse?.sourceTitle || savedState.sourceTitle || state.lessonTitle || "";
    state.sourceAuthor = activeCourse?.sourceAuthor || savedState.sourceAuthor || "";
    state.words = activeCourse?.words || savedState.words || {};
    state.phrases = activeCourse?.phrases || savedState.phrases || {};
    state.currentPageIndex = Number(activeCourse?.currentPageIndex ?? savedState.currentPageIndex ?? 0);
    state.reviewShuffleSeed = Number(activeCourse?.reviewShuffleSeed ?? savedState.reviewShuffleSeed ?? 0);
    if (!state.lessonText) {
      state.currentView = "library";
    }
    state.pageLayoutKey = "";
    state.pages = [];
    state.pagePrepVersion += 1;
    invalidatePhraseHighlightCache();

    mergeWords(state.words, state.knownWords);
    mergeWords(state.phrases, state.knownPhrases);
    normalizeKnownStores();

    localizeStaticText();
    renderSettingsSummary(settings);
    elements.lessonTitle.value = state.lessonTitle;
    elements.lessonText.value = state.lessonText;
    elements.importCurrentDocBtn.textContent = plugin.i18n.importCurrentDoc;
    elements.addLearningToFlashcardsBtn.textContent = plugin.i18n.addLearningToFlashcards;
    elements.openSettingsBtn.textContent = plugin.i18n.openLinKSettings;
    if (elements.readerOpenSettingsBtn) {
      elements.readerOpenSettingsBtn.textContent = plugin.i18n.openLinKSettings;
    }
    renderView();
    renderAll();
    renderCourseLibrary();
    logClient("Client initialized");
    await refreshAiLogs();
    elements.importStatus.textContent =
      `${t("importSupportHint", "Supports .txt, .srt, and .epub")}. ${t("knownWordDbConnected", "Known-word DB connected.")}`;

    const pendingLesson = plugin.consumePendingLesson?.();
    if (pendingLesson?.text) {
      await setLessonContent(pendingLesson.title, pendingLesson.text, {
        sourceTitle: pendingLesson.sourceTitle || pendingLesson.title || "",
        sourceAuthor: pendingLesson.sourceAuthor || "",
      });
      await switchView("reader");
      elements.importStatus.textContent = `${t("importedDocumentLabel", "Imported document")}: ${pendingLesson.title}`;
    }

    const pendingLearningFocus = plugin.consumePendingLearningDockFocus?.();
    if (pendingLearningFocus?.key) {
      await focusLearningItem(pendingLearningFocus);
    }
    plugin.scheduleLearningDockRefresh?.();
  }

  if (typeof ResizeObserver !== "undefined" && elements.pageShell) {
    const resizeObserver = new ResizeObserver(() => {
      if (!isReaderViewActive()) {
        return;
      }
      if (resizeRenderTimer) {
        clearTimeout(resizeRenderTimer);
      }
      state.pageLayoutKey = "";
      state.pagePrepVersion += 1;
      resizeRenderTimer = setTimeout(() => {
        resizeRenderTimer = null;
        if (isReaderRenderable()) {
          renderReader();
        }
      }, 120);
    });
    resizeObserver.observe(elements.pageShell);
    cleanupCallbacks.push(() => {
      if (resizeRenderTimer) {
        clearTimeout(resizeRenderTimer);
        resizeRenderTimer = null;
      }
      resizeObserver.disconnect();
    });
  }

  on(elements.renderLessonBtn, "click", async () => {
    await setLessonContent(elements.lessonTitle.value, elements.lessonText.value, {
      sourceTitle: elements.lessonTitle.value,
      sourceAuthor: "",
    });
  });

  on(elements.importCurrentDocBtn, "click", async () => {
    try {
      await importCurrentDoc();
    } catch (error) {
      elements.importStatus.textContent = error.message || t("importCurrentDocFailed", "Failed to import current document");
    }
  });

  on(elements.openSettingsBtn, "click", async () => {
    await plugin.openSettingsDialog();
  });

  on(elements.readerOpenSettingsBtn, "click", async () => {
    await plugin.openSettingsDialog();
  });

  on(elements.backToLibraryBtn, "click", async () => {
    await switchView("library");
  });

  on(elements.clearLessonBtn, "click", async () => {
    elements.lessonTitle.value = "";
    elements.lessonText.value = "";
    elements.lessonFile.value = "";
    elements.importStatus.textContent = t("importSupportHint", "Supports .txt, .srt, and .epub");
  });

  on(elements.loadSampleBtn, "click", async () => {
    await setLessonContent(SAMPLE_LESSON.title, SAMPLE_LESSON.text, {
      sourceTitle: SAMPLE_LESSON.title,
      sourceAuthor: "",
    });
    await switchView("library");
    elements.importStatus.textContent = t("sampleLessonLoaded", "Sample lesson loaded");
  });

  on(elements.lessonFile, "change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      elements.importStatus.textContent = `${t("importingLabel", "Importing")} ${file.name}...`;
      if (file.name.toLowerCase().endsWith(".epub")) {
        const lesson = await parseEpub(file);
        await setLessonContent(lesson.title, lesson.text, {
          sourceTitle: lesson.sourceTitle || lesson.title || "",
          sourceAuthor: lesson.sourceAuthor || "",
        });
      } else {
        const rawText = await file.text();
        const lessonText = file.name.toLowerCase().endsWith(".srt") ? parseSrt(rawText) : rawText;
        const title = file.name.replace(/\.[^.]+$/, "");
        await setLessonContent(title, lessonText, {
          sourceTitle: title,
          sourceAuthor: "",
        });
      }
      await switchView("library");
      elements.importStatus.textContent = `${file.name} ${t("importedShortLabel", "imported")}`;
    } catch (error) {
      elements.importStatus.textContent = error.message || t("importFailed", "Import failed");
    }
  });

  on(elements.courseLibraryBody, "click", async (event) => {
    const button = event.target?.closest?.("[data-open-course]");
    if (!button) {
      return;
    }
    await openCourseFromLibrary(button.dataset.openCourse);
  });

  on(elements.readerContent, "mouseup", () => {
    setTimeout(() => {
      handleReaderSelection();
    }, 0);
  });

  on(elements.readerContent, "click", (event) => {
    if (state.phraseSelectionMode) {
      return;
    }
    const target = event.target?.closest?.(".inline-word");
    if (!target || !elements.readerContent.contains(target)) {
      return;
    }
    if (target.dataset.phrase) {
      const phraseKey = target.dataset.phrase;
      const phraseContext = target.dataset.context || "";
      if (state.phrases[phraseKey] && phraseContext && !state.phrases[phraseKey].context) {
        state.phrases[phraseKey].context = getPhraseContext(phraseContext, state.phrases[phraseKey].original || target.textContent || "");
        persistSnapshot({ saveLesson: true, saveKnownPhrases: state.phrases[phraseKey].status === "known" });
      }
      state.selectedWord = null;
      state.selectedPhrase = phraseKey;
      state.phraseDraft = null;
      updateReaderSelectionClasses();
      renderWordPanel();
      return;
    }
    if (target.dataset.word) {
      const key = target.dataset.word;
      const original = target.dataset.original || target.textContent || key;
      const sentenceContext = getSentenceContextFromTokenIndex(
        target.dataset.context || "",
        Number(target.dataset.tokenIndex || 0),
      );
      getWordEntry(original, sentenceContext);
      selectWord(key);
      updateReaderSelectionClasses();
      renderWordPanel();
    }
  });

  if (elements.reviewPanel) {
    on(elements.reviewPanel, "toggle", () => {
      if (elements.reviewPanel.open) {
        renderReviewList();
      }
    });
  }

  on(globalThis, "keydown", async (event) => {
    if (isEditableEventTarget(event)) {
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (state.currentPageIndex > 0) {
        await goToPage(state.currentPageIndex - 1);
      }
      return;
    }
    if (event.key === "PageUp" || (event.key === " " && event.shiftKey)) {
      event.preventDefault();
      if (state.currentPageIndex > 0) {
        await goToPage(state.currentPageIndex - 1);
      }
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      if (state.currentPageIndex < state.pages.length) {
        await goToPage(state.currentPageIndex + 1);
      }
      return;
    }
    if (event.key === "PageDown" || event.key === " ") {
      event.preventDefault();
      if (state.currentPageIndex < state.pages.length) {
        await goToPage(state.currentPageIndex + 1);
      }
    }
  });

  on(elements.wordMeaning, "input", async (event) => {
    const selected = getSelectedItem();
    if (!selected) {
      return;
    }
    if (selected.kind === "phrase" && selected.isDraft) {
      state.phraseDraft.meaning = event.target.value;
      return;
    }
    const store = selected.kind === "phrase" ? state.phrases : state.words;
    const knownStore = selected.kind === "phrase" ? state.knownPhrases : state.knownWords;
    store[selected.key].meaning = event.target.value;
    if (store[selected.key].status === "known") {
      knownStore[selected.key] = {
        original: store[selected.key].original,
        status: "known",
        meaning: store[selected.key].meaning || "",
        analysis: store[selected.key].analysis || "",
        context: store[selected.key].context || "",
        reviewAddedAt: store[selected.key].reviewAddedAt || 0,
        ...(selected.kind === "phrase" ? { matchTokens: store[selected.key].matchTokens || [] } : {}),
      };
      persistSnapshot({ saveLesson: true, saveKnown: selected.kind === "word", saveKnownPhrases: selected.kind === "phrase" });
    } else {
      persistSnapshot({ saveLesson: true });
    }
    if (isReviewPanelExpanded() && store[selected.key].status === "learning") {
      renderReviewList();
    }
  });

  on(elements.togglePhraseModeBtn, "click", () => {
    state.phraseSelectionMode = !state.phraseSelectionMode;
    if (!state.phraseSelectionMode) {
      state.phraseDraft = null;
      state.selectedPhrase = null;
    }
    updatePhraseModeUI();
    renderWordPanel();
  });

  on(elements.wordAnalysis, "input", async (event) => {
    const selected = getSelectedItem();
    if (!selected) {
      return;
    }
    if (selected.kind === "phrase" && selected.isDraft) {
      state.phraseDraft.analysis = event.target.value;
      return;
    }
    const store = selected.kind === "phrase" ? state.phrases : state.words;
    const knownStore = selected.kind === "phrase" ? state.knownPhrases : state.knownWords;
    store[selected.key].analysis = event.target.value;
    if (store[selected.key].status === "known") {
      knownStore[selected.key] = {
        original: store[selected.key].original,
        status: "known",
        meaning: store[selected.key].meaning || "",
        analysis: store[selected.key].analysis || "",
        context: store[selected.key].context || "",
        reviewAddedAt: store[selected.key].reviewAddedAt || 0,
        ...(selected.kind === "phrase" ? { matchTokens: store[selected.key].matchTokens || [] } : {}),
      };
      persistSnapshot({ saveLesson: true, saveKnown: selected.kind === "word", saveKnownPhrases: selected.kind === "phrase" });
    } else {
      persistSnapshot({ saveLesson: true });
    }
    if (isReviewPanelExpanded() && store[selected.key].status === "learning") {
      renderReviewList();
    }
  });

  on(elements.aiExplainBtn, "click", async () => {
    const selected = getSelectedItem();
    if (!selected) {
      logClient("AI click ignored", "no selected item");
      return;
    }

    const previousText = elements.aiExplainBtn.textContent;
    elements.aiExplainBtn.disabled = true;
    elements.aiExplainBtn.textContent = plugin.i18n.aiThinkingLabel;
    logClient("AI Explain clicked", `item=${selected.key}`);

    try {
      const result = await requestAiExplanation(selected);
      if (selected.kind === "phrase" && selected.isDraft) {
        state.phraseDraft.meaning = result.chinese_meaning || state.phraseDraft.meaning || "";
        state.phraseDraft.analysis = result.analysis || state.phraseDraft.analysis || "";
      } else {
        const store = selected.kind === "phrase" ? state.phrases : state.words;
        store[selected.key].meaning = result.chinese_meaning || store[selected.key].meaning || "";
        store[selected.key].analysis = result.analysis || store[selected.key].analysis || "";
      }
      elements.wordMeaning.value = result.chinese_meaning || "";
      elements.wordAnalysis.value = result.analysis || "";
      saveSelectedWordDetails();
      if (isReviewPanelExpanded()) {
        renderReviewList();
      }
      if (selected.kind === "phrase" && selected.isDraft) {
        // Drafts stay in memory until the user explicitly adds the phrase.
      } else if ((selected.kind === "phrase" ? state.phrases[selected.key]?.status : state.words[selected.key]?.status) === "known") {
        await persistSnapshot({ saveLesson: true, saveKnown: selected.kind === "word", saveKnownPhrases: selected.kind === "phrase" });
      } else {
        await persistSnapshot({ saveLesson: true });
      }
      elements.importStatus.textContent = `${t("aiExplainedLabel", "AI explained")} ${selected.entry.original}`;
      logClient("AI explain succeeded", `item=${selected.key}`);
      await refreshAiLogs();
    } catch (error) {
      const message = error.message || plugin.i18n.aiExplainFailedLabel;
      elements.importStatus.textContent = message;
      logClient("AI explain failed", message);
      await refreshAiLogs();
      showMessage(`${plugin.i18n.aiExplainFailedLabel}: ${message}`);
    } finally {
      elements.aiExplainBtn.disabled = false;
      elements.aiExplainBtn.textContent = previousText;
    }
  });

  root.querySelectorAll(".status-button").forEach((button) => {
    on(button, "click", async () => {
      const selected = getSelectedItem();
      if (!selected || selected.isDraft) {
        return;
      }
      const store = selected.kind === "phrase" ? state.phrases : state.words;
      const knownStore = selected.kind === "phrase" ? state.knownPhrases : state.knownWords;
      const key = selected.key;
      const previousStatus = store[key]?.status;
      applyItemStatus(store, knownStore, key, button.dataset.status, selected.kind);
      persistSnapshot({ saveLesson: true, saveKnown: selected.kind === "word", saveKnownPhrases: selected.kind === "phrase" });
      refreshVisibleState(selected.kind === "phrase"
        ? { forceReader: true }
        : { kind: "word", key });
      renderWordPanel();
      renderStats();
      if (isReviewPanelExpanded()) {
        renderReviewList();
      }
      if (button.dataset.status === "learning" && previousStatus !== "learning") {
        queueAutoAiExplain(selected.kind, key);
      }
    });
  });

  on(elements.addPhraseBtn, "click", async () => {
    if (!state.phraseDraft) {
      return;
    }
    const phraseKey = state.phraseDraft.key;
    const entry = ensurePhraseEntryFromDraft(state.phraseDraft, "learning");
    state.selectedPhrase = state.phraseDraft.key;
    state.phraseDraft = null;
    persistSnapshot({ saveLesson: true });
    refreshVisibleState({ forceReader: true });
    renderWordPanel();
    renderStats();
    if (isReviewPanelExpanded()) {
      renderReviewList();
    }
    elements.importStatus.textContent = `${t("phraseAddedLabel", "Phrase added")} ${entry.original}`;
    queueAutoAiExplain("phrase", phraseKey);
  });

  on(elements.shuffleReviewBtn, "click", async () => {
    state.reviewShuffleSeed = Date.now();
    persistSnapshot({ saveLesson: true });
    if (isReviewPanelExpanded()) {
      renderReviewList();
    }
  });

  on(elements.addLearningToFlashcardsBtn, "click", async () => {
    const originalText = elements.addLearningToFlashcardsBtn.textContent;
    elements.addLearningToFlashcardsBtn.disabled = true;
    elements.addLearningToFlashcardsBtn.textContent = plugin.i18n.addingToFlashcards;

    try {
      const result = await plugin.addLearningWordsToFlashcards(getLearningWords());
      state.flashcardRecords = result.store?.records || state.flashcardRecords;
      if (!result.created && !result.skipped) {
        elements.importStatus.textContent = plugin.i18n.noLearningWords;
      } else {
        const statusParts = [
          `${plugin.i18n.flashcardCreatedLabel}: ${result.created}`,
          `${plugin.i18n.flashcardSkippedLabel}: ${result.skipped}`,
        ];
        if (result.flashcardsAdded) {
          statusParts.push(`${plugin.i18n.flashcardActivatedLabel}: ${result.flashcardsAdded}`);
        }
        if (result.flashcardsActivationFailed) {
          statusParts.push(`${plugin.i18n.flashcardDocOnlyLabel}: ${result.flashcardsActivationFailed}`);
        }
        if (result.store?.docPath) {
          statusParts.push(`${plugin.i18n.flashcardTargetLabel}: ${result.store.docPath}`);
        }
        elements.importStatus.textContent = statusParts.join(" | ");
      }
      renderReviewList();
      await refreshAiLogs();
    } catch (error) {
      elements.importStatus.textContent = error.message || plugin.i18n.flashcardAddFailed;
    } finally {
      elements.addLearningToFlashcardsBtn.disabled = false;
      elements.addLearningToFlashcardsBtn.textContent = originalText;
    }
  });

  on(elements.exportCardsBtn, "click", () => {
    exportFlashcards();
  });

  on(elements.resetProgressBtn, "click", async () => {
    state.words = { ...state.knownWords };
    state.phrases = { ...state.knownPhrases };
    state.selectedWord = null;
    state.selectedPhrase = null;
    state.phraseDraft = null;
    await persistSnapshot({ saveLesson: true });
    renderAll();
  });

  on(elements.prevSentenceBtn, "click", async () => {
    if (state.currentPageIndex === 0) {
      return;
    }
    await goToPage(state.currentPageIndex - 1);
  });

  on(elements.nextSentenceBtn, "click", async () => {
    if (state.currentPageIndex >= state.pages.length) {
      return;
    }
    await goToPage(state.currentPageIndex + 1);
  });

  init().catch((error) => {
    console.error(`[${BRAND_NAME}] init failed`, error);
    elements.importStatus.textContent = `${t("initFailedLabel", "Init failed")}: ${error.message || t("unknownErrorLabel", "unknown error")}`;
  });

  plugin.activeApp = {
    applyExternalLesson: async (lesson) => {
      await setLessonContent(lesson.title, lesson.text, {
        sourceTitle: lesson.sourceTitle || lesson.title || "",
        sourceAuthor: lesson.sourceAuthor || "",
      });
      await switchView("reader");
      elements.importStatus.textContent = `${t("importedDocumentLabel", "Imported document")}: ${lesson.title}`;
    },
    exportLearningToFlashcards: async () => {
      const result = await plugin.addLearningWordsToFlashcards(getLearningWords());
      state.flashcardRecords = result.store?.records || state.flashcardRecords;
      renderReviewList();
      plugin.scheduleLearningDockRefresh?.();
      return result;
    },
    syncSettings: async (settings) => {
      renderSettingsSummary(settings);
    },
    getLearningDockData: () => getLearningDockData(),
    focusLearningItem: async (payload) => {
      await focusLearningItem(payload);
    },
  };

  return () => {
    if (plugin.activeApp?.applyExternalLesson) {
      plugin.activeApp = null;
    }
    cleanupCallbacks.forEach((cleanup) => cleanup());
  };
}

module.exports = LinKPlugin;
