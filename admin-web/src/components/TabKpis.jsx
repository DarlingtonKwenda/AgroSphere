import {
  Users,
  Scale,
  DollarSign,
  ShoppingCart,
  MapPin,
  GraduationCap,
  CheckCircle,
  Package,
  Truck,
  AlertTriangle,
  Sprout,
  ClipboardList,
} from 'lucide-react';
import { cleaningShares, computeAggregation } from '../utils/aggregation';
import { cashPosition, money } from '../utils/buyerCash';

function KpiCard({ label, value, sub, icon: Icon, color = '#245c3c' }) {
  return (
    <div className="kpi-card">
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        <Icon size={20} color={color} />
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
  const aggregation = computeAggregation({
    purchases,
    farmers,
    loadings: data.loadings || [],
    offloads: data.offloads || [],
    cleanings: data.cleanings || [],
    extractions: data.extractions || [],
    dispatches: data.dispatches || [],
  });

  if (tab === 'overview') {
    const cash = cashPosition(data.buyerFloats || [], data.cashPurchases || purchases);
    const cashProblem = cash.shortage > 0.009 || cash.overspend > 0.009;
    const split = cleaningShares(data.cleanings || []);
    return (
      <div className="kpi-grid">
        <KpiCard label="Registered Farmers" value={data.analytics.totalFarmers} sub={`${data.analytics.totalMappings} GPS mapped farms`} icon={Users} color="#245c3c" />
        <KpiCard label="Produce Purchased" value={`${Number(data.analytics.totalWeightKg || 0).toFixed(1)} kg`} sub={`Across ${data.analytics.totalPurchases} transactions`} icon={Scale} color="#1565c0" />
        <KpiCard label="Total Payouts" value={`$${Number(data.analytics.totalSpentUsd || 0).toFixed(2)}`} sub="Paid to field farmers" icon={DollarSign} color="#16a34a" />
        <KpiCard label="Inputs & Training" value={inputs.length + trainings.length} sub={`${inputs.length} input supplies • ${trainings.length} trainings`} icon={Sprout} color="#047857" />
        <KpiCard label="Clean product" value={`${split.cleanPct.toFixed(2)}%`} sub={`${split.clean.toFixed(1)} kg of ${split.input.toFixed(1)} kg cleaned`} icon={CheckCircle} color="#047857" />
        <KpiCard label="Stones" value={`${split.stonesPct.toFixed(2)}%`} sub={`${split.stones.toFixed(1)} kg taken out`} icon={AlertTriangle} color="#b45309" />
        <KpiCard label="Chaff" value={`${split.chaffPct.toFixed(2)}%`} sub={`${split.chaff.toFixed(1)} kg taken out`} icon={Package} color="#6b7280" />
        {(cash.openDue > 0.009 || cashProblem) && (
          <KpiCard
            label={cash.shortage > 0.009 ? 'Cash not brought back' : 'Cash still with buyers'}
            value={money(cash.shortage > 0.009 ? cash.shortage : cash.openDue)}
            sub={cash.shortage > 0.009 ? 'Recorded as kept by the buyer' : `${cash.openCount} open cash issue${cash.openCount === 1 ? '' : 's'}`}
            icon={AlertTriangle}
            color={cashProblem ? '#dc2626' : '#d97706'}
          />
        )}
      </div>
    );
  }

  if (tab === 'inputs') {
    const uniqueFarmers = new Set(inputs.map((i) => i.farmer_code).filter(Boolean)).size;
    const distinctItems = new Set(inputs.map((i) => i.input_name).filter(Boolean)).size;
    const wardsReached = new Set(inputs.map((i) => i.ward).filter(Boolean)).size;
    return (
      <div className="kpi-grid">
        <KpiCard label="Total Distributions" value={inputs.length} sub="Input supply records" icon={Sprout} color="#047857" />
        <KpiCard label="Farmers Supplied" value={uniqueFarmers} sub="Unique farmers supported" icon={Users} color="#245c3c" />
        <KpiCard label="Input Products Given" value={distinctItems} sub="Distinct items distributed" icon={Package} color="#1565c0" />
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
        <KpiCard label="Total Farmers" value={farmers.length} sub="Registered in field" icon={Users} color="#245c3c" />
        <KpiCard label="Gender Split" value={`${male} M / ${female} F`} sub="Male vs Female farmers" icon={Users} color="#1d63b8" />
        <KpiCard label="Total Hectarage" value={`${totalHa.toFixed(2)} ha`} sub="From GPS farm mapping" icon={MapPin} color="#16a34a" />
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
        <KpiCard label="Total Purchases" value={purchases.length} sub="Recorded buying batches" icon={ShoppingCart} color="#245c3c" />
        <KpiCard label="Total Weight Bought" value={`${totalKg.toFixed(1)} kg`} sub="All crops combined" icon={Scale} color="#1565c0" />
        <KpiCard label="Total Payouts" value={`$${totalUsd.toFixed(2)}`} sub="Paid to farmers" icon={DollarSign} color="#16a34a" />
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
        <KpiCard label="Mapped Farms" value={mappings.length} sub="GPS boundaries saved" icon={MapPin} color="#1565c0" />
        <KpiCard label="Total GPS Points" value={totalPoints} sub="Boundary coordinates logged" icon={CheckCircle} color="#245c3c" />
        <KpiCard label="Farmers Covered" value={`${pctMapped}%`} sub={`${uniqueMappedFarmers} of ${farmers.length} farmers`} icon={Users} color="#16a34a" />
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
        <KpiCard label="Farmers Trained" value={uniqueTrainedFarmers} sub="Unique farmers reached" icon={Users} color="#245c3c" />
        <KpiCard label="Topics Taught" value={uniqueTopics} sub="From HQ curriculum" icon={CheckCircle} color="#1565c0" />
        <KpiCard label="Active Trainers" value={uniqueTrainers} sub="Field officers conducting sessions" icon={GraduationCap} color="#d97706" />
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
        <KpiCard label="Farmers visited" value={farmersVisited} sub="Farmers with at least one activity" icon={Users} color="#245c3c" />
        <KpiCard label="Activity types" value={activityTypes} sub="Planting, weeding, spraying, and others" icon={Sprout} color="#047857" />
        <KpiCard label="Recorded today" value={todayCount} sub="Activities dated today" icon={CheckCircle} color="#1565c0" />
      </div>
    );
  }

  if (tab === 'aggregation') {
    const leftBuying = aggregation.wardRows.reduce((sum, row) => sum + Math.max(0, row.leftAtCollectionKg), 0);
    const leftWards = (aggregation.hubRows || []).reduce((sum, row) => sum + Math.max(0, row.leftAtWardHubKg), 0);
    const tripShort = aggregation.tripWarnings.filter((row) => row.kind === 'shortage');
    const loadingShort = tripShort.filter((row) => row.stage === 'loading').length;
    const offloadShort = tripShort.filter((row) => row.stage !== 'loading').length;
    const cleaningHigh = (aggregation.cleaningWarnings || []).length;
    const shortageKg = tripShort.reduce((sum, row) => sum + Number(row.shortage_kg || 0), 0);
    const redCount = loadingShort + offloadShort + cleaningHigh;
    const oilLeft = aggregation.finals.reduce((sum, row) => sum + Math.max(0, row.oilLeft), 0);
    const oilLocal = aggregation.finals.reduce((sum, row) => sum + Number(row.oilLocal || 0), 0);
    const oilExternal = aggregation.finals.reduce((sum, row) => sum + Number(row.oilExternal || 0), 0);
    return (
      <div className="kpi-grid">
        <KpiCard label="Left at buying points" value={`${leftBuying.toFixed(1)} kg`} sub="Bought and not yet loaded" icon={Scale} color="#d97706" />
        <KpiCard label="Left at ward hubs" value={`${leftWards.toFixed(1)} kg`} sub="Combined weight not yet sent to a final hub" icon={Truck} color="#245c3c" />
        <KpiCard label="Red warnings" value={redCount} sub={redCount > 0 ? `${loadingShort} loading • ${offloadShort} offload • ${cleaningHigh} cleaning • ${shortageKg.toFixed(1)} kg short` : 'No shortage or excessive cleaning loss'} icon={AlertTriangle} color={redCount > 0 ? '#dc2626' : '#16a34a'} />
        <KpiCard label="Oil still at hub" value={`${oilLeft.toFixed(1)} L`} sub={`${oilLocal.toFixed(1)} L local • ${oilExternal.toFixed(1)} L external`} icon={Package} color="#1565c0" />
      </div>
    );
  }

  return null;
}