import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, FileCheck2, Loader2, PackageCheck, ShieldCheck } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import { createImpactReport, loadImpactTrack, loadInstitutionImpactReport, respondImpactClarification, uploadImpactEvidence, type ImpactReport, type ImpactStockItem } from './i-impacttrack.service';

const field = 'w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2.5 text-sm text-[#2B1A12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]';
const dispositions = ['utilized', 'damaged', 'transferred', 'unaccounted'] as const;

export function InstitutionImpactTrackPage() {
  return <InstitutionDashboardLayout>{() => <ImpactTrackContent />}</InstitutionDashboardLayout>;
}

function ImpactTrackContent() {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const [stock, setStock] = useState<ImpactStockItem[]>([]);
  const [reports, setReports] = useState<ImpactReport[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState('');
  const [reportDetail, setReportDetail] = useState<any>(null);
  const [clarification, setClarification] = useState('');
  const [files, setFiles] = useState<FileList | null>(null);
  const [form, setForm] = useState({ reportDate: new Date().toISOString().slice(0, 10), location: '', description: '', utilized: 0, damaged: 0, transferred: 0, unaccounted: 0, damagedExplanation: '', transferDestination: '', transferExplanation: '', unaccountedExplanation: '' });
  const load = useCallback(async () => {
    try { const result = await loadImpactTrack(); setStock(result.stock); setTotals(result.totals); setReports(result.reports); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load ImpactTrack.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (reportId) void loadInstitutionImpactReport(reportId).then(setReportDetail).catch((e) => setError(e.message)); else setReportDetail(null); }, [reportId]);
  const selectedStock = stock.find((item) => item.contributionId === selected);
  const update = (key: string, value: string | number) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!selectedStock) return;
    setBusy(true); setError('');
    try {
      const consumed = form.utilized + form.damaged + form.transferred + form.unaccounted;
      const left = selectedStock.availableQuantity - consumed;
      if (left < 0) throw new Error('Reported quantities exceed the available stock.');
      const payload = {
        reportDate: form.reportDate, location: form.location, description: form.description,
        needId: selectedStock.needId ?? undefined, needItemId: selectedStock.needItemId ?? undefined,
        itemName: selectedStock.itemName ?? undefined, category: selectedStock.category ?? undefined,
        unit: selectedStock.unit, quantities: { utilized: form.utilized, damaged: form.damaged, transferred: form.transferred, unaccounted: form.unaccounted, inStock: left },
        damagedExplanation: form.damagedExplanation || undefined, transferDestination: form.transferDestination || undefined,
        transferExplanation: form.transferExplanation || undefined, unaccountedExplanation: form.unaccountedExplanation || undefined,
      };
      const result = await createImpactReport(payload, crypto.randomUUID());
      for (const file of Array.from(files ?? [])) await uploadImpactEvidence(result.report?.id ?? result.id, file);
      setFiles(null); setForm((current) => ({ ...current, description: '', utilized: 0, damaged: 0, transferred: 0, unaccounted: 0, damagedExplanation: '', transferDestination: '', transferExplanation: '', unaccountedExplanation: '' }));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to submit report.'); }
    finally { setBusy(false); }
  };
  const respond = async (id: string) => { try { setBusy(true); await respondImpactClarification(id, clarification); setClarification(''); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to send clarification.'); } finally { setBusy(false); } };
  return <div className="space-y-6">
    <header className="rounded-3xl border border-[#EBD4C6] bg-[#FCF4EE] p-6 sm:p-8">
      <div className="flex items-start gap-3"><span className="rounded-2xl bg-[#E9B68F] p-3 text-[#3A2016]"><ShieldCheck /></span><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#B85F38]">Accountability</p><h1 className="mt-1 font-display text-3xl">ImpactTrack</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#8A6A5C]">Record how received goods are used. Stock is counted only after receipt is confirmed, and every report is reviewed.</p></div></div>
    </header>
    {error && <p role="alert" className="rounded-xl border border-[var(--hridaya-error-border)] bg-[var(--hridaya-error-bg)] p-3 text-sm text-[var(--hridaya-error-text)]">{error}</p>}
    {reportId && reportDetail ? <Card className="space-y-4 p-5"><button className="inline-flex items-center gap-2 text-sm font-semibold" onClick={() => navigate('/institution/impacttrack')}><ArrowLeft size={16}/>Back to ImpactTrack</button><h2 className="font-display text-2xl">Report details</h2><p>{reportDetail.report?.description}</p><p>{reportDetail.report?.location} · {new Date(reportDetail.report?.reportDate).toLocaleDateString()}</p><p>Status: {reportDetail.report?.status} · {reportDetail.report?.verificationLevel}</p><p className="text-sm">Quantities: {JSON.stringify(reportDetail.report?.quantities)}</p>{reportDetail.report?.clarificationRequest && <div className="space-y-2"><p className="text-sm">Admin requested: {reportDetail.report.clarificationRequest}</p><textarea className={field} value={clarification} onChange={(e) => setClarification(e.target.value)} placeholder="Your response"/><Button disabled={busy || clarification.trim().length < 3} onClick={() => void respond(reportId)}>Send clarification</Button></div>}</Card> : <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['Received',totals.received],['Reserved',totals.reserved],['Approved / consumed',totals.consumed],['Available',totals.available]].map(([label,value])=><Card key={label} className="p-4"><p className="text-xs text-[#8A6A5C]">{label}</p><p className="mt-1 text-2xl font-bold">{value ?? 0}</p></Card>)}</div>
      <Card className="space-y-3 p-5"><h2 className="flex items-center gap-2 font-display text-xl"><PackageCheck size={20}/>Contribution stock</h2>{stock.length === 0 ? <p className="text-sm text-[#8A6A5C]">No receipt-confirmed goods are available for reporting.</p> : stock.map((item)=><div key={item.contributionId} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EBD4C6] pt-3 text-sm"><span>{item.itemName ?? 'Received goods'} · {item.receivedQuantity} {item.unit} received</span><strong>{item.availableQuantity} available</strong></div>)}</Card>
      <Card className="p-5"><h2 className="mb-4 font-display text-xl">Submit a utilisation report</h2><form className="grid gap-3 md:grid-cols-2" onSubmit={(e)=>void submit(e)}><select className={field} required value={selected} onChange={(e)=>setSelected(e.target.value)}><option value="">Choose stock item</option>{stock.filter((item)=>item.availableQuantity>0).map((item)=><option key={item.contributionId} value={item.contributionId}>{item.itemName ?? 'Goods'} — {item.availableQuantity} {item.unit} available</option>)}</select><input aria-label="Activity date" type="date" className={field} value={form.reportDate} onChange={(e)=>update('reportDate',e.target.value)} required/><input aria-label="Location" className={field} placeholder="Distribution location" value={form.location} onChange={(e)=>update('location',e.target.value)} required/><input aria-label="Activity description" className={field} placeholder="Describe the activity" value={form.description} onChange={(e)=>update('description',e.target.value)} required/><div className="grid grid-cols-2 gap-2 md:col-span-2">{dispositions.slice(0,4).map((key)=><label key={key} className="text-xs capitalize text-[#8A6A5C]">{key}<input className={field} type="number" min="0" step="0.01" value={form[key]} onChange={(e)=>update(key,Number(e.target.value))}/></label>)}</div>{form.damaged>0&&<input className={field} placeholder="Explain damaged goods" value={form.damagedExplanation} onChange={(e)=>update('damagedExplanation',e.target.value)} required/>}{form.transferred>0&&<><input className={field} placeholder="Transfer destination" value={form.transferDestination} onChange={(e)=>update('transferDestination',e.target.value)} required/><input className={field} placeholder="Explain the transfer and authorization" value={form.transferExplanation} onChange={(e)=>update('transferExplanation',e.target.value)} required/></>}{form.unaccounted>0&&<input className={field} placeholder="Explain unaccounted quantity" value={form.unaccountedExplanation} onChange={(e)=>update('unaccountedExplanation',e.target.value)} required/>}<div className="md:col-span-2 rounded-xl border border-[var(--hridaya-warning-border)] bg-[var(--hridaya-warning-bg)] p-3 text-xs text-[var(--hridaya-warning-text)]"><AlertTriangle className="mr-1 inline text-[var(--hridaya-warning-icon)]" size={14}/>Do not upload beneficiary names, faces of children, identity documents, phone numbers, or other personal records. Upload photos of goods or distribution arrangements only.</div><label className="text-xs text-[#8A6A5C] md:col-span-2">Supporting evidence (PDF, JPG or PNG; up to 5 MB each)<input className={`${field} mt-1`} type="file" accept=".pdf,.jpg,.jpeg,.png" multiple onChange={(e)=>setFiles(e.target.files)}/></label><Button disabled={busy||!selectedStock} className="md:col-span-2">{busy?<><Loader2 className="mr-2 inline animate-spin" size={16}/>Submitting…</>:'Submit report'}</Button></form></Card>
      <Card className="space-y-3 p-5"><h2 className="font-display text-xl">Report history</h2>{reports.length===0?<p className="text-sm text-[#8A6A5C]">No reports yet.</p>:reports.map((report)=><div key={report.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EBD4C6] pt-3"><div><p className="font-semibold">{report.description}</p><p className="text-xs text-[#8A6A5C]">{report.location} · {new Date(report.reportDate).toLocaleDateString()} · {report.status}</p>{report.reviewFlags?.length>0&&<p className="text-xs text-amber-800">Review flags: {report.reviewFlags.join(', ')}</p>}</div>{report.clarificationRequest&&<div className="basis-full rounded-lg bg-amber-50 p-3 text-sm">{report.clarificationRequest}<textarea className={`${field} mt-2`} value={clarification} onChange={(e)=>setClarification(e.target.value)} placeholder="Respond to clarification"/><Button className="mt-2" disabled={busy||clarification.trim().length<3} onClick={()=>void respond(report.id)}>Respond</Button></div>}<span className="inline-flex items-center gap-2 text-xs"><span className="inline-flex items-center gap-1"><FileCheck2 size={14}/>{report.verificationLevel}</span><button type="button" className="font-semibold text-[#B85F38] underline" onClick={()=>navigate(`/institution/impacttrack/reports/${report.id}`)}>Details</button></span></div>)}</Card>
    </>}
  </div>;
}
