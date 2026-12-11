import { useEffect, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { exportDatasetToExcel } from '../utils/exportExcel';

export default function ExcelExportBar({ tab, data, selectedCity }) {
  const defaultDataset =
    ['farmers', 'inputs', 'buying', 'mapping', 'training', 'activities', 'surveys'].includes(tab)
      ? tab
      : 'buying';

  const [dataset, setDataset] = useState(defaultDataset);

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
      rangeMode: 'all',
      fromDate: '',
      toDate: '',
    });
    if (count === 0) {
      alert('No records in that date range.');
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

        <button type="button" className="btn-sm-green" onClick={handleDownload}>
          Download Excel
        </button>
      </div>
    </div>
  );
}