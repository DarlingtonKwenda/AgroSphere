import {
  UserPlus,
  ShoppingCart,
  Map,
  GraduationCap,
  Sprout,
  ClipboardList,
  FileSignature,
  ListChecks,
  Factory,
} from 'lucide-react';

export default function HomeGrid({ onSelect, onHistory, finalHub = false, processingSub = 'Stages for each product' }) {
  const modules = [
    { key: 'registration', title: 'Register', sub: 'Add a farmer', records: 'Farmer list', bg: '#e8ead4', color: '#3e4216', icon: UserPlus },
    { key: 'inputs', title: 'Inputs', sub: 'Seed and fertilizer given', records: 'Input records', bg: '#6e7330', color: '#f5f6f0', icon: Sprout },
    { key: 'buying', title: 'Buying', sub: finalHub ? 'Buy crop at this point' : 'Weigh bags and record payment', records: 'Buying records', bg: '#ffffff', color: '#14110e', icon: ShoppingCart },
    { key: 'mapping', title: 'Farm map', sub: 'Mark the farm boundary', records: 'Map records', bg: '#6e7330', color: '#fffaf0', icon: Map },
    { key: 'training', title: 'Training', sub: 'Lessons and attendance', records: 'Training records', bg: '#f8ecd4', color: '#8a4e12', icon: GraduationCap },
    { key: 'activities', title: 'Field work', sub: 'Work done on a farm', records: 'Field work records', bg: '#6e7330', color: '#fffaf0', icon: ClipboardList },
    { key: 'contracts', title: 'Contract', sub: 'One contract per cluster', records: 'Cluster contracts', bg: '#f8ecd4', color: '#8a4e12', icon: FileSignature },
    { key: 'surveys', title: 'Survey', sub: 'Questions for a farmer', records: 'Survey records', bg: '#e8ead4', color: '#3e4216', icon: ListChecks },
    { key: 'processing', title: 'Processing', sub: processingSub, records: 'Processing records', bg: '#f8ecd4', color: '#8a4e12', icon: Factory },
  ].filter((item) => !finalHub || item.key === 'buying');

  return (
    <>
      <div className="section-label">What do you want to do?</div>
      <div className="module-grid">
        {modules.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.key} className="module-block">
              <button type="button" className="module-card" onClick={() => onSelect(m.key)}>
                <div className="module-icon-box" style={{ background: m.bg, color: m.color }}>
                  <Icon size={18} strokeWidth={2} />
                </div>
                <div>
                  <h3>{m.title}</h3>
                  <p>{m.sub}</p>
                </div>
              </button>
              <button type="button" className="module-file" onClick={() => onHistory(m.key)}>
                {m.records}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
