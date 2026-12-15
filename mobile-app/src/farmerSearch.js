import { useEffect, useState } from 'react';
import { API_URL } from './sync';

const DISTRICT_ALIASES = [
  ['murewa', 'murehwa'],
  ['ump', 'uzumba-maramba-pfungwe'],
];

export function sameDistrict(a, b) {
  const left = String(a || '').trim().toLowerCase();
  const right = String(b || '').trim().toLowerCase();
  if (!right) return true;
  if (left === right) return true;
  const group = DISTRICT_ALIASES.find((names) => names.includes(right));
  return Boolean(group && group.includes(left));
}

export function useRemoteFarmers(query, city = '') {
  const [remote, setRemote] = useState([]);
  const q = String(query || '').trim();

  useEffect(() => {
    if (q.length < 2) {
      setRemote([]);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q });
        if (city) params.set('city', city);
        const res = await fetch(`${API_URL}/api/farmers/search?${params.toString()}`);
        if (!res.ok) return;
        const rows = await res.json();
        if (!cancelled) setRemote(Array.isArray(rows) ? rows : []);
      } catch {
        if (!cancelled) setRemote([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, city]);

  return remote;
}

export function mergeFarmers(local, remote) {
  const seen = new Set(local.map((farmer) => farmer.farmer_code));
  return [
    ...local,
    ...remote.filter((farmer) => farmer.farmer_code && !seen.has(farmer.farmer_code)),
  ];
}
