import {
  Users,
  Scale,
  DollarSign,
  ShoppingCart,
  MapPin,
  GraduationCap,
  CheckCircle,
  Package,
  Sprout,
  ClipboardList,
  Factory,
} from 'lucide-react';
function KpiCard({ label, value, sub, icon: Icon, tone }) {
  return (
    <div className={`kpi-card${tone ? ` tone-${tone}` : ''}`}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        <span className="kpi-icon"><Icon size={18} /></span>
      </div>
      <div className="kpi-value">{value}</div>
      <div className="kpi-sub">{sub}</div>
    </div>
  );
}

export default function TabKpis({ tab, data }) {
  if (tab === 'console' || tab === 'import' || tab === 'users') return null;

  const farmers = data.farmers || [];
  const purchases = data.purchases || [];
  const mappings = data.mappings || [];
  const trainings = data.trainings || [];
  const activities = data.fieldActivities || [];
  const inputs = data.inputSupplies || [];

  if (tab === 'overview') {
    return (
      <div className="kpi-grid kpi-grid-color">
        <KpiCard tone="olive" label="Farmers registered" value={data.analytics.totalFarmers} sub={`${data.analytics.totalMappings} farms mapped`} icon={Users} />
        <KpiCard tone="gold" label="Crop bought" value={`${Number(data.analytics.totalWeightKg || 0).toFixed(1)} kg`} sub={`From ${data.analytics.totalPurchases} purchases`} icon={Scale} />
        <KpiCard tone="bright" label="Money paid out" value={`$${Number(data.analytics.totalSpentUsd || 0).toFixed(2)}`} sub="Paid to farmers" icon={DollarSign} />
        <KpiCard tone="deep" label="Inputs and training" value={inputs.length + trainings.length} sub={`${inputs.length} inputs given · ${trainings.length} training records`} icon={Sprout} />
      </div>
    );
  }

  if (tab === 'inputs') {
    const uniqueFarmers = new Set(inputs.map((i) => i.farmer_code).filter(Boolean)).size;
    const distinctItems = new Set(inputs.map((i) => i.input_name).filter(Boolean)).size;
    const wardsReached = new Set(inputs.map((i) => i.ward).filter(Boolean)).size;
    return (
      <div className="kpi-grid">
        <KpiCard label="Total Distributions" value={inputs.length} sub="Input supply records" icon={Sprout} color="#6e7330" />
        <KpiCard label="Farmers Supplied" value={uniqueFarmers} sub="Unique farmers supported" icon={Users} color="#6e7330" />
        <KpiCard label="Input Products Given" value={distinctItems} sub="Distinct items distributed" icon={Package} color="#6e7330" />
        <KpiCard label="Wards Reached" value={wardsReached} sub="Active wards supplied" icon={MapPin} color="#d97706" />
      </div>
    );
  }

  if (tab === 'farmers') {
    const male = farmers.filter((f) => (f.gender || 'Male') === 'Male').length;
    const female = farmers.filter((f) => f.gender === 'Female').length;
    const totalHa = farmers.reduce((s, f) => s + Number(f.hectares || 0), 0);
    const banked = farmers.filter((f) => f.has_bank_details).length;
    return (
      <div className="kpi-grid">
        <KpiCard label="Total Farmers" value={farmers.length} sub="Registered in field" icon={Users} color="#6e7330" />
        <KpiCard label="Gender Split" value={`${male} M / ${female} F`} sub="Male vs Female farmers" icon={Users} color="#6e7330" />
        <KpiCard label="Total Hectarage" value={`${totalHa.toFixed(2)} ha`} sub="From GPS farm mapping" icon={MapPin} color="#6e7330" />
        <KpiCard label="With Bank Details" value={banked} sub={`${farmers.length - banked} without bank`} icon={DollarSign} color="#d97706" />
      </div>
    );
  }

  if (tab === 'buying') {
    const totalKg = Number(data.analytics.totalWeightKg || 0);
    const totalUsd = Number(data.analytics.totalSpentUsd || 0);
    const avgPrice = totalKg > 0 ? totalUsd / totalKg : 0;
    return (
      <div className="kpi-grid">
        <KpiCard label="Total Purchases" value={purchases.length} sub="Recorded buying batches" icon={ShoppingCart} color="#6e7330" />
        <KpiCard label="Total Weight Bought" value={`${totalKg.toFixed(1)} kg`} sub="All crops combined" icon={Scale} color="#6e7330" />
        <KpiCard label="Total Payouts" value={`$${totalUsd.toFixed(2)}`} sub="Paid to farmers" icon={DollarSign} color="#6e7330" />
        <KpiCard label="Average Price / kg" value={`$${avgPrice.toFixed(2)}`} sub="Weighted average rate" icon={DollarSign} color="#963718" />
      </div>
    );
  }

  if (tab === 'mapping') {
    const totalPoints = mappings.reduce((s, m) => s + Number(m.point_count || 0), 0);
    const uniqueMappedFarmers = new Set(mappings.map((m) => m.farmer_code)).size;
    const pctMapped = farmers.length > 0 ? Math.round((uniqueMappedFarmers / farmers.length) * 100) : 0;
    const citiesCount = new Set(mappings.map((m) => m.resolved_city || m.city).filter(Boolean)).size;
    return (
      <div className="kpi-grid">
        <KpiCard label="Mapped Farms" value={mappings.length} sub="GPS boundaries saved" icon={MapPin} color="#6e7330" />
        <KpiCard label="Total GPS Points" value={totalPoints} sub="Boundary coordinates logged" icon={CheckCircle} color="#6e7330" />
        <KpiCard label="Farmers Covered" value={`${pctMapped}%`} sub={`${uniqueMappedFarmers} of ${farmers.length} farmers`} icon={Users} color="#6e7330" />
        <KpiCard label="Districts Mapped" value={citiesCount} sub="Active mapping cities" icon={MapPin} color="#d97706" />
      </div>
    );
  }

  if (tab === 'training') {
    const uniqueTopics = new Set(trainings.map((t) => t.topic).filter(Boolean)).size;
    const uniqueTrainedFarmers = new Set(trainings.map((t) => t.farmer_code).filter(Boolean)).size;
    const uniqueTrainers = new Set(trainings.map((t) => t.trainer_name).filter(Boolean)).size;
    return (
      <div className="kpi-grid">
        <KpiCard label="Training Sessions" value={trainings.length} sub="Total farmer records" icon={GraduationCap} color="#5e35b1" />
        <KpiCard label="Farmers Trained" value={uniqueTrainedFarmers} sub="Unique farmers reached" icon={Users} color="#6e7330" />
        <KpiCard label="Topics Taught" value={uniqueTopics} sub="From HQ curriculum" icon={CheckCircle} color="#6e7330" />
        <KpiCard label="Active Trainers" value={uniqueTrainers} sub="Field officers conducting sessions" icon={GraduationCap} color="#d97706" />
      </div>
    );
  }

  if (tab === 'processing') {
    const steps = data.processingSteps || [];
    const sum = (id, field) => steps.filter((row) => row.step === id).reduce((total, row) => total + Number(row[field] || 0), 0);
    const loaded = sum('loading', 'qty_in');
    const offloaded = sum('offloading', 'qty_in');
    const oil = sum('oil', 'qty_out');
    const exported = steps.filter((row) => row.step === 'export').length;
    return (
      <div className="kpi-grid">
        <KpiCard label="Loaded" value={`${loaded.toFixed(1)} kg`} sub="Crop put on a vehicle" icon={Factory} color="#6e7330" />
        <KpiCard label="Offloaded" value={`${offloaded.toFixed(1)} kg`} sub="Crop taken off a vehicle" icon={Scale} color="#6e7330" />
        <KpiCard label="Oil collected" value={`${oil.toFixed(1)} L`} sub="From oil extraction" icon={Package} color="#b06820" />
        <KpiCard label="Exports" value={exported} sub="Goods sent out" icon={CheckCircle} color="#6e7330" />
      </div>
    );
  }

  if (tab === 'activities') {
    const farmersVisited = new Set(activities.map((row) => row.farmer_code).filter(Boolean)).size;
    const activityTypes = new Set(activities.map((row) => row.activity_name).filter(Boolean)).size;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todayCount = activities.filter((row) => String(row.activity_date || row.created_at || '').slice(0, 10) === today).length;
    return (
      <div className="kpi-grid">
        <KpiCard label="Field activities" value={activities.length} sub="Work recorded on farmer fields" icon={ClipboardList} color="#b45309" />
        <KpiCard label="Farmers visited" value={farmersVisited} sub="Farmers with at least one activity" icon={Users} color="#6e7330" />
        <KpiCard label="Activity types" value={activityTypes} sub="Planting, weeding, spraying, and others" icon={Sprout} color="#6e7330" />
        <KpiCard label="Recorded today" value={todayCount} sub="Activities dated today" icon={CheckCircle} color="#6e7330" />
      </div>
    );
  }

  return null;
}