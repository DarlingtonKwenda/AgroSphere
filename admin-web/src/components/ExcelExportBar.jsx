import { useEffect, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { exportDatasetToExcel } from '../utils/exportExcel';

export default function ExcelExportBar({ tab, data, selectedCity }) {
  const defaultDataset =
    ['farmers', 'inputs', 'buying', 'mapping', 'training', 'activities', 'surveys'].includes(tab)
      ? tab
      : 'buying';

  const [dataset, setDataset] = useState(defaultDataset);
  const [rangeMode, setRangeMode] = useState('all');
  const todayStr = new Date().toISOString().slice(0, 10);
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(twoDaysAgo);
  const [toDate, setToDate] = useState(todayStr);

  useEffect(() => {
    if (['farmers', 'inputs', 'buying', 'mapping', 'training', 'activities', 'surveys'].includes(tab)) {
      setDataset(tab);
    }
  }, [tab]);

  if (tab === 'console' || tab === 'import' || tab === 'users') return null;

  const handleDownload = () => {
    const count = exportDatasetToExcel({
      dataset,
      data,
      cityFilter: selectedCity,
      rangeMode,
      fromDate,
      toDate,
    });
    if (count === 0) {
      alert('No records matched that selected date range (downloaded empty header sheet).');
    }
  };

  return (
    <div
      className="card"
      style={{
        padding: '12px 16px',
        marginBottom: 18,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 10,
        background: '#f7f8f2',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13, color: '#14110e' }}>
        <FileSpreadsheet size={18} color="#6e7330" />
        <span>Export</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <select className="city-select" value={dataset} onChange={(e) => setDataset(e.target.value)}>
          <option value="farmers">Farmer records</option>
          <option value="inputs">Inputs given</option>
          <option value="buying">Crop buying</option>
          <option value="bags">Bag labels</option>
          <option value="mapping">Farm maps</option>
          <option value="training">Training</option>
          <option value="activities">Field work</option>
          <option value="surveys">Surveys</option>
        </select>

        <select className="city-select" value={rangeMode} onChange={(e) => setRangeMode(e.target.value)}>
          <option value="all">Everything (All Time)</option>
          <option value="today">Today Only</option>
          <option value="week">Last 7 Days (Last Week)</option>
          <option value="month">Last 30 Days</option>
          <option value="year">Last Year (365 Days)</option>
          <option value="custom">Custom Date Range...</option>
        </select>

        {rangeMode === 'custom' && (
          <>
            <span style={{ fontSize: 12, color: '#4b5563', fontWeight: 600 }}>From:</span>
            <input type="date" className="inline-input" style={{ flex: 'none', width: 140 }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <span style={{ fontSize: 12, color: '#4b5563', fontWeight: 600 }}>To:</span>
            <input type="date" className="inline-input" style={{ flex: 'none', width: 140 }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </>
        )}

        <button type="button" className="btn-sm-green" onClick={handleDownload}>
          Download Excel
        </button>
      </div>
    </div>
  );
}