# Lin-K

[中文版](./README_zh_CN.md)

Lin-K is a reading-based vocabulary trainer for SiYuan. It turns documents, selections, and imported files into a focused reading workspace where words can be marked, reviewed, explained by AI, and written back into SiYuan flashcard notes.

## What it does

- Open a dedicated Lin-K tab inside SiYuan
- Import content from:
  - the current SiYuan document
  - the current text selection
  - `.txt`, `.srt`, and `.epub` files
- Read paragraph by paragraph and click words to track them as `new`, `learning`, or `known`
- Keep a review queue for learning words
- Generate AI explanations for words in context
- Export flashcards as Markdown and JSON
- Write learning words into a SiYuan flashcard document
- Try to activate generated parent blocks as SiYuan flashcards when the current app version supports the internal transaction

## Main workflow

1. Open `Lin-K` from the top bar or command palette.
2. Import a document, selection, or file.
3. Click words in the reader and mark them.
4. Add notes or request an AI explanation.
5. Review learning words in the review queue.
6. Use `Add Learning To Flashcards` to write them into SiYuan.

## SiYuan integration

- Top bar menu:
  - Open Lin-K
  - Import Current Doc
  - Import Selection
  - Add Learning To Flashcards
  - Open Settings
- Editor title menu:
  - Import the current document into Lin-K
- Content menu:
  - Import the current text selection into Lin-K

## Settings

The plugin includes a settings dialog for:

- AI `Base URL`
- AI `API Key`
- AI `Model`
- AI timeout
- Flashcard document path
- Optional flashcard notebook ID

Notes:

- The AI endpoint should be a full Chat Completions or Responses URL.
- Flashcard paths should start with `/`, for example `/Lin-K/Flashcards`.
- If the API key is empty, AI explanation is effectively disabled.

## Flashcards

When exporting learning words to SiYuan:

- the parent block contains the word and its bound sentence
- the child block contains the Chinese meaning and AI analysis

The plugin also performs a best-effort flashcard activation step through an internal transaction. If that step is not supported by the current SiYuan version, the flashcard note document is still created and preserved.

## Storage

Plugin data is stored with SiYuan plugin storage APIs and includes:

- lesson state
- known words
- plugin settings
- AI logs
- flashcard records

## Current limitations

- `Open Flashcard` currently relies on block jump handling in the running SiYuan environment.
- AI requests depend on the configured relay or provider being reachable from the current app environment.
- EPUB parsing loads `JSZip` from a CDN on first use.

## Version

This package is a built plugin package intended to run directly inside SiYuan.
