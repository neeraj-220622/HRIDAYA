import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import api from '../../services/api';
import type { InstitutionContribution } from './i-contribution.types';

const DEFAULT_MESSAGE = 'Thank you for being a part of our journey. Your contribution has made a meaningful difference to our community. We truly appreciate your kindness and support.';
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
type SharedUpdate = { id: string; thankYouMessage: string; evidenceId: string; createdAt: string };

export function ShareImpactModal({ contribution, onClose, onSent }: { contribution: InstitutionContribution; onClose: () => void; onSent: () => Promise<void> }) {
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const [photo, setPhoto] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [updates, setUpdates] = useState<SharedUpdate[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const idempotencyKey = useRef<string | null>(null);

  useEffect(() => {
    if (!photo) { setPreviewUrl(''); return; }
    const url = URL.createObjectURL(photo);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const loadHistory = async () => {
    try {
      const response = await api.get(`/institutions/contributions/${contribution.id}/impact-updates`);
      setUpdates(response.data.data.updates ?? []);
    } catch { setError('Previous updates could not be loaded. You can still share a new update.'); }
    finally { setLoadingHistory(false); }
  };
  useEffect(() => { void loadHistory(); }, [contribution.id]);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    void Promise.all(updates.map(async (update) => {
      try {
        const response = await api.get<Blob>(`/institutions/impact-update-evidence/${update.evidenceId}`, { responseType: 'blob' });
        const url = URL.createObjectURL(response.data);
        urls.push(url);
        return [update.id, url] as const;
      } catch { return null; }
    })).then((results) => { if (active) setImageUrls(Object.fromEntries(results.filter((item): item is readonly [string, string] => item !== null))); });
    return () => { active = false; urls.forEach(URL.revokeObjectURL); };
  }, [updates]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!photo) { setError('Choose a JPG or PNG photograph to share.'); return; }
    if (photo.size <= 0 || photo.size > MAX_PHOTO_BYTES) { setError('Choose an image smaller than 5 MB.'); return; }
    if (!['image/jpeg', 'image/png'].includes(photo.type)) { setError('Only JPG and PNG photographs are supported.'); return; }
    try {
      setBusy(true); setError(''); setSuccess('');
      const body = new FormData();
      body.append('evidenceFile', photo);
      body.append('thankYouMessage', message);
      idempotencyKey.current ??= crypto.randomUUID();
      await api.post(`/institutions/contributions/${contribution.id}/impact-updates`, body, {
        timeout: 30000,
        headers: { 'Content-Type': undefined, 'Idempotency-Key': idempotencyKey.current },
      });
      idempotencyKey.current = null;
      setPhoto(null); setMessage(DEFAULT_MESSAGE);
      setSuccess('Your thank-you update was sent to this contribution’s donor.');
      await loadHistory();
      await onSent();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to share this impact update.');
    } finally { setBusy(false); }
  };

  const recipient = contribution.sourceType === 'COMMUNITY' && contribution.communityName
    ? `${contribution.communityName}’s authorised representative`
    : contribution.donorName;

  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#2B1A12]/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="share-impact-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[#EBD4C6] bg-[#FCF4EE] p-5 shadow-[0_12px_48px_rgba(43,26,18,0.24)] sm:rounded-3xl sm:p-7">
      <div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-widest text-[#B85F38]">A personal note</p><h2 id="share-impact-title" className="mt-1 font-display text-2xl text-[#2B1A12]">Share an impact update</h2></div><button type="button" aria-label="Close Share Impact" onClick={onClose} className="rounded-full p-2 text-[#6E5043] hover:bg-[#F2D9C9]"><X size={18}/></button></div>
      <p className="mt-3 rounded-xl bg-[#F6E8DF] p-3 text-sm text-[#3A2016]">This update will go to <strong>{recipient}</strong> for <strong>{contribution.itemName || contribution.needTitle}</strong>, {contribution.receivedQuantity} {contribution.unit} received.</p>
      <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-3">
        <label className="block text-xs font-semibold text-[#3A2016]">Photograph of the donated goods in use<input type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" required className="mt-1 block w-full rounded-xl border border-[#EBD4C6] bg-white p-3 text-sm" onChange={(event) => { setPhoto(event.target.files?.[0] ?? null); idempotencyKey.current = null; setError(''); }}/><span className="mt-1 block font-normal text-[#8A6A5C]">JPG or PNG, up to 5 MB. Please avoid identifiable beneficiary faces and private records.</span></label>
        {previewUrl && <img src={previewUrl} alt="Preview of the photograph for the donor" className="max-h-72 w-full rounded-2xl border border-[#EBD4C6] object-contain bg-[#F6E8DF]"/>}
        {!previewUrl && <div className="flex items-center gap-2 rounded-2xl border border-dashed border-[#D9BBA8] bg-[#F6E8DF]/65 p-4 text-xs text-[#8A6A5C]"><ImagePlus size={18}/>Your selected photo will appear here.</div>}
        <label className="block text-xs font-semibold text-[#3A2016]">Thank-you message<textarea maxLength={1000} rows={4} value={message} onChange={(event) => { setMessage(event.target.value); idempotencyKey.current = null; }} placeholder={DEFAULT_MESSAGE} className="mt-1 w-full rounded-xl border border-[#EBD4C6] bg-white px-3 py-2.5 text-sm leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"/><span className="mt-1 block font-normal text-[#8A6A5C]">Leave blank to send the default message. You can edit it before sending.</span></label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
        {success && <p role="status" className="rounded-lg bg-[#E7F1E7] p-2 text-sm text-[#244A2A]">{success}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[#EBD4C6] pt-3"><button type="button" disabled={busy} onClick={onClose} className="rounded-full border border-[#EBD4C6] px-5 py-2.5 text-sm font-semibold text-[#3A2016]">Cancel</button><button type="submit" disabled={busy || !photo} className="inline-flex items-center gap-2 rounded-full bg-[#3A2016] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy && <Loader2 size={16} className="animate-spin"/>}{busy ? 'Sending…' : 'Send update'}</button></div>
      </form>
      <div className="mt-5 border-t border-[#EBD4C6] pt-4"><h3 className="font-display text-lg">Earlier updates for this contribution</h3>{loadingHistory ? <p role="status" className="mt-2 text-xs text-[#8A6A5C]">Loading update history…</p> : updates.length === 0 ? <p className="mt-2 text-xs text-[#8A6A5C]">No previous updates have been shared.</p> : <ol className="mt-2 space-y-3">{updates.map((update) => <li key={update.id} className="grid gap-3 rounded-xl border border-[#EBD4C6] bg-white/60 p-3 sm:grid-cols-[140px_1fr]">{imageUrls[update.id] && <img src={imageUrls[update.id]} alt="Previously shared donation impact" className="h-28 w-full rounded-lg object-cover"/>}<div><time className="text-[11px] text-[#8A6A5C]">{new Date(update.createdAt).toLocaleString()}</time><p className="mt-1 text-sm">{update.thankYouMessage}</p></div></li>)}</ol>}</div>
    </section>
  </div>;
}
