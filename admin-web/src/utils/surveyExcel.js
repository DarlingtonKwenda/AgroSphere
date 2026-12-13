function cellText(value) {
  return String(value ?? '').trim();
}

function headerKey(value) {
  return cellText(value).toLowerCase().replace(/[_/]+/g, ' ').replace(/\s+/g, ' ');
}

const QUESTION_HEADERS = new Set(['question', 'questions', 'prompt', 'item']);
const OPTION_HEADERS = new Set(['choices', 'choice', 'options', 'option', 'answers', 'answer']);
const SURVEY_HEADERS = new Set(['survey', 'survey name', 'survey title', 'title']);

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
  const optionCol = header.findIndex((cell) => OPTION_HEADERS.has(cell));
  const surveyCol = header.findIndex((cell) => SURVEY_HEADERS.has(cell));
  const hasHeader = questionCol !== -1;
  const body = hasHeader ? grid.slice(1) : grid;
  const groups = new Map();

  const add = (title, question) => {
    if (!question?.label) return;
    const name = cellText(title) || cellText(fallbackTitle) || 'Survey';
    if (!groups.has(name)) groups.set(name, []);
    const list = groups.get(name);
    if (!list.some((item) => item.label.toLowerCase() === question.label.toLowerCase())) {
      list.push({ label: question.label, options: question.options || [] });
    }
  };

  for (const row of body) {
    if (hasHeader) {
      const question = questionFromText(row[questionCol], optionCol === -1 ? '' : row[optionCol]);
      add(surveyCol === -1 ? fallbackTitle : row[surveyCol], question);
    } else {
      add(fallbackTitle, questionFromText(row[0], row[1]));
    }
  }

  return [...groups.entries()]
    .map(([title, questions]) => ({ title, questions }))
    .filter((survey) => survey.questions.length);
}
