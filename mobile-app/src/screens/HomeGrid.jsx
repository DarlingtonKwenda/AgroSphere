import {
  UserPlus,
  ShoppingCart,
  Map,
  GraduationCap,
  Truck,
  Sprout,
  ClipboardList,
} from 'lucide-react';

export default function HomeGrid({ onSelect, finalHub = false }) {
  const modules = [
    { key: 'registration', title: 'Registration', sub: 'Onboard farmers', bg: '#e8f5e9', color: '#2e7d32', icon: UserPlus },
    { key: 'inputs', title: 'Input Supply', sub: 'Seeds & fertilizers', bg: '#ecfdf5', color: '#047857', icon: Sprout },
    { key: 'buying', title: 'Buying', sub: finalHub ? 'Buy at this hub' : 'Batch bag weighing', bg: '#fff3e0', color: '#8d4b00', icon: ShoppingCart },
    { key: 'mapping', title: 'Farm Mapping', sub: 'GPS capture', bg: '#e3f2fd', color: '#1565c0', icon: Map },
    { key: 'training', title: 'Training', sub: 'Lessons & videos', bg: '#ede7f6', color: '#5e35b1', icon: GraduationCap },
    { key: 'activities', title: 'Field Activities', sub: 'Work on farmer fields', bg: '#fef3c7', color: '#b45309', icon: ClipboardList },
    { key: 'aggregation', title: 'Aggregation', sub: finalHub ? 'Offload, clean, process and dispatch' : 'Load and offload', bg: '#e0f2f1', color: '#00695c', icon: Truck },
  ].filter((item) => !finalHub || item.key === 'buying' || item.key === 'aggregation');

  return (
    <>
      <div className="section-label">FIELD MODULES</div>
      <div className="module-grid">
        {modules.map((m) => {
          const Icon = m.icon;
          return (
            <button key={m.key} className="module-card" onClick={() => onSelect(m.key)}>
              <div className="module-icon-box" style={{ background: m.bg, color: m.color }}>
                <Icon size={22} />
              </div>
              <h3>{m.title}</h3>
              <p>{m.sub}</p>
            </button>
          );
        })}
      </div>
    </>
  );
}