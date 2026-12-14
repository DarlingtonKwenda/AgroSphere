function cellText(value) {
  return String(value ?? '').trim();
}

function headerKey(value) {
  return cellText(value).toLowerCase().replace(/[_/]+/g, ' ').replace(/\s+/g, ' ');
}

const QUESTION_HEADERS = new Set(['question', 'questions', 'prompt', 'item', 'survey question']);
const OPTION_HEADERS = new Set(['choices', 'choice', 'options', 'option', 'answers', 'answer']);
const SURVEY_HEADERS = new Set(['survey', 'survey name', 'survey title', 'title']);
const META_HEADERS = new Set(['question type', 'type', 'required', 'mandatory']);

function isOptionHeader(key) {
  if (OPTION_HEADERS.has(key)) return true;
  return /^(option|choice|answer)\s*\d+$/.test(key);
}

function mergeChoices(first = [], second = []) {
  const choices = [];
  for (const part of [...first, ...second]) {
    if (!part) continue;
    if (!choices.some((item) => item.toLowerCase() === part.toLowerCase())) choices.push(part);
  }
  return choices;
}

function splitChoices(value) {
  return cellText(value).split(/[,;|]/).map((part) => part.trim()).filter(Boolean);
}

function questionFromText(text, choicesText) {
  const line = cellText(text);
  if (!line) return null;
  const choices = splitChoices(choicesText);
  const splitAt = line.indexOf(':');
  if (!choices.length && splitAt > 0) {
    const label = line.slice(0, splitAt).trim();
    const options = splitChoices(line.slice(splitAt + 1));
    if (label) return { label, options };
  }
  return { label: line, options: choices };
}

export function parseSurveySheet(rows, fallbackTitle) {
  const grid = (Array.isArray(rows) ? rows : [])
    .map((row) => (Array.isArray(row) ? row : [row]))
    .filter((row) => row.some((cell) => cellText(cell)));
  if (!grid.length) return [];

  const header = grid[0].map(headerKey);
  const questionCol = header.findIndex((cell) => QUESTION_HEADERS.has(cell));
  const surveyCol = header.findIndex((cell) => SURVEY_HEADERS.has(cell));
  const hasHeader = questionCol !== -1;
  const body = hasHeader ? grid.slice(1) : grid;
  const groups = new Map();

  const add = (title, question) => {
    if (!question?.label || /^import note\b/i.test(question.label)) return;
    const name = cellText(title) || cellText(fallbackTitle) || 'Survey';
    if (!groups.has(name)) groups.set(name, []);
    const list = groups.get(name);
    if (!list.some((item) => item.label.toLowerCase() === question.label.toLowerCase())) {
      list.push({ label: question.label, options: question.options || [] });
    }
  };

  const choicesFromCells = (row, skip) => {
    const choices = [];
    row.forEach((cell, index) => {
      if (skip.has(index)) return;
      for (const part of splitChoices(cell)) {
        if (!choices.some((item) => item.toLowerCase() === part.toLowerCase())) choices.push(part);
      }
    });
    return choices;
  };

  const optionCols = header.map((cell, index) => (isOptionHeader(cell) ? index : -1)).filter((index) => index >= 0);
  const metaCols = header.map((cell, index) => (META_HEADERS.has(cell) ? index : -1)).filter((index) => index >= 0);

  for (const row of body) {
    if (hasHeader) {
      const skip = new Set([questionCol, surveyCol, ...metaCols].filter((index) => index >= 0));
      const question = questionFromText(row[questionCol], '');
      if (question) {
        const fromColumns = optionCols.length
          ? choicesFromCells(row, new Set(header.map((_, index) => index).filter((index) => !optionCols.includes(index))))
          : choicesFromCells(row, skip);
        question.options = mergeChoices(question.options, fromColumns);
      }
      add(surveyCol === -1 ? fallbackTitle : row[surveyCol], question);
    } else {
      const question = questionFromText(row[0], '');
      if (question) question.options = mergeChoices(question.options, choicesFromCells(row, new Set([0])));
      add(fallbackTitle, question);
    }
  }

  return [...groups.entries()]
    .map(([title, questions]) => ({ title, questions }))
    .filter((survey) => survey.questions.length);
}
