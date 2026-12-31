# EduDoc AI

Makes a question paper, its answer key and a lecture plan from a teacher's own notes.

**Live: https://harsh1prajapati.github.io/edudoc-ai/** (try the example notes, no files needed)

![A question paper made from notes on operating systems, with one question chosen and its lines marked in the notes](screenshot.png)

Setting a paper takes a teacher hours: every unit has to be asked, the marks must add up, last year's questions should not come back, and the answer key has to be written as well. General chatbots do it fast, but they may ask things that were never taught and answer from anywhere.

EduDoc asks only what is in the notes. It

- reads PDF, Word, PowerPoint (with the speaker notes) and text files, and scanned pages too
- finds the topics, and writes questions from definitions, lists, comparisons, examples and problems in the notes
- sets a paper for the chosen pattern, balanced over units and Bloom levels
- shows the lines behind each question, and builds the answer key from them, with marks and page numbers
- compares every question with old papers, and finds repeats in other words: "BFS" is "breadth first search"
- lets the teacher swap, reword, move, remove or write questions, and make sets B, C and D
- spreads the topics over the lectures of a term, without holidays
- saves the paper, the key and the plan as Word files

The notes are read in the browser and are not uploaded. The work is kept on the device.

## The AI in it

There is no chatbot inside. Two small models do the work, on the device:

- **A topic finder**, trained for this project. It is a logistic regression over 16 signals, such as "in a heading", "explained by the notes" or "rare in other texts". It learned from 161 chapters of open textbooks, whose glossaries say what the right topics are.
- **Word vectors**, 3.8 MB, to see when two questions mean the same.

How many of a chapter's top picks are in the book's own glossary, on a book that was not in the training:

| Book | Most frequent words | Frequent here, rare elsewhere | EduDoc |
| --- | --- | --- | --- |
| Physics | 11% | 18% | **46%** |
| Introduction to Business | 13% | 13% | **47%** |
| Statistics | 16% | 13% | **37%** |

For each chapter the number of picks is the number of terms in its glossary. Many picks outside the glossary are fair topics too, but they are counted as wrong here.

The questions follow the wording of exam papers. The answers are sentences from the notes, never new text.

## How it works

1. `src/core/read.ts` turns a file into headings and paragraphs, and `outline.ts` into units and sections.
2. `terms.ts` finds the topics. `facts.ts` looks up what the notes say about each one.
3. `questions.ts` writes all possible questions with their marks, Bloom level and answer lines.
4. `paper.ts` fills the pattern, longest questions first. Each choice weighs the unit, the level, repeats and old papers. The same file checks the finished paper.
5. `plan.ts` makes the lecture plan and `word.ts` the Word files.

## Run it

Needs Node.js 24 or newer.

```
npm install
npm run dev
```

`npm test` runs the tests. To train the topic finder again, put the sources of the three books ([physics](https://github.com/openstax/osbooks-physics), [business](https://github.com/openstax/osbooks-introduction-business), [statistics](https://github.com/openstax/osbooks-statistics)) into one folder:

```
node model/books.ts <folder>
pip install -r model/requirements.txt
python model/train.py
```

## Limits

- Notes in English with full sentences work best. Headings with a few loose words give few questions.
- Short notes give a short paper. EduDoc says how many questions are missing, and does not invent them.
- Drawings, tables and formulas in the notes are not read.
- A teacher should read the paper and the key before they are used.

## Sources

Word vectors: [minishlab/potion-base-8M](https://huggingface.co/minishlab/potion-base-8M), MIT licence. Training text: Physics, Introduction to Business and Statistics by [OpenStax](https://openstax.org), CC BY 4.0. Scanned pages are read by [Tesseract.js](https://github.com/naptha/tesseract.js), which is downloaded the first time it is needed.
