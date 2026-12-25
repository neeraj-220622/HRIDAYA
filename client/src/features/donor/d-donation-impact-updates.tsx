import { useEffect, useState } from 'react';
import { HeartHandshake, Loader2, X } from 'lucide-react';
import api from '../../services/api';

type ImpactUpdate = { id: string; donationId: string; thankYouMessage: string; evidenceId: string; createdAt: string };
type ImpactUpdatesResponse = { contribution: { id: string; institutionName: string; itemName: string; quantity: number; unit: string }; updates: ImpactUpdate[] };

export function DonorDonationImpactUpdates({ donationId }: { donationId: string }) {
  const [data, setData] = useState<ImpactUpdatesResponse | null>(null);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [unavailableImages, setUnavailableImages] = useState<string[]>([]);
  const [largeImage, setLargeImage] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    void api.get(`/donations/${donationId}/impact-updates`).then((response) => {
      if (active) setData(response.data.data);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [donationId]);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    void Promise.all((data?.updates ?? []).map(async (update) => {
      try {
        const response = await api.get<Blob>(`/donations/impact-update-evidence/${update.evidenceId}`, { responseType: 'blob' });
        const objectUrl = URL.createObjectURL(response.data);
        urls.push(objectUrl);
        return [update.id, objectUrl] as const;
      } catch { return [update.id, null] as const; }
    })).then((results) => {
      if (!active) return;
      setImageUrls(Object.fromEntries(results.filter((item): item is readonly [string, string] => item[1] !== null)));
      setUnavailableImages(results.filter((item) => item[1] === null).map(([id]) => id));
    });
    return () => { active = false; urls.forEach(URL.revokeObjectURL); };
  }, [data]);

  if (error) return <section className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs text-[#8A6A5C]">Thank-you updates are temporarily unavailable. Please try again later.</section>;
  if (!data) return <section role="status" className="flex items-center gap-2 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs text-[#8A6A5C]"><Loader2 className="h-4 w-4 animate-spin"/>Loading institution updates…</section>;
  if (data.updates.length === 0) return <section className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4"><p className="text-xs text-[#8A6A5C]">Waiting for an update from the institution.</p></section>;

  return <section aria-label="Thank-you updates from the institution" className="space-y-4 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 sm:p-5">
    <div className="flex items-center gap-2"><HeartHandshake className="h-5 w-5 text-[#B85F38]" aria-hidden="true"/><h3 className="font-display text-xl text-[#2B1A12]">A message from {data.contribution.institutionName}</h3></div>
    <p className="text-xs text-[#8A6A5C]">For your {data.contribution.quantity} {data.contribution.unit} contribution of {data.contribution.itemName}.</p>
    <p className="text-[11px] text-[#8A6A5C]">This photo and note were shared by the institution. They are not independent or physical verification.</p>
    <ol className="space-y-4">{data.updates.map((update) => <li key={update.id} className="grid gap-3 border-t border-[#EBD4C6] pt-4 sm:grid-cols-[minmax(180px,240px)_1fr]">
      {imageUrls[update.id] && <button type="button" onClick={() => setLargeImage(imageUrls[update.id])} aria-label="Open thank-you photograph" className="group overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"><img src={imageUrls[update.id]} alt={`Photo shared by ${data.contribution.institutionName}`} className="max-h-56 w-full rounded-xl object-cover transition-transform group-hover:scale-[1.02]"/></button>}
      {unavailableImages.includes(update.id) && <p className="self-start text-xs text-[#8A6A5C]">The photograph is temporarily unavailable.</p>}
      <div className="flex flex-col justify-center"><p className="whitespace-pre-wrap text-sm leading-relaxed text-[#3A2016]">{update.thankYouMessage}</p><time className="mt-3 text-[11px] text-[#8A6A5C]">Received {new Date(update.createdAt).toLocaleString()}</time><span className="mt-2 w-fit rounded-full bg-[#F2D9C9] px-2.5 py-1 text-[10px] font-semibold text-[#6E5043]">Institution shared an impact update</span></div>
    </li>)}</ol>
    {largeImage && <div role="dialog" aria-modal="true" aria-label="Thank-you photograph" className="fixed inset-0 z-[80] flex items-center justify-center bg-[#2B1A12]/80 p-4" onClick={() => setLargeImage(null)}><button type="button" aria-label="Close photograph" onClick={() => setLargeImage(null)} className="absolute top-4 right-4 rounded-full bg-[#FCF4EE] p-2 text-[#3A2016]"><X size={20}/></button><img src={largeImage} alt={`Larger photo shared by ${data.contribution.institutionName}`} className="max-h-[88vh] max-w-full rounded-2xl object-contain"/></div>}
  </section>;
}
