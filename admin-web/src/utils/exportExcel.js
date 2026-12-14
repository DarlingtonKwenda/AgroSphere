import { parseJsonSafe } from '../config';
import { channelLabel, computeAggregation, dispatchItemLabel, routeLabel, splitDestination } from './aggregation';

function csvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  return `"${s.replace(/"/g, '""')}"`;
}

export function getRecordDateStr(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function filterByDateRange(rows, getDateField, rangeMode, fromDate, toDate) {
  if (!rangeMode || rangeMode === 'all') return rows;

  const now = new Date();
  const todayStr = getRecordDateStr(now);

  let startStr = '';
  let endStr = todayStr;

  if (rangeMode === 'today') {
    startStr = todayStr;
  } else if (rangeMode === 'week') {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekday = d.getDay();
    d.setDate(d.getDate() - (weekday === 0 ? 6 : weekday - 1));
    startStr = getRecordDateStr(d);
  } else if (rangeMode === 'month') {
    startStr = getRecordDateStr(new Date(now.getFullYear(), now.getMonth(), 1));
  } else if (rangeMode === 'year') {
    startStr = getRecordDateStr(new Date(now.getFullYear(), 0, 1));
  } else if (rangeMode === 'custom') {
    startStr = fromDate || '1900-01-01';
    endStr = toDate || '2999-12-31';
  } else {
    return rows;
  }

  return rows.filter((row) => {
    const rowDate = getRecordDateStr(getDateField(row));
    if (!rowDate) return false;
    return rowDate >= startStr && rowDate <= endStr;
  });
}

function calcAreaHa(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return 0;
  const R = 6371000;
  const lat0 = (pts[0].lat * Math.PI) / 180;
  const lng0 = (pts[0].lng * Math.PI) / 180;
  const xy = pts.map((p) => ({
    x: (((p.lng * Math.PI) / 180) - lng0) * Math.cos(lat0) * R,
    y: (((p.lat * Math.PI) / 180) - lat0) * R,
  }));
  let sum = 0;
  for (let i = 0; i < xy.length; i++) {
    const j = (i + 1) % xy.length;
    sum += xy[i].x * xy[j].y - xy[j].x * xy[i].y;
  }
  return Math.abs(sum) / 2 / 10000;
}

export function downloadExcelCsv(filename, headers, rows) {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportDatasetToExcel({ dataset, data, cityFilter, rangeMode, fromDate, toDate }) {
  const cityTag = cityFilter === 'ALL' ? 'AllCities' : cityFilter;
  const dateTag = rangeMode === 'custom' ? `${fromDate}_to_${toDate}` : rangeMode;

  if (dataset === 'farmers') {
    const rows = filterByDateRange(data.farmers || [], (r) => r.created_at, rangeMode, fromDate, toDate);
    const totals = {};
    for (const p of data.purchases || []) {
      if (!totals[p.farmer_code]) totals[p.farmer_code] = { kg: 0, usd: 0 };
      totals[p.farmer_code].kg += Number(p.weight_kg || 0);
      totals[p.farmer_code].usd += Number(p.total_payment || 0);
    }
    downloadExcelCsv(
      `OrganicAfrica_Farmers_${cityTag}_${dateTag}.csv`,
      ['Farmer Code', 'First Name', 'Surname', 'Gender', 'Marital Status', 'Date of Birth', 'National ID', 'Farmer Type', 'Certifications', 'Province', 'City', 'Ward', 'Has Bank', 'Bank Name', 'Account Number', 'Total Sold (kg)', 'Total Earned ($)', 'Registered Date'],
      rows.map((f) => {
        const st = totals[f.farmer_code] || { kg: 0, usd: 0 };
        return [
          f.farmer_code, f.first_name, f.surname, f.gender || 'Male', f.marital_status || 'Single',
          f.date_of_birth || '', f.national_id, f.farmer_type || '',
          (() => {
            try {
              const names = Array.isArray(f.certifications) ? f.certifications : JSON.parse(f.certifications || '[]');
              return Array.isArray(names) ? names.join(', ') : '';
            } catch {
              return '';
            }
          })(),
          f.province || '', f.city || '', f.ward || '',
          f.has_bank_details ? 'Yes' : 'No', f.bank_name || '', f.account_number || '',
          st.kg.toFixed(2), st.usd.toFixed(2), getRecordDateStr(f.created_at),
        ];
      })
    );
    return rows.length;
  }

  if (dataset === 'inputs') {
    const rows = filterByDateRange(data.inputSupplies || [], (r) => r.supplied_at || r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_InputSupplies_${cityTag}_${dateTag}.csv`,
      ['Date Given', 'Farmer Code', 'Farmer Name', 'City', 'Ward', 'Input Item', 'Quantity', 'Unit', 'Unit Cost ($)', 'Total Value ($)', 'Terms', 'Notes'],
      rows.map((i) => [
        getRecordDateStr(i.supplied_at || i.created_at), i.farmer_code,
        i.first_name ? `${i.first_name} ${i.surname}` : '', i.resolved_city || i.city || '', i.ward || '',
        i.input_name, Number(i.quantity).toFixed(2), i.unit || 'kg',
        Number(i.unit_cost || 0).toFixed(2), Number(i.total_value || 0).toFixed(2),
        i.supply_type || 'Grant', i.notes || '',
      ])
    );
    return rows.length;
  }

  if (dataset === 'buying') {
    const rows = filterByDateRange(data.purchases || [], (r) => r.purchased_at || r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_Buying_${cityTag}_${dateTag}.csv`,
      ['Date', 'Farmer Code', 'Farmer Name', 'City', 'Ward', 'Product', 'Weight (kg)', 'Price per kg ($)', 'Total Paid ($)', 'Lot Code'],
      rows.map((p) => [
        getRecordDateStr(p.purchased_at || p.created_at), p.farmer_code,
        p.first_name ? `${p.first_name} ${p.surname}` : '', p.resolved_city || p.city || '', p.ward || '',
        p.produce_name, Number(p.weight_kg).toFixed(2), Number(p.price_per_kg).toFixed(2),
        Number(p.total_payment).toFixed(2), p.lot_code || '',
      ])
    );
    return rows.length;
  }

  if (dataset === 'bags') {
    const rows = filterByDateRange(data.bags || [], (r) => r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_TaggedBags_${cityTag}_${dateTag}.csv`,
      ['Date', 'Bag Batch Code', 'Farmer Code', 'Farmer Name', 'National ID', 'City', 'Ward', 'Product', 'Bag #', 'Weight (kg)', 'Price/kg ($)', 'Status', 'Issue Note'],
      rows.map((b) => [
        getRecordDateStr(b.created_at), b.bag_code, b.farmer_code,
        b.first_name ? `${b.first_name} ${b.surname}` : '', b.national_id || '',
        b.resolved_city || b.city || '', b.ward || '', b.produce_name, b.bag_number,
        Number(b.weight_kg).toFixed(2), Number(b.price_per_kg).toFixed(2), b.bag_status || 'Bought', b.issue_note || '',
      ])
    );
    return rows.length;
  }

  if (dataset === 'mapping') {
    const rows = filterByDateRange(data.mappings || [], (r) => r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_FarmMappings_${cityTag}_${dateTag}.csv`,
      ['Date', 'Farmer Code', 'Farmer Name', 'City', 'Ward', 'Points Captured', 'Area (Hectares)', 'Coordinates'],
      rows.map((m) => {
        const coords = parseJsonSafe(m.coordinates, []);
        return [
          getRecordDateStr(m.created_at), m.farmer_code,
          m.first_name ? `${m.first_name} ${m.surname}` : '',
          m.resolved_city || m.city || '', m.ward || '',
          m.point_count, calcAreaHa(coords).toFixed(3), JSON.stringify(coords),
        ];
      })
    );
    return rows.length;
  }

  if (dataset === 'training') {
    const rows = filterByDateRange(data.trainings || [], (r) => r.training_date || r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_Trainings_${cityTag}_${dateTag}.csv`,
      ['Training Date', 'Farmer Code', 'Farmer Name', 'City', 'Ward', 'Training Topic', 'Trainer', 'Notes'],
      rows.map((t) => [
        t.training_date || getRecordDateStr(t.created_at), t.farmer_code,
        t.first_name ? `${t.first_name} ${t.surname}` : '',
        t.resolved_city || t.city || '', t.ward || '',
        t.topic, t.trainer_name || '', t.notes || '',
      ])
    );
    return rows.length;
  }

  if (dataset === 'activities') {
    const rows = filterByDateRange(data.fieldActivities || [], (row) => row.activity_date || row.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_FieldActivities_${cityTag}_${dateTag}.csv`,
      ['Date', 'Farmer Code', 'Farmer Name', 'District', 'Ward', 'Activity', 'Crop', 'What was done', 'Officer'],
      rows.map((row) => [
        row.activity_date || getRecordDateStr(row.created_at),
        row.farmer_code,
        row.first_name ? `${row.first_name} ${row.surname}` : '',
        row.resolved_city || row.city || '',
        row.ward || '',
        row.activity_name || '',
        row.crop_name || '',
        row.notes || '',
        row.officer_name || '',
      ])
    );
    return rows.length;
  }

  if (dataset === 'surveys') {
    const rows = filterByDateRange(data.surveys || [], (r) => r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_Surveys_${cityTag}_${dateTag}.csv`,
      ['Date', 'Farmer Code', 'Farmer Name', 'City', 'Ward', 'Survey Title', 'Pest Pressure', 'Answers', 'General Notes'],
      rows.map((s) => {
        const ans = parseJsonSafe(s.answers, {});
        const ansText = Object.entries(ans || {}).map(([k, v]) => `${k}: ${v}`).join(' | ');
        return [
          getRecordDateStr(s.created_at), s.farmer_code,
          s.first_name ? `${s.first_name} ${s.surname}` : '',
          s.resolved_city || s.city || '', s.ward || '',
          s.survey_title || 'General Survey', s.pest_pressure, ansText, s.general_notes || '',
        ];
      })
    );
    return rows.length;
  }

  if (dataset === 'aggregation') {
    const position = computeAggregation(data);
    const rows = [];
    for (const row of position.wardRows) {
      rows.push(['Buying point → ward hub', row.city, row.ward, row.product, row.boughtKg, row.loadedToWardKg, row.leftAtCollectionKg, row.inTransitToWardKg, row.offloadedAtWardKg, row.shortageToWardKg, '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
    }
    for (const row of position.hubRows || []) {
      rows.push(['Ward hub → final hub', row.city, row.hubName, row.product, '', row.loadedToFinalKg, row.leftAtWardHubKg, row.inTransitToFinalKg, row.offloadedAtFinalKg, row.shortageToFinalKg, '', '', '', '', '', '', '', '', '', '', '', '', '', '']);
    }
    for (const row of position.finals) {
      rows.push(['Final hub', row.city, row.hubName, row.product, '', '', row.rawLeftKg, row.inTransitKg, row.receivedKg, row.shortageKg, row.stonesKg, row.chaffKg, row.cleanKg, row.oilLitres, row.oilLocal, row.oilExternal, row.oilLeft, row.seedKg, row.seedLocal, row.seedExternal, row.seedLeft, row.produceLocal, row.produceExternal, row.cleanLeftKg]);
    }
    downloadExcelCsv(
      `OrganicAfrica_Aggregation_${cityTag}_${dateTag}.csv`,
      ['Stage', 'District', 'Place', 'Product', 'Bought kg', 'Loaded kg', 'Left behind kg', 'In transit kg', 'Offloaded or received kg', 'Shortage kg', 'Stones kg', 'Chaff kg', 'Clean kg', 'Oil L', 'Oil local L', 'Oil external L', 'Oil left L', 'Seed kg', 'Seed local kg', 'Seed external kg', 'Seed left kg', 'Clean dispatched local kg', 'Clean dispatched external kg', 'Clean left kg'],
      rows
    );
    return rows.length;
  }

  if (dataset === 'agg-trips') {
    const rows = filterByDateRange(data.loadings || [], (r) => r.loaded_at || r.created_at, rangeMode, fromDate, toDate);
    const offloads = data.offloads || [];
    downloadExcelCsv(
      `OrganicAfrica_Loadings_${cityTag}_${dateTag}.csv`,
      ['Date', 'Plate', 'Route', 'Destination', 'District', 'Ward', 'Product', 'Loaded kg', 'Offloaded kg', 'Shortage kg', 'Loading GPS', 'Destination GPS', 'Status'],
      rows.map((row) => {
        const matched = offloads.filter((item) => item.loading_uuid === row.client_uuid);
        const offKg = matched.reduce((sum, item) => sum + Number(item.kg_offloaded || 0), 0);
        const loaded = Number(row.kg_loaded || 0);
        const shortage = matched.length ? Math.max(0, loaded - offKg) : 0;
        return [
          getRecordDateStr(row.loaded_at || row.created_at),
          row.vehicle_plate || '',
          routeLabel(row),
          row.destination_hub || '',
          row.city || '',
          row.from_ward || '',
          row.produce_name || '',
          loaded.toFixed(2),
          matched.length ? offKg.toFixed(2) : '',
          matched.length ? shortage.toFixed(2) : '',
          row.load_lat != null && row.load_lng != null ? `${row.load_lat}, ${row.load_lng}` : '',
          matched.find((item) => item.dest_lat != null) ? `${matched.find((item) => item.dest_lat != null).dest_lat}, ${matched.find((item) => item.dest_lng != null).dest_lng}` : '',
          matched.length ? (shortage > 0.009 ? 'Shortage' : 'Matched') : 'In transit',
        ];
      })
    );
    return rows.length;
  }

  if (dataset === 'agg-cleaning') {
    const rows = filterByDateRange(data.cleanings || [], (r) => r.cleaned_at || r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_Cleaning_${cityTag}_${dateTag}.csv`,
      ['Date', 'Cleaned by', 'Hub', 'District', 'Product', 'Input kg', 'Stones kg', 'Chaff kg', 'Clean kg'],
      rows.map((row) => [
        getRecordDateStr(row.cleaned_at || row.created_at),
        row.recorded_by || '', row.hub_name || '', row.city || '', row.produce_name || '',
        Number(row.kg_input || 0).toFixed(2), Number(row.kg_stones || 0).toFixed(2),
        Number(row.kg_chaff || 0).toFixed(2), Number(row.kg_clean || 0).toFixed(2),
      ])
    );
    return rows.length;
  }

  if (dataset === 'agg-extraction') {
    const rows = filterByDateRange(data.extractions || [], (r) => r.processed_at || r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_Extraction_${cityTag}_${dateTag}.csv`,
      ['Date', 'Pressed by', 'Hub', 'District', 'Crop', 'Clean kg in', 'Oil litres', 'Seed left kg'],
      rows.map((row) => [
        getRecordDateStr(row.processed_at || row.created_at),
        row.recorded_by || '', row.hub_name || '', row.city || '', row.produce_name || '',
        Number(row.kg_input || 0).toFixed(2), Number(row.oil_litres || 0).toFixed(2), Number(row.seed_kg || 0).toFixed(2),
      ])
    );
    return rows.length;
  }

  if (dataset === 'agg-dispatch') {
    const rows = filterByDateRange(data.dispatches || [], (r) => r.dispatched_at || r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_Dispatch_${cityTag}_${dateTag}.csv`,
      ['Date', 'Dispatched by', 'District', 'Crop', 'Item', 'Channel', 'Quantity', 'Unit', 'Where', 'Buyer', 'Plate'],
      rows.map((row) => {
        const gone = splitDestination(row.destination);
        return [
          getRecordDateStr(row.dispatched_at || row.created_at),
          row.recorded_by || '', row.city || '', row.produce_name || '',
          dispatchItemLabel(row.item),
          channelLabel(row.channel),
          Number(row.quantity || 0).toFixed(2), row.unit || '',
          gone.place, gone.party, row.vehicle_plate || '',
        ];
      })
    );
    return rows.length;
  }

  if (dataset === 'processing') {
    const rows = filterByDateRange(data.processing || [], (r) => r.updated_at || r.created_at, rangeMode, fromDate, toDate);
    downloadExcelCsv(
      `OrganicAfrica_Processing_${cityTag}_${dateTag}.csv`,
      ['Date', 'Processing Center', 'Batch Code', 'Source Bag Code', 'Processed Product', 'Farmer Code', 'City', 'Quality Status', 'Issue Note', 'Intake', 'Grading', 'Extraction', 'Packaged', 'Output Qty', 'Unit', 'GMB Dispatched'],
      rows.map((pr) => [
        getRecordDateStr(pr.updated_at || pr.created_at),
        pr.processing_center || 'Central Processing Center',
        pr.batch_code, pr.bag_code || '', pr.processed_product || '', pr.farmer_code || '', pr.city || '',
        pr.bag_status || 'OK', pr.issue_note || '',
        pr.intake_weighing ? 'Yes' : 'No', pr.quality_grading ? 'Yes' : 'No',
        pr.milling_drying ? 'Yes' : 'No', pr.packaging ? 'Yes' : 'No',
        Number(pr.package_weight_kg || 0).toFixed(2), pr.package_unit || 'kg',
        pr.dispatch_gmb ? 'Yes' : 'No',
      ])
    );
    return rows.length;
  }

  return 0;
}