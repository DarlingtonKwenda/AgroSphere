import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, FileSpreadsheet } from 'lucide-react';
import { api } from '../api';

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
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'produce_name', label: 'Crop / Product', guesses: ['produce_name', 'product', 'crop'] },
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
    label: 'Trainings Only',
    fields: [
      { key: 'farmer_code', label: 'Grower / Farmer Code *', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
      { key: 'city', label: 'District / City', guesses: ['district', 'city'] },
      { key: 'topic', label: 'Training Topic *', guesses: ['topic', 'training', 'course'] },
      { key: 'trainer_name', label: 'Trainer Name', guesses: ['trainer_name', 'trainer', 'officer'] },
      { key: 'training_date', label: 'Training Date', guesses: ['training_date', 'date'] },
      { key: 'notes', label: 'Notes', guesses: ['notes', 'remarks'] },
    ],
    sample: [
      { 'G/N': 'AMW1-0001', District: 'Mwenezi', Topic: 'Nursery Management', Trainer: 'Officer', Date: '2026-10-20', Notes: 'Attended' },
    ],
  },
  inputs: {
    label: 'Input Supplies Only',
    fields: [
      { key: 'farmer_code', label: 'Grower / Farmer Code *', guesses: ['g/n', 'farmer_code', 'farmer code', 'code'] },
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

const SOURCES = {
  appsheet: {
    label: 'AppSheet Excel',
    blurb: 'Export the AppSheet table to Excel or CSV. Column titles in the first row are matched. A _RowNumber column is ignored.',
    rows: [
      ['Grower code, Farmer ID, Key', 'Farmer code'],
      ['First name, Last name, Phone, National ID, Gender, Date of birth', 'Farmer record'],
      ['Province, District, Ward', 'Place, and a new ward if it is not listed yet'],
      ['Crop, Quantity, Amount, Date', 'Buying, or inputs when that is selected'],
    ],
  },
  sap: {
    label: 'SAP Excel',
    blurb: 'Download the SAP list as a spreadsheet. Title rows above the columns are skipped. Name 1 is the farmer name. Material description is the crop.',
    rows: [
      ['Vendor, Vendor number, LIFNR', 'Farmer code'],
      ['Name 1, Name 2, Telephone 1', 'Farmer name and phone'],
      ['City, Region', 'District and province'],
      ['Material description, Quantity, Net value, Document date', 'Crop buying'],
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

function fieldsFor(type, source) {
  const extras = SOURCE_GUESSES[source] || {};
  return SCHEMAS[type].fields.map((field) => ({
    ...field,
    guesses: [...new Set([...(extras[field.key] || []), ...field.guesses])],
  }));
}

function isIgnoredColumn(name) {
  const clean = String(name || '').toLowerCase().trim();
  return clean === '_rownumber' || clean === 'row number' || clean === '_row number';
}

export default function ExcelImportPage({ onImported, products = [], inputCatalog = [] }) {
  const cropNames = products
    .filter((product) => product.active === undefined || Number(product.active) !== 0)
    .map((product) => product.name)
    .filter(Boolean);
  const inputNames = inputCatalog.map((item) => item.name).filter(Boolean);

  const [source, setSource] = useState('appsheet');
  const [importType, setImportType] = useState('consolidated');
  const [quantityTarget, setQuantityTarget] = useState('buying'); // 'buying' | 'inputs'
  const [defaultCrop, setDefaultCrop] = useState('');
  const [workbook, setWorkbook] = useState(null);
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [fileName, setFileName] = useState('');
  const [excelColumns, setExcelColumns] = useState([]);
  const [rawRows, setRawRows] = useState([]);
  const [headerRowIdx, setHeaderRowIdx] = useState(0);
  const [mapping, setMapping] = useState({});
  const [importing, setImporting] = useState(false);
  const [resultMsg, setResultMsg] = useState('');

  const schema = SCHEMAS[importType];
  const nameChoices = quantityTarget === 'inputs' ? inputNames : cropNames;
  const nameLabel = quantityTarget === 'inputs' ? 'input list' : 'product list';
  const choiceKey = nameChoices.join('|');

  useEffect(() => {
    const choices = choiceKey ? choiceKey.split('|') : [];
    if (defaultCrop && !choices.includes(defaultCrop)) setDefaultCrop('');
  }, [choiceKey, defaultCrop]);

  const autoGuessMapping = (cols, typeName, sourceName) => {
    const fields = fieldsFor(typeName, sourceName);
    const usable = cols.filter((col) => !isIgnoredColumn(col));
    const squash = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const map = {};
    for (const f of fields) {
      const exact = usable.find((c) => {
        const clean = c.toLowerCase().trim();
        const flat = squash(c);
        return clean === f.key || f.guesses.includes(clean) || f.guesses.some((guess) => squash(guess) === flat);
      });
      const partial = exact || usable.find((c) => {
        const clean = c.toLowerCase().trim();
        const flat = squash(c);
        return f.guesses.some((guess) => clean.includes(guess) || (squash(guess).length >= 4 && flat.includes(squash(guess))));
      });
      map[f.key] = partial || '';
    }
    return map;
  };

  // Smart parser: auto-detects where real column headers are (skips Row 1 merged title!)
  const parseSheetData = (wb, sheetName, typeOverride = importType, forcedHeaderRow = null, sourceOverride = source) => {
    const ws = wb.Sheets[sheetName];
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
    if (aoa.length === 0) return;

    let detectedIdx = forcedHeaderRow;
    if (detectedIdx === null) {
      const hints = ['g/n', 'farmer_code', 'farmer code', 'grower', 'farmer id', 'vendor', 'lifnr', 'name 1', 'material', '_rownumber', 'national id', 'surname', 'date of birth', 'dob'];
      let bestIdx = 0;
      let bestScore = -1;
      aoa.slice(0, 20).forEach((row, idx) => {
        const cells = row.map((cell) => String(cell).toLowerCase().trim()).filter(Boolean);
        if (cells.length < 3) return;
        const joined = cells.join('|');
        const score = hints.reduce((sum, hint) => sum + (joined.includes(hint) ? 1 : 0), 0) + (cells.length >= 4 ? 1 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = idx;
        }
      });
      detectedIdx = bestScore >= 2 ? bestIdx : 0;
    }

    setHeaderRowIdx(detectedIdx);
    const headerCells = aoa[detectedIdx].map((h, i) => String(h).trim() || `Column_${i + 1}`);
    const dataRows = [];

    for (let r = detectedIdx + 1; r < aoa.length; r++) {
      const rowArr = aoa[r];
      const hasAnyValue = rowArr.some((cell) => String(cell).trim() !== '');
      if (!hasAnyValue) continue;
      // Skip TOTAL summary rows
      const firstTwo = `${rowArr[0] || ''} ${rowArr[1] || ''}`.toUpperCase();
      if (firstTwo.includes('TOTAL')) continue;

      const obj = {};
      headerCells.forEach((colName, idx) => {
        obj[colName] = rowArr[idx] !== undefined ? rowArr[idx] : '';
      });
      dataRows.push(obj);
    }

    setExcelColumns(headerCells);
    setRawRows(dataRows);
    setMapping(autoGuessMapping(headerCells, typeOverride, sourceOverride));
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResultMsg('');

    const reader = new FileReader();
    reader.onerror = () => {
      alert('That file could not be read. Save it as .xlsx and try again.');
    };
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        setWorkbook(wb);
        setSheetNames(wb.SheetNames);
        const first = wb.SheetNames[0];
        setSelectedSheet(first);
        parseSheetData(wb, first, importType, null, source);
        window.setTimeout(() => {
          document.getElementById('import-result')?.scrollIntoView({ block: 'start' });
        }, 50);
      } catch {
        alert('That spreadsheet could not be read. Check that the first row has the column titles.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet(schema.sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, `OrganicAfrica_${importType}_Template.xlsx`);
  };

  const handleImport = async () => {
    if (rawRows.length === 0) return;
    setImporting(true);
    setResultMsg('');
    try {
      const mappedRows = rawRows.map((row) => {
        const obj = {};
        for (const f of schema.fields) {
          const excelCol = mapping[f.key];
          obj[f.key] = excelCol ? row[excelCol] : '';
        }
        return obj;
      });

      const res = await api('/api/admin/import', {
        method: 'POST',
        body: JSON.stringify({
          type: importType,
          rows: mappedRows,
          quantityTarget,
          ...(importType === 'consolidated' ? { defaultCrop } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(`Import failed: ${json.error || res.statusText}`);
      } else {
        const skipped = Array.isArray(json.skippedNames) ? json.skippedNames : [];
        const saved = json.details || `${json.importedCount} rows saved to MySQL!`;
        setResultMsg(
          skipped.length && !json.importedCount
            ? `Nothing was saved. These names are not on the list: ${skipped.join(', ')}.`
            : `Imported. ${saved}`
        );
        if (onImported) onImported();
      }
    } catch {
      alert('Cannot reach backend server.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
        <div>
          <h3 style={{ marginBottom: 6 }}>Move data in from AppSheet or SAP Excel</h3>
          <p className="migrate-lead">
            Organic Africa does not sign in to AppSheet or SAP. It reads the Excel file those systems export, matches the columns, and writes the rows into the office database in one save.
          </p>
        </div>
        <button type="button" className="btn-sm-green" style={{ background: '#6e7330' }} onClick={downloadTemplate}>
          <FileSpreadsheet size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Download Sample Template
        </button>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <label className="btn-sm-green" style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', margin: 0 }}>
          <Upload size={14} style={{ marginRight: 6 }} />
          Choose Excel file
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFile} style={{ display: 'none' }} />
        </label>
        <span style={{ fontSize: 13, color: '#3e4216', fontWeight: 700 }}>
          {fileName || 'No file chosen yet. .xlsx, .xls, or .csv'}
        </span>
      </div>

      <div className="migrate-steps">
        <div className="migrate-step">
          <strong>1. File</strong>
          <p>Accepts .xlsx, .xls, and .csv, including workbooks with more than one sheet.</p>
        </div>
        <div className="migrate-step">
          <strong>2. Find the columns</strong>
          <p>Title rows and SAP report headers are skipped. The header row can be set by hand if the file is unusual.</p>
        </div>
        <div className="migrate-step">
          <strong>3. Match</strong>
          <p>AppSheet titles and SAP titles are lined up with farmer, place, crop, and money fields. Any match can be changed before saving.</p>
        </div>
        <div className="migrate-step">
          <strong>4. Check</strong>
          <p>Total rows are dropped. Dollar signs and commas are removed from numbers. A crop or input is saved only when that name is already on the office list.</p>
        </div>
        <div className="migrate-step">
          <strong>5. Save</strong>
          <p>Farmers, wards, buying, inputs, and training go in together. The same farmer code updates the existing person instead of adding a second one.</p>
        </div>
      </div>

      <div className="source-switch" role="group" aria-label="File source">
        {Object.entries(SOURCES).map(([id, item]) => (
          <button
            key={id}
            type="button"
            className={source === id ? 'active' : ''}
            onClick={() => {
              setSource(id);
              if (workbook && selectedSheet) parseSheetData(workbook, selectedSheet, importType, null, id);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="migrate-lead" style={{ marginBottom: 12 }}>{SOURCES[source].blurb}</p>
      <div className="table-wrap" style={{ marginBottom: 16 }}>
        <table>
          <thead>
            <tr><th>Columns in the {SOURCES[source].label}</th><th>What Organic Africa writes</th></tr>
          </thead>
          <tbody>
            {SOURCES[source].rows.map(([from, to]) => (
              <tr key={from}><td>{from}</td><td>{to}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      {resultMsg && (
        <div style={{
          background: resultMsg.startsWith('Nothing') ? '#fef3c7' : '#e8ead4',
          border: `1px solid ${resultMsg.startsWith('Nothing') ? '#d97706' : '#6e7330'}`,
          color: resultMsg.startsWith('Nothing') ? '#92400e' : '#3e4216',
          padding: 12,
          borderRadius: 0,
          marginBottom: 14,
          fontWeight: 700,
        }}
        >
          {resultMsg}
        </div>
      )}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 16 }}>
        <div>
          <label style={{ fontSize: 12, fontWeight: 700, color: '#4b5563', display: 'block', marginBottom: 4 }}>
            1. Import Mode
          </label>
          <select
            className="city-select"
            value={importType}
            onChange={(e) => {
              const nextType = e.target.value;
              setImportType(nextType);
              setResultMsg('');
              if (workbook && selectedSheet) {
                parseSheetData(workbook, selectedSheet, nextType, null, source);
              }
            }}
          >
            <option value="consolidated">Consolidated Sheet (Farmers + Buying/Inputs + Wards)</option>
            <option value="farmers">Farmers Only (Registrations)</option>
            <option value="buying">Buying / Purchases Only</option>
            <option value="trainings">Trainings Only</option>
            <option value="inputs">Input Supplies Only</option>
          </select>
        </div>

        {importType === 'consolidated' && (
          <>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#4b5563', display: 'block', marginBottom: 4 }}>
                Quantity &amp; Value Goes To:
              </label>
              <select className="city-select" value={quantityTarget} onChange={(e) => setQuantityTarget(e.target.value)}>
                <option value="buying">Buying / Purchases</option>
                <option value="inputs">Input Supplies (Seeds/Transplants)</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: '#4b5563', display: 'block', marginBottom: 4 }}>
                If a row has no crop
              </label>
              <select className="city-select" value={defaultCrop} onChange={(e) => setDefaultCrop(e.target.value)}>
                <option value="">Use the Crop column only</option>
                {nameChoices.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              <p style={{ fontSize: 12, color: '#6b7280', margin: '6px 0 0' }}>
                Map Crop / Product when the file has more than one. Each name must already be on the {nameLabel}.
              </p>
            </div>
          </>
        )}

      </div>

      {(importType === 'buying' || importType === 'inputs') && (
        <p style={{ fontSize: 12, color: '#6b7280', margin: '-6px 0 14px' }}>
          A name in the file is saved only when it already matches the {importType === 'inputs' ? 'input list' : 'product list'}
          {(importType === 'inputs' ? inputNames : cropNames).length
            ? `: ${(importType === 'inputs' ? inputNames : cropNames).join(', ')}`
            : ''}. Other names are skipped.
        </p>
      )}

      {sheetNames.length > 0 && (
        <div id="import-result" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14, background: '#f7f8f2', padding: 10, borderRadius: 0, scrollMarginTop: 220 }}>
          <div>
            <strong style={{ fontSize: 12, color: '#14110e', marginRight: 6 }}>Sheet Tab:</strong>
            <select
              className="city-select"
              value={selectedSheet}
              onChange={(e) => {
                setSelectedSheet(e.target.value);
                parseSheetData(workbook, e.target.value, importType, null, source);
              }}
            >
              {sheetNames.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <strong style={{ fontSize: 12, color: '#14110e', marginRight: 6 }}>Header Row #:</strong>
            <input
              type="number"
              min="1"
              max="20"
              className="inline-input"
              style={{ width: 70, padding: '5px 8px' }}
              value={headerRowIdx + 1}
              onChange={(e) => parseSheetData(workbook, selectedSheet, importType, Math.max(0, Number(e.target.value) - 1), source)}
            />
          </div>
          <span style={{ fontSize: 12, color: '#3e4216', fontWeight: 600 }}>
            Detected {rawRows.length} data rows in "{selectedSheet}"
          </span>
        </div>
      )}

      {rawRows.length > 0 && (
        <div>
          <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 0, padding: 14, marginBottom: 16 }}>
            <h4 style={{ fontSize: 14, marginBottom: 10 }}>
              3. Column Mapping ({fileName})
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
              {schema.fields.map((f) => (
                <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>{f.label}</span>
                  <select
                    className="inline-input"
                    value={mapping[f.key] || ''}
                    onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })}
                  >
                    <option value="">-- Skip / Not in file --</option>
                    {excelColumns.map((col) => (
                      <option key={col} value={col}>{col}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontSize: 13, color: '#4b5563' }}>
              Previewing first {Math.min(5, rawRows.length)} of {rawRows.length} rows:
            </span>
            <button type="button" className="btn-sm-green" disabled={importing} onClick={handleImport}>
              <Upload size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              {importing ? 'Importing...' : `Confirm & Import ${rawRows.length} Rows`}
            </button>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {schema.fields.filter((f) => mapping[f.key]).map((f) => (
                    <th key={f.key}>{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rawRows.slice(0, 5).map((r, i) => (
                  <tr key={i}>
                    {schema.fields.filter((f) => mapping[f.key]).map((f) => (
                      <td key={f.key}>{String(r[mapping[f.key]] ?? '')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}