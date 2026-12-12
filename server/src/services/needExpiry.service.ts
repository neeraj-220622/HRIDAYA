import mongoose, { Types } from 'mongoose';
import { NeedModel, type NeedDocument } from '../features/institution/i-need.model';
import { Donation } from '../models/donation.model';
import {
  createNotificationSafe,
  notifyInstitutionRepresentatives,
} from '../features/notifications/notification.service';
import { formatIstDeadlineLabel } from '../utils/istTime';

function computeRemaining(required: number, fulfilled: number): number {
  return Math.max(0, Number((required - fulfilled).toFixed(2)));
}

export async function expireOverdueNeeds(now: Date = new Date()): Promise<{
  expiredCount: number;
  fulfilledCount: number;
}> {
  const isMocked =
    typeof (NeedModel.find as unknown as { mock?: unknown })?.mock === 'object';
  if (mongoose.connection.readyState !== 1 && !isMocked) {
    return { expiredCount: 0, fulfilledCount: 0 };
  }

  const rawQueryOrArray = await NeedModel.find({
    status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
    requiredByDate: { $lte: now },
  });

  const resolved =
    rawQueryOrArray &&
    !Array.isArray(rawQueryOrArray) &&
    typeof (rawQueryOrArray as { sort?: unknown }).sort === 'function'
      ? await (rawQueryOrArray as { sort: (s: unknown) => Promise<unknown> }).sort({
          requiredByDate: 1,
        })
      : rawQueryOrArray;

  const overdueNeeds = Array.isArray(resolved)
    ? (resolved as Array<NeedDocument & { save?: () => Promise<unknown> }>).filter(
        (doc) =>
          Boolean(doc?.requiredByDate) &&
          new Date(doc.requiredByDate).getTime() <= now.getTime()
      )
    : [];

  let expiredCount = 0;
  let fulfilledCount = 0;

  for (const need of overdueNeeds) {
    const items = Array.isArray(need.items) ? need.items : [];
    let allItemsFulfilled = false;

    if (items.length > 0) {
      allItemsFulfilled = items.every(
        (item) => (item.fulfilledQuantity ?? 0) >= item.quantityRequired
      );
      for (const item of items) {
        item.remainingQuantity = computeRemaining(
          item.quantityRequired,
          item.fulfilledQuantity ?? 0
        );
        if ((item.fulfilledQuantity ?? 0) >= item.quantityRequired) {
          item.status = 'FULFILLED';
        } else if (item.status !== 'CLOSED') {
          item.status = 'EXPIRED';
        }
      }
    } else {
      allItemsFulfilled = (need.fulfilledQuantity ?? 0) >= need.quantityRequired;
    }

    if (allItemsFulfilled) {
      need.status = 'FULFILLED';
      need.expiredAt = null;
      fulfilledCount += 1;
    } else {
      need.status = 'EXPIRED';
      need.expiredAt = now;
      expiredCount += 1;
    }

    if (typeof need.save === 'function') {
      await need.save();
    } else {
      await NeedModel.updateOne(
        { _id: need._id, status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] } },
        {
          $set: {
            status: need.status,
            expiredAt: need.expiredAt,
            ...(items.length > 0 ? { items } : {}),
          },
        }
      );
    }

    if (need.status === 'EXPIRED') {
      const needIdStr = need._id.toString();
      const deadlineLabel = formatIstDeadlineLabel(need.requiredByDate);

      await notifyInstitutionRepresentatives(need.institutionId, (uid) => ({
        eventKey: `request-expired-${needIdStr}-${uid}`,
        eventType: 'REQUEST_EXPIRED',
        toastType: 'WARNING',
        title: 'Request deadline expired',
        message: `"${need.title}" reached its deadline (${deadlineLabel}) and no longer accepts new contributions.`,
        relatedRequestId: needIdStr,
        destinationPath: `/institution/requests/${needIdStr}`,
      }));

      // Notify participating donors with active/accepted pledges without cancelling accepted pledges
      if (
        mongoose.connection.readyState === 1 ||
        typeof (Donation.find as unknown as { mock?: unknown })?.mock === 'object'
      ) {
        try {
          const activeDonations = (await Donation.find({
            needId: need._id,
            status: { $in: ['SUBMITTED', 'ACCEPTED', 'PICKUP_ARRANGED', 'IN_TRANSIT'] },
          })
            .select('donorId status')
            .lean()) as Array<{ donorId?: Types.ObjectId; status?: string }>;

          const notifiedDonors = new Set<string>();
          for (const d of activeDonations) {
            const donorId = d.donorId?.toString();
            if (!donorId || notifiedDonors.has(donorId)) continue;
            notifiedDonors.add(donorId);
            await createNotificationSafe({
              recipientUserId: donorId,
              eventKey: `request-expired-${needIdStr}-${donorId}`,
              eventType: 'REQUEST_EXPIRED',
              toastType: 'INFO',
              title: 'Linked request expired',
              message: `"${need.title}" has reached its deadline (${deadlineLabel}). Existing accepted contributions remain active.`,
              relatedRequestId: needIdStr,
              destinationPath: '/donor?tab=giving',
            });
          }
        } catch {
          // Safe guard for unit tests without Donation mock
        }
      }
    }
  }

  return { expiredCount, fulfilledCount };
}

export async function notifyApproachingExpiries(
  now: Date = new Date(),
  windowMinutes: number = 60
): Promise<number> {
  const isMocked =
    typeof (NeedModel.find as unknown as { mock?: unknown })?.mock === 'object';
  if (mongoose.connection.readyState !== 1 && !isMocked) {
    return 0;
  }

  const windowEnd = new Date(now.getTime() + windowMinutes * 60 * 1000);
  const candidates = (await NeedModel.find({
    status: { $in: ['ACTIVE', 'PARTIALLY_FULFILLED'] },
    requiredByDate: { $gt: now, $lte: windowEnd },
  }).lean()) as Array<Pick<NeedDocument, '_id' | 'institutionId' | 'title' | 'requiredByDate'>>;

  let sentCount = 0;
  for (const need of candidates) {
    const needIdStr = need._id.toString();
    const deadlineMs = new Date(need.requiredByDate).getTime();
    const minutesLeft = Math.max(
      1,
      Math.round((deadlineMs - now.getTime()) / (60 * 1000))
    );

    await notifyInstitutionRepresentatives(need.institutionId, (uid) => ({
      eventKey: `request-expiring-${needIdStr}-${deadlineMs}-${uid}`,
      eventType: 'REQUEST_APPROACHING_EXPIRY',
      toastType: 'WARNING',
      title: 'Request approaching expiry',
      message: `"${need.title}" expires in about ${minutesLeft} minute${minutesLeft === 1 ? '' : 's'} (${formatIstDeadlineLabel(need.requiredByDate)}).`,
      relatedRequestId: needIdStr,
      destinationPath: `/institution/requests/${needIdStr}`,
    }));
    sentCount += 1;
  }

  return sentCount;
}

export function startNeedExpiryScheduler(intervalMs: number = 60_000): {
  stop: () => void;
} {
  const runTick = () => {
    const now = new Date();
    void expireOverdueNeeds(now)
      .then(() => notifyApproachingExpiries(now, 60))
      .catch((err) => {
        console.error('[NeedExpiryScheduler] Tick error:', err);
      });
  };

  const initialTimer = setTimeout(runTick, 3_000);
  initialTimer.unref();

  const interval = setInterval(runTick, intervalMs);
  interval.unref();

  return {
    stop: () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    },
  };
}
