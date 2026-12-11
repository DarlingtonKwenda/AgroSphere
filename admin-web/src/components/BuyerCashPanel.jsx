import { useState } from 'react';
import { api } from '../api';
import ListPager, { usePagedRows } from './ListPager';
import { cashPosition, localWhen, money, summarizeFloat } from '../utils/buyerCash';
import { isFinalHubName } from '../utils/aggregation';

function localStamp() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function BuyerCashPanel({ floats = [], purchases = [], cities = [], agents = [], city = 'ALL', onChanged }) {
  const districts = cities.filter((name) => name && !isFinalHubName(name));
  const people = [...new Map(agents.map((agent) => [String(agent.full_name || agent.username || '').trim(), agent])).keys()].filter(Boolean);
  const lockedDistrict = city !== 'ALL' && !isFinalHubName(city) ? city : '';
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [issuedAt, setIssuedAt] = useState(localStamp);
  const [issueCity, setIssueCity] = useState(lockedDistrict || districts[0] || '');
  const [issuedTo, setIssuedTo] = useState(people[0] || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const position = cashPosition(floats, purchases);
  const page = usePagedRows(floats, `${city}|${floats.length}`);
  const chosenCity = lockedDistrict || issueCity;

  const issue = async (event) => {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      const res = await api('/api/admin/floats', {
        method: 'POST',
        body: JSON.stringify({ issued_to: issuedTo, city: chosenCity, amount: Number(amount), notes, issued_at: issuedAt }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not issue buying cash.');
      setAmount('');
      setNotes('');
      setMessage(`Issued ${money(amount)} to ${issuedTo} for ${chosenCity}. Their purchases after this time count against it.`);
      if (onChanged) onChanged();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  const recordReturn = async (float, summary, entered) => {
    const amountReturned = Number(entered);
    if (!Number.isFinite(amountReturned) || amountReturned < 0) {
      setMessage('Enter the cash brought back. Use 0 if none came back.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const res = await api(`/api/admin/floats/${float.id}/return`, {
        method: 'PUT',
        body: JSON.stringify({ amount_returned: amountReturned }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not record the cash brought back.');
      const short = Math.max(0, summary.due - amountReturned);
      const who = float.issued_to || float.city;
      setMessage(short > 0.009
        ? `${who} brought back ${money(amountReturned)}. ${money(short)} was not returned.`
        : `${who} brought back ${money(amountReturned)}. The cash issue is closed.`);
      if (onChanged) onChanged();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={position.shortage > 0 || position.overspend > 0 ? { borderColor: '#fca5a5', background: '#fff1f2' } : undefined}>
      <h3 style={{ marginBottom: 6 }}>Buyer cash</h3>
      <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
        Give cash to a person, and record the district they are going to. Their purchases in that district reduce what they must bring back.
        {position.openCount > 0 ? ` ${money(position.openDue)} is still with ${position.openCount} buyer${position.openCount === 1 ? '' : 's'}.` : ''}
        {position.shortage > 0 ? ` ${money(position.shortage)} was kept and not brought back.` : ''}
        {position.overspend > 0 ? ` Spending went past the cash issued by ${money(position.overspend)}.` : ''}
      </p>

      <form onSubmit={issue} className="inline-form">
        <select className="inline-input" value={issuedTo} onChange={(e) => setIssuedTo(e.target.value)}>
          <option value="">Person</option>
          {people.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <select className="inline-input" value={chosenCity} onChange={(e) => setIssueCity(e.target.value)} disabled={Boolean(lockedDistrict)}>
          <option value="">District they are going to</option>
          {districts.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <input className="inline-input" type="number" min="0.01" step="0.01" placeholder="Cash issued ($)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="inline-input" type="datetime-local" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} />
        <input className="inline-input" placeholder="Note, optional" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button className="btn-sm-green" type="submit" disabled={busy}>Issue cash</button>
      </form>
      {message && <p style={{ fontSize: 13, fontWeight: 700, marginTop: -4, marginBottom: 12 }}>{message}</p>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Given to</th><th>Issued</th><th>From</th><th>Spent</th><th>Must bring back</th><th>Brought back</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {page.pageRows.map((float) => {
              const summary = summarizeFloat(float, purchases);
              const problem = summary.shortage > 0.009 || summary.overspend > 0.009;
              return (
                <tr key={float.id} style={problem ? { background: '#fee2e2' } : undefined}>
                  <td>
                    <strong>{float.issued_to || 'District issue'}</strong>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>Going to {float.city}</div>
                    {float.notes ? <div style={{ fontSize: 12, color: '#6b7280' }}>{float.notes}</div> : null}
                  </td>
                  <td>{money(summary.issued)}</td>
                  <td>{localWhen(float.issued_at)}</td>
                  <td>{money(summary.spent)}</td>
                  <td style={{ fontWeight: 800, color: summary.due > 0.009 ? '#92400e' : '#166534' }}>{money(summary.due)}</td>
                  <td>{summary.closed ? money(summary.returned) : '—'}</td>
                  <td style={{ fontWeight: 800, color: problem ? '#991b1b' : undefined }}>
                    {summary.overspend > 0.009 && `Overspent ${money(summary.overspend)}. `}
                    {summary.shortage > 0.009 && `Kept ${money(summary.shortage)}`}
                    {!problem && (summary.closed ? 'Returned' : 'Still out')}
                  </td>
                  <td>
                    {!summary.closed && (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          recordReturn(float, summary, event.currentTarget.returned.value);
                        }}
                        style={{ display: 'flex', gap: 6, alignItems: 'center' }}
                      >
                        <input
                          name="returned"
                          className="inline-input"
                          type="number"
                          min="0"
                          step="0.01"
                          defaultValue={summary.due.toFixed(2)}
                          aria-label={`Cash ${float.issued_to || float.city} brought back`}
                          style={{ width: 100 }}
                        />
                        <button type="submit" className="btn-sm-green" disabled={busy}>Cash brought back</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
            {floats.length === 0 && <tr><td colSpan="8">No buying cash has been issued yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListPager state={page} />

      {page.pageRows.map((float) => {
        const summary = summarizeFloat(float, purchases);
        if (summary.lines.length === 0) return null;
        return (
          <div key={`lines-${float.id}`} style={{ marginTop: 14 }}>
            <strong style={{ fontSize: 13 }}>{float.issued_to || float.city} spending in {float.city}</strong>
            <div className="table-wrap" style={{ marginTop: 6 }}>
              <table>
                <thead><tr><th>Day</th><th>Ward</th><th>Purchases</th><th>Paid to farmers</th></tr></thead>
                <tbody>
                  {summary.lines.map((line) => (
                    <tr key={`${float.id}-${line.day}-${line.ward}`}>
                      <td>{line.day}</td>
                      <td>{line.ward}</td>
                      <td>{line.count}</td>
                      <td><strong>{money(line.usd)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
