import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload } from 'lucide-react';
import { api } from '../api';
import { parseSurveySheet } from '../utils/surveyExcel';

const SCHEMAS = {
  consolidated: {
    label: 'Consolidated Database (Farmers + Buying/Inputs + Wards)',
    fields: [
      { key: 'farmer_code', label: 'Grower / Farmer Code (G/N)', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'province', label: 'Province', guesses: ['province'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'ward', label: 'Ward', guesses: ['ward'] },
      { key: 'first_name', label: 'First Name', guesses: ['name', 'first_name', 'first name', 'firstname'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last_name', 'last name'] },
      { key: 'gender', label: 'Sex / Gender', guesses: ['sex', 'gender'] },
      { key: 'date_of_birth', label: 'Date of birth', guesses: ['date of birth', 'date_of_birth', 'dob', 'd.o.b', 'd.o.b.', 'birth date', 'birthdate', 'birthday', 'date born', 'year of birth'] },
      { key: 'farmer_type', label: 'Farmer type', guesses: ['farmer type', 'farmer_type', 'grower type'] },
      { key: 'certifications', label: 'Certifications', guesses: ['certifications', 'certification', 'certificates', 'certificate'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'cell_number', label: 'Cell Number', guesses: ['cell number', 'cell', 'phone', 'mobile'] },
      { key: 'produce_name', label: 'Crop / Product on this row', guesses: ['produce_name', 'product', 'crop', 'crop name', 'produce', 'input_name', 'input item', 'variety'] },
      { key: 'quantity', label: 'Quantity (kg / units)', guesses: ['quantity', 'qty', 'weight_kg', 'weight'] },
      { key: 'value', label: 'Value ($)', guesses: ['value', 'total_payment', 'total', 'amount'] },
      { key: 'hectares', label: 'Hectarages', guesses: ['hectarages', 'hectares', 'area', 'ha'] },
      { key: 'remarks', label: 'Remarks / Garden / Group', guesses: ['remarks', 'notes', 'garden'] },
    ],
    sample: [
      { 'G/N': 'AMW1-0001', Province: 'Masvingo', District: 'Mwenezi', Ward: 1, Name: 'Peter', Surname: 'Washaya', Sex: 'Male', 'Date of Birth': '1984-06-12', 'Farmer Type': 'Organic', Certifications: 'EU Organic', 'National ID': '63-989578-N-77', 'Cell Number': '0776501399', Crop: 'Chilli', Quantity: 120, Value: 240, Hectarages: 0.1, Remarks: 'Masogwe Garden IRRB' },
      { 'G/N': 'AMW1-0002', Province: 'Masvingo', District: 'Mwenezi', Ward: 1, Name: 'Rudo', Surname: 'Moyo', Sex: 'Female', 'Date of Birth': '1992-01-30', 'Farmer Type': 'Both', Certifications: 'FairTrade, FairWild', 'National ID': '63-111111-A-77', 'Cell Number': '0772000000', Crop: 'Paprika', Quantity: 40, Value: 40, Hectarages: 0.2, Remarks: 'Same sheet, different crop' },
    ],
  },
  farmers: {
    label: 'Farmers Only (Registrations)',
    fields: [
      { key: 'farmer_code', label: 'Grower / Farmer Code (G/N)', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'first_name', label: 'First Name *', guesses: ['name', 'first_name', 'first name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last_name'] },
      { key: 'gender', label: 'Sex / Gender', guesses: ['sex', 'gender'] },
      { key: 'date_of_birth', label: 'Date of birth', guesses: ['date of birth', 'date_of_birth', 'dob', 'd.o.b', 'd.o.b.', 'birth date', 'birthdate', 'birthday', 'date born', 'year of birth'] },
      { key: 'farmer_type', label: 'Farmer type', guesses: ['farmer type', 'farmer_type', 'grower type'] },
      { key: 'certifications', label: 'Certifications', guesses: ['certifications', 'certification', 'certificates', 'certificate'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id'] },
      { key: 'cell_number', label: 'Cell Number', guesses: ['cell number', 'phone'] },
      { key: 'province', label: 'Province', guesses: ['province'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'ward', label: 'Ward', guesses: ['ward'] },
      { key: 'hectares', label: 'Hectarages', guesses: ['hectarages', 'hectares', 'area'] },
      { key: 'remarks', label: 'Remarks', guesses: ['remarks'] },
    ],
    sample: [
      { 'G/N': 'AMW1-0001', Province: 'Masvingo', District: 'Mwenezi', Ward: 1, Name: 'Peter', Surname: 'Washaya', Sex: 'Male', 'Date of Birth': '1984-06-12', 'Farmer Type': 'Organic', Certifications: 'EU Organic', 'National ID': '63-989578-N-77', 'Cell Number': '0776501399', Hectarages: 0.1, Remarks: 'Individual' },
    ],
  },
  buying: {
    label: 'Buying / Purchases Only',
    fields: [
      { key: 'farmer_code', label: 'Grower / Farmer Code *', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'farmer_name', label: 'Farmer name', guesses: ['farmer name', 'full name', 'grower name', 'attendee', 'participant'] },
      { key: 'first_name', label: 'First name', guesses: ['first name', 'firstname', 'name', 'given name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last name', 'family name'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'produce_name', label: 'Crop / Product', guesses: ['produce_name', 'product', 'crop', 'crop name', 'produce'] },
      { key: 'weight_kg', label: 'Quantity / Weight (kg) *', guesses: ['quantity', 'weight_kg', 'weight', 'kg'] },
      { key: 'price_per_kg', label: 'Price per kg ($)', guesses: ['price_per_kg', 'price', 'rate'] },
      { key: 'total_payment', label: 'Value / Total Paid ($)', guesses: ['value', 'total_payment', 'total', 'amount'] },
      { key: 'purchased_at', label: 'Purchase Date', guesses: ['purchased_at', 'date'] },
    ],
    sample: [
      { 'G/N': 'AMW1-0001', District: 'Mwenezi', Crop: 'Chilli', Quantity: 120, 'Price/kg': 2.0, Value: 240, Date: '2026-11-10' },
      { 'G/N': 'AMW1-0002', District: 'Mwenezi', Crop: 'Paprika', Quantity: 40, 'Price/kg': 1.0, Value: 40, Date: '2026-11-10' },
    ],
  },
  trainings: {
    label: 'Training',
    fields: [
      { key: 'farmer_code', label: 'Farmer code', guesses: ['g/n', 'farmer_code', 'farmer code', 'grower code', 'code'] },
      { key: 'farmer_name', label: 'Farmer name', guesses: ['farmer name', 'full name', 'grower name', 'attendee', 'participant'] },
      { key: 'first_name', label: 'First name', guesses: ['first name', 'firstname', 'name', 'given name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last name', 'family name'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'topic', label: 'Training topic *', guesses: ['topic', 'training topic', 'training name', 'training', 'programme', 'program', 'session', 'lesson', 'course', 'subject', 'module', 'title'] },
      { key: 'trainer_name', label: 'Trainer name', guesses: ['trainer_name', 'trainer', 'officer', 'facilitator'] },
      { key: 'training_date', label: 'Training date', guesses: ['training date', 'training_date', 'session date', 'date trained', 'date'] },
      { key: 'notes', label: 'Notes', guesses: ['notes', 'remarks'] },
    ],
    sample: [
      { 'Farmer code': 'KA1235', 'Farmer name': 'Dorothy Thandwa', District: 'Kadoma', Topic: 'Growing Rosella', Trainer: 'Kadoma Phone', 'Training date': '2026-12-15', Notes: 'Attended' },
    ],
  },
  activities: {
    label: 'Field work',
    fields: [
      { key: 'farmer_code', label: 'Farmer code', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'farmer_name', label: 'Farmer name', guesses: ['farmer name', 'full name', 'grower name', 'attendee', 'participant'] },
      { key: 'first_name', label: 'First name', guesses: ['first name', 'firstname', 'name', 'given name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last name', 'family name'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'activity_name', label: 'Field work *', guesses: ['activity', 'activity name', 'field work', 'work', 'task'] },
      { key: 'crop_name', label: 'Crop', guesses: ['crop', 'crop name', 'produce'] },
      { key: 'activity_date', label: 'Date', guesses: ['activity date', 'work date', 'date'] },
      { key: 'officer_name', label: 'Officer', guesses: ['officer', 'recorded by', 'trainer'] },
      { key: 'notes', label: 'Notes', guesses: ['notes', 'remarks'] },
    ],
    sample: [
      { 'Farmer code': 'KA1235', 'Farmer name': 'Dorothy Thandwa', District: 'Kadoma', 'Field work': 'Weeding', Crop: 'Rosella', Date: '2026-12-15', Officer: 'Kadoma Phone', Notes: 'North plot' },
    ],
  },
  mappings: {
    label: 'Farm maps',
    fields: [
      { key: 'farmer_code', label: 'Farmer code', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'farmer_name', label: 'Farmer name', guesses: ['farmer name', 'full name', 'grower name', 'attendee', 'participant'] },
      { key: 'first_name', label: 'First name', guesses: ['first name', 'firstname', 'name', 'given name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last name', 'family name'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'hectares', label: 'Hectares *', guesses: ['hectares', 'hectarage', 'area', 'ha', 'farm size'] },
    ],
    sample: [
      { 'Farmer code': 'KA1235', 'Farmer name': 'Dorothy Thandwa', District: 'Kadoma', Hectares: 1.2 },
    ],
  },
  contracts: {
    label: 'Contracts',
    fields: [
      { key: 'farmer_code', label: 'Farmer code', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'farmer_name', label: 'Farmer name', guesses: ['farmer name', 'full name', 'grower name', 'attendee', 'participant'] },
      { key: 'first_name', label: 'First name', guesses: ['first name', 'firstname', 'name', 'given name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last name', 'family name'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'cell_number', label: 'Phone', guesses: ['phone', 'cell', 'cell number'] },
      { key: 'province', label: 'Province', guesses: ['province'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'ward', label: 'Ward', guesses: ['ward'] },
      { key: 'officer_name', label: 'Recorded by', guesses: ['officer', 'recorded by'] },
      { key: 'signed_at', label: 'Signed date', guesses: ['signed', 'signed date', 'date signed', 'date'] },
    ],
    sample: [
      { 'Farmer code': 'KA1235', 'Farmer name': 'Dorothy Thandwa', 'National ID': '63-2378997B26', District: 'Kadoma', Ward: 'Ward 2 - Rimuka', 'Recorded by': 'Kadoma Phone', 'Signed date': '2026-12-15' },
    ],
  },
  surveys: {
    label: 'Survey answers',
    fields: [
      { key: 'farmer_code', label: 'Farmer code', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'farmer_name', label: 'Farmer name', guesses: ['farmer name', 'full name', 'grower name', 'attendee', 'participant'] },
      { key: 'first_name', label: 'First name', guesses: ['first name', 'firstname', 'name', 'given name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last name', 'family name'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'survey_title', label: 'Survey *', guesses: ['survey', 'survey title', 'survey name', 'questionnaire', 'form'] },
      { key: 'answers', label: 'Answers', guesses: ['answers', 'answer', 'response'] },
      { key: 'pest_pressure', label: 'Pests', guesses: ['pests', 'pest', 'pest pressure'] },
      { key: 'notes', label: 'Notes', guesses: ['notes', 'remarks'] },
    ],
    sample: [
      { 'Farmer code': 'KA1235', 'Farmer name': 'Dorothy Thandwa', District: 'Kadoma', Survey: 'Rosella survey', Answers: 'Are you growing rosella?: Yes', Pests: 'None', Notes: '' },
    ],
  },
  processing: {
    label: 'Processing',
    fields: [
      { key: 'step', label: 'Step *', guesses: ['step', 'stage', 'process'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'crop', label: 'Crop', guesses: ['crop', 'product', 'produce'] },
      { key: 'qty_in', label: 'Quantity in', guesses: ['qty in', 'quantity in', 'loaded', 'weight in', 'kg in'] },
      { key: 'qty_out', label: 'Quantity out', guesses: ['qty out', 'quantity out', 'weight out', 'kg out'] },
      { key: 'worked_on', label: 'Date', guesses: ['date', 'worked on'] },
      { key: 'vehicle_plate', label: 'Vehicle', guesses: ['vehicle', 'plate', 'truck'] },
      { key: 'place_from', label: 'From', guesses: ['from', 'place from', 'origin'] },
      { key: 'place_to', label: 'To', guesses: ['to', 'place to', 'destination'] },
      { key: 'recorded_by', label: 'Recorded by', guesses: ['recorded by', 'officer'] },
      { key: 'notes', label: 'Notes', guesses: ['notes', 'remarks'] },
    ],
    sample: [
      { Step: 'Loading', District: 'Kadoma', Crop: 'Rosella', 'Quantity in': 120, Date: '2026-12-15', Vehicle: 'AEX 1234', From: 'Ward 2', To: 'Kadoma', 'Recorded by': 'Kadoma Phone', Notes: '' },
    ],
  },
  inputs: {
    label: 'Input Supplies Only',
    fields: [
      { key: 'farmer_code', label: 'Grower / Farmer Code *', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'farmer_name', label: 'Farmer name', guesses: ['farmer name', 'full name', 'grower name', 'attendee', 'participant'] },
      { key: 'first_name', label: 'First name', guesses: ['first name', 'firstname', 'name', 'given name'] },
      { key: 'surname', label: 'Surname', guesses: ['surname', 'last name', 'family name'] },
      { key: 'national_id', label: 'National ID', guesses: ['national id', 'national_id', 'id number'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'input_name', label: 'Input Item', guesses: ['input_name', 'input', 'item', 'variety'] },
      { key: 'quantity', label: 'Quantity *', guesses: ['quantity of seed', 'quantity', 'qty', 'number of transplant'] },
      { key: 'unit', label: 'Unit', guesses: ['unit', 'units'] },
      { key: 'total_value', label: 'Value ($)', guesses: ['value', 'costing', 'total_value'] },
      { key: 'supplied_at', label: 'Date Given', guesses: ['supplied_at', 'sowing date', 'date'] },
      { key: 'notes', label: 'Notes', guesses: ['notes', 'remarks'] },
    ],
    sample: [
      { 'G/N': 'AMW1-0001', District: 'Mwenezi', Input: 'Sesami Seed', Quantity: 12, Unit: 'kg', Value: 24, Date: '2026-04-23', Notes: 'From the input list' },
    ],
  },
};

const SOURCE_GUESSES = {
  appsheet: {
    farmer_code: ['grower code', 'grower id', 'farmer id', 'farmer key', 'unique id'],
    first_name: ['given name', 'farmer name'],
    surname: ['last name', 'family name'],
    gender: ['sex'],
    date_of_birth: ['dob', 'birth date', 'date of birth'],
    national_id: ['id number', 'national id number', 'nrc', 'identity number'],
    cell_number: ['phone number', 'mobile number', 'contact number', 'phone'],
    city: ['district name'],
    ward: ['ward name', 'ward number'],
    produce_name: ['commodity', 'crop name'],
    quantity: ['weight (kg)', 'weight kg', 'kgs', 'qty kg'],
    value: ['amount', 'total amount', 'payment'],
    hectares: ['farm size', 'area (ha)', 'hectare'],
    purchased_at: ['timestamp', 'created'],
    weight_kg: ['weight (kg)', 'kgs'],
    total_payment: ['amount', 'payment'],
    topic: ['training topic', 'course name'],
    input_name: ['input', 'item name'],
  },
  sap: {
    farmer_code: ['vendor number', 'vendor', 'lifnr', 'customer', 'kunnr'],
    first_name: ['name 1', 'name1', 'vendor name'],
    surname: ['name 2', 'name2'],
    cell_number: ['telephone 1', 'telephone', 'telf1'],
    date_of_birth: ['gbdat', 'date of birth', 'birth date'],
    national_id: ['tax number', 'stcd1'],
    city: ['ort01'],
    province: ['region', 'regio'],
    produce_name: ['material description', 'maktx', 'short text', 'material', 'matnr'],
    quantity: ['order quantity', 'menge'],
    weight_kg: ['order quantity', 'menge'],
    value: ['net value', 'netwr', 'amount in local currency'],
    total_payment: ['net value', 'netwr', 'amount in local currency'],
    price_per_kg: ['net price', 'netpr'],
    purchased_at: ['document date', 'posting date', 'budat', 'bedat'],
    unit: ['base unit of measure', 'base unit', 'meins'],
  },
};

function fieldsFor(type) {
  const appsheet = SOURCE_GUESSES.appsheet || {};
  const sap = SOURCE_GUESSES.sap || {};
  return SCHEMAS[type].fields.map((field) => ({
    ...field,
    guesses: [...new Set([...(appsheet[field.key] || []), ...(sap[field.key] || []), ...field.guesses])],
  }));
}

function isIgnoredColumn(name) {
  const clean = String(name || '').toLowerCase().trim();
  return clean === '_rownumber' || clean === 'row number' || clean === '_row number';
}

const MODULES = [
  ['farmers', 'Farmer records'],
  ['inputs', 'Inputs given'],
  ['buying', 'Crop buying'],
  ['mappings', 'Farm maps'],
  ['trainings', 'Training'],
  ['activities', 'Field work'],
  ['contracts', 'Contracts'],
  ['surveys', 'Surveys'],
  ['processing', 'Processing'],
];

function autoGuessMapping(cols, typeName) {
  const fields = fieldsFor(typeName);
  const usable = cols.filter((col) => !isIgnoredColumn(col));
  const squash = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const map = {};
  for (const field of fields) {
    const exact = usable.find((col) => {
      const clean = col.toLowerCase().trim();
      const flat = squash(col);
      return clean === field.key || field.guesses.includes(clean) || field.guesses.some((guess) => squash(guess) === flat);
    });
    const partial = exact || usable.find((col) => {
      const clean = col.toLowerCase().trim();
      const flat = squash(col);
      return field.guesses.some((guess) => guess.length >= 5 && (clean.includes(guess) || (squash(guess).length >= 5 && flat.includes(squash(guess)))));
    });
    map[field.key] = partial || '';
  }
  return map;
}

function readSheet(wb, sheetName, typeName) {
  const ws = wb.Sheets[sheetName];
  if (!ws) return null;
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
  if (!aoa.length) return null;

  const hints = ['g/n', 'farmer_code', 'farmer code', 'grower', 'farmer id', 'vendor', 'lifnr', 'name 1', 'material', '_rownumber', 'national id', 'surname', 'date of birth', 'dob', 'topic', 'training', 'crop', 'quantity', 'weight', 'survey', 'question', 'activity', 'hectares', 'step'];
  let headerIdx = 0;
  let bestScore = -1;
  aoa.slice(0, 20).forEach((row, idx) => {
    const cells = row.map((cell) => String(cell).toLowerCase().trim()).filter(Boolean);
    if (cells.length < 2) return;
    const joined = cells.join('|');
    const score = hints.reduce((sum, hint) => sum + (joined.includes(hint) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      headerIdx = idx;
    }
  });

  const columns = aoa[headerIdx].map((cell, index) => String(cell).trim() || `Column_${index + 1}`);
  const rows = [];
  for (let index = headerIdx + 1; index < aoa.length; index += 1) {
    const rowArr = aoa[index];
    if (!rowArr.some((cell) => String(cell).trim() !== '')) continue;
    const firstTwo = `${rowArr[0] || ''} ${rowArr[1] || ''}`.toUpperCase();
    if (firstTwo.includes('TOTAL')) continue;
    const obj = {};
    columns.forEach((colName, colIndex) => {
      obj[colName] = rowArr[colIndex] !== undefined ? rowArr[colIndex] : '';
    });
    rows.push(obj);
  }
  return { columns, rows, aoa };
}

function mapRows(rows, columns, typeName) {
  const mapping = autoGuessMapping(columns, typeName);
  const used = new Set(Object.values(mapping).filter(Boolean));
  return rows.map((row) => {
    const obj = {};
    for (const field of SCHEMAS[typeName].fields) {
      const excelCol = mapping[field.key];
      obj[field.key] = excelCol ? row[excelCol] : '';
    }
    if (typeName === 'surveys') {
      const extras = Object.entries(row)
        .filter(([col, val]) => !used.has(col) && String(val).trim() && !isIgnoredColumn(col))
        .map(([col, val]) => `${col}: ${val}`);
      if (extras.length) obj.answers = [obj.answers, ...extras].filter(Boolean).join('\n');
    }
    return obj;
  });
}

function sheetTitle(fileName, sheetName) {
  const fromSheet = /^(sheet\s*\d*|template)$/i.test(String(sheetName || '').trim()) ? '' : String(sheetName || '').trim();
  const fromFile = String(fileName || '').replace(/\.(xlsx|xls|csv)$/i, '').trim();
  return fromSheet || fromFile;
}

function looksLikeQuestions(columns) {
  return columns.some((col) => ['question', 'questions', 'survey question'].includes(String(col).toLowerCase().trim()));
}

function suggestType(columns) {
  const names = columns.map((col) => String(col || '').toLowerCase().trim());
  const has = (text) => names.some((name) => name === text || name.includes(text));
  if (has('training topic') || has('trainer') || has('training date')) return 'trainings';
  if (has('question')) return 'surveys';
  if (has('field work') || has('activity')) return 'activities';
  if (names.some((name) => name === 'step' || name === 'stage')) return 'processing';
  if (has('hectare')) return 'mappings';
  if (has('signed')) return 'contracts';
  if (has('input')) return 'inputs';
  return '';
}

export default function ExcelImportPage({ onImported, initialType = 'farmers' }) {
  const knownType = MODULES.some(([id]) => id === initialType) ? initialType : 'farmers';
  const [importType, setImportType] = useState(knownType);
  const [importing, setImporting] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const [fileName, setFileName] = useState('');
  const [workbook, setWorkbook] = useState(null);
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [columns, setColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});

  useEffect(() => {
    if (!initialType || !MODULES.some(([id]) => id === initialType) || initialType === importType) return;
    setImportType(initialType);
    setResultMsg('');
    if (columns.length) setMapping(autoGuessMapping(columns, initialType));
  }, [initialType]);

  const loadSheet = (wb, sheetName, typeName) => {
    const parsed = readSheet(wb, sheetName, typeName);
    if (!parsed) {
      setColumns([]);
      setRows([]);
      setMapping({});
      return;
    }
    const nextType = suggestType(parsed.columns) || typeName;
    setColumns(parsed.columns);
    setRows(parsed.rows);
    setMapping(autoGuessMapping(parsed.columns, nextType));
    if (nextType !== typeName) setImportType(nextType);
  };

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFileName(file.name);
    setResultMsg('');
    const reader = new FileReader();
    reader.onerror = () => setResultMsg('That file could not be read.');
    reader.onload = (loadEvent) => {
      try {
        const wb = XLSX.read(new Uint8Array(loadEvent.target.result), { type: 'array' });
        let bestName = wb.SheetNames[0] || '';
        let bestCount = -1;
        wb.SheetNames.forEach((name) => {
          const parsed = readSheet(wb, name, importType);
          const count = parsed ? parsed.rows.length : 0;
          if (count > bestCount) {
            bestCount = count;
            bestName = name;
          }
        });
        setWorkbook(wb);
        setSheetNames(wb.SheetNames);
        setSelectedSheet(bestName);
        loadSheet(wb, bestName, importType);
      } catch {
        setResultMsg('That spreadsheet could not be read.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleImport = async () => {
    if (!rows.length) return;
    setImporting(true);
    setResultMsg('');
    try {
      const title = sheetTitle(fileName, selectedSheet);
      if (importType === 'surveys' && looksLikeQuestions(columns)) {
        const grid = [columns, ...rows.map((row) => columns.map((col) => row[col] ?? ''))];
        const surveys = parseSurveySheet(grid, title);
        if (!surveys.length) {
          setResultMsg('Nothing was saved. No questions were found in that file.');
          return;
        }
        for (const survey of surveys) {
          const res = await api('/api/admin/surveys', { method: 'POST', body: JSON.stringify(survey) });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            setResultMsg(`Nothing was saved. ${json.error || 'The survey could not be saved.'}`);
            return;
          }
        }
        setResultMsg(surveys.length === 1 ? `Imported. Saved "${surveys[0].title}".` : `Imported. Saved ${surveys.length} surveys.`);
        if (onImported) onImported();
        return;
      }

      const mappedRows = rows.map((row) => {
        const obj = {};
        for (const field of SCHEMAS[importType].fields) {
          const excelCol = mapping[field.key];
          obj[field.key] = excelCol ? row[excelCol] : '';
        }
        if (importType === 'surveys') {
          const used = new Set(Object.values(mapping).filter(Boolean));
          const extras = Object.entries(row)
            .filter(([col, val]) => !used.has(col) && String(val).trim() && !isIgnoredColumn(col))
            .map(([col, val]) => `${col}: ${val}`);
          if (extras.length) obj.answers = [obj.answers, ...extras].filter(Boolean).join('\n');
        }
        return obj;
      });

      const res = await api('/api/admin/import', {
        method: 'POST',
        body: JSON.stringify({ type: importType, rows: mappedRows, fallbackTitle: title }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResultMsg(`Nothing was saved. ${json.error || 'The file could not be saved.'}`);
        return;
      }
      const saved = json.details || `${json.importedCount || 0} rows saved.`;
      setResultMsg(!json.importedCount ? `Nothing was saved. ${saved}` : `Imported. ${saved}`);
      if (onImported) onImported();
    } catch {
      setResultMsg('That spreadsheet could not be saved.');
    } finally {
      setImporting(false);
    }
  };

  const schema = SCHEMAS[importType];

  return (
    <div className="card">
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <select
          className="city-select"
          aria-label="What to upload"
          value={importType}
          onChange={(event) => {
            const nextType = event.target.value;
            setImportType(nextType);
            setResultMsg('');
            if (columns.length) setMapping(autoGuessMapping(columns, nextType));
          }}
        >
          {MODULES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <label className="btn-sm-green" style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', margin: 0 }}>
          <Upload size={14} style={{ marginRight: 6 }} />
          Choose Excel file
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} style={{ display: 'none' }} />
        </label>
        {fileName ? <span style={{ fontSize: 13, fontWeight: 700 }}>{fileName}</span> : null}
        {sheetNames.length > 1 ? (
          <select
            className="city-select"
            aria-label="Sheet"
            value={selectedSheet}
            onChange={(event) => {
              const nextSheet = event.target.value;
              setSelectedSheet(nextSheet);
              if (workbook) loadSheet(workbook, nextSheet, importType);
            }}
          >
            {sheetNames.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        ) : null}
      </div>

      {resultMsg ? (
        <p style={{ margin: '14px 0 0', fontWeight: 700, color: resultMsg.startsWith('Nothing') || resultMsg.startsWith('That') ? '#92400e' : '#3e4216' }}>
          {resultMsg}
        </p>
      ) : null}

      {rows.length > 0 && schema ? (
        <div style={{ marginTop: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
            {schema.fields.map((field) => (
              <div key={field.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>{field.label.replace(' *', '')}</span>
                <select
                  className="inline-input"
                  value={mapping[field.key] || ''}
                  onChange={(event) => setMapping({ ...mapping, [field.key]: event.target.value })}
                >
                  <option value="">Not in file</option>
                  {columns.map((col) => <option key={col} value={col}>{col}</option>)}
                </select>
              </div>
            ))}
          </div>
          <button type="button" className="btn-sm-green" style={{ marginTop: 14 }} disabled={importing} onClick={handleImport}>
            <Upload size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            {importing ? 'Importing…' : `Import ${rows.length} rows`}
          </button>
        </div>
      ) : null}
    </div>
  );
}
