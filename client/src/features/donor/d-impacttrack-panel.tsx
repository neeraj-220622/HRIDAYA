import { useEffect, useState } from 'react';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import api from '../../services/api';

type ImpactEvidence = { id: string; originalFileName: string; mimeType: string };
type ImpactReport = { id: string; reportDate: string; location: string; description: string; status: string; verificationLevel: string; quantities: Record<string, number>; riskFlags: string[]; evidence: ImpactEvidence[] };

export function DonorImpactTrackPanel({ donationId }: { donationId: string }) {
  const [data, setData] = useState<{ contribution: { receivedQuantity?: number; unit: string }; reports: ImpactReport[] } | null>(null);
  const [concerns, setConcerns] = useState<Array<{id:string;donationId:string;description:string;status:string;resolution?:string|null}>>([]);
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [concern, setConcern] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void api.get(`/donations/${donationId}/utilisation`).then((r) => { if (live) setData(r.data.data); })
      .catch(() => { if (live) setMessage('ImpactTrack information is temporarily unavailable.'); });
    return () => { live = false; };
  }, [donationId]);
  useEffect(() => { let live = true; void api.get('/donations/concerns/my').then((r) => { if (live) setConcerns(r.data.data.concerns ?? []); }).catch(() => undefined); return () => { live = false; }; }, [donationId]);

  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    const files = data?.reports.flatMap((report) => report.evidence) ?? [];
    void Promise.all(files.map(async (file) => {
      try {
        const response = await api.get<Blob>(`/donations/utilisation-evidence/${file.id}`, { responseType: 'blob' });
        const url = URL.createObjectURL(response.data);
        urls.push(url);
        return [file.id, url] as const;
      } catch { return null; }
    })).then((items) => {
      if (live) setEvidenceUrls(Object.fromEntries(items.filter((item): item is readonly [string, string] => item !== null)));
    });
    return () => { live = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [data]);

  const submitConcern = async () => {
    if (concern.trim().length < 10) return;
    try {
      setBusy(true);
      await api.post(`/donations/${donationId}/utilisation-concerns`, { description: concern });
      setConcern('');
      setMessage('Your concern has been sent to the HRIDAYA review team.');
    } catch { setMessage('Unable to send your concern right now. Please try again.'); }
    finally { setBusy(false); }
  };

  if (!data && !message) return <p role="status" className="text-sm text-[#8A6A5C]">Loading utilisation history…</p>;
  return <section className="space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4" aria-label="ImpactTrack utilisation">
    <div className="flex items-center gap-2"><ShieldCheck className="text-[#B85F38]" size={18}/><h3 className="font-display text-lg">ImpactTrack</h3></div>
    <p className="text-xs text-[#8A6A5C]">Receipt confirmation makes items eligible for tracking; it does not mean they have already been used. Verification levels show whether a report is institution reported, evidence reviewed, independently corroborated, or physically verified.</p>
    {message && <p role="status" className="text-sm text-[#3A2016]">{message}</p>}
    {data?.reports.map((report) => <article key={report.id} className="space-y-2 border-t border-[#EBD4C6] pt-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><strong>{report.location} · {new Date(report.reportDate).toLocaleDateString()}</strong><span className="rounded-full bg-[#F2D9C9] px-2 py-1 text-xs">{report.status} · {report.verificationLevel.replace(/_/g, ' ')}</span></div>
      <p>{report.description}</p>
      <p className="text-xs text-[#8A6A5C]">Utilised {report.quantities.utilized}; damaged {report.quantities.damaged}; transferred {report.quantities.transferred}; currently reported in stock {report.quantities.inStock} {data.contribution.unit}.</p>
      {report.riskFlags?.length > 0 && <p className="flex gap-1 text-xs text-[var(--hridaya-warning-icon)]"><AlertCircle size={14}/>{report.riskFlags.join(', ')}</p>}
      {report.evidence.map((file) => evidenceUrls[file.id] && <a key={file.id} className="mr-3 text-xs font-semibold text-[#B85F38] underline" href={evidenceUrls[file.id]} target="_blank" rel="noreferrer">View {file.originalFileName}</a>)}
    </article>)}
    {data?.reports.length === 0 && <p className="text-sm text-[#8A6A5C]">No utilisation reports have been submitted yet.</p>}
    {concerns.filter((item) => item.donationId === donationId).map((item) => <p key={item.id} className="rounded-lg bg-[#F2D9C9] p-2 text-xs">Your concern: {item.status.replace(/_/g, ' ')}{item.resolution ? ` · ${item.resolution}` : ''}</p>)}
    <div className="space-y-2 border-t border-[#EBD4C6] pt-3"><label className="block text-xs font-semibold">Raise a concern<textarea className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-white p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]" value={concern} onChange={(e) => setConcern(e.target.value)} minLength={10} maxLength={1500} placeholder="Tell us what seems inconsistent (at least 10 characters)."/></label><button type="button" disabled={busy || concern.trim().length < 10} onClick={() => void submitConcern()} className="rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">{busy ? 'Sending…' : 'Send concern'}</button></div>
  </section>;
}
