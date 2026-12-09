import { ArrowLeft, ClipboardList, Clock, Gift, Utensils } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import { INSTITUTION_ROUTES } from './i-institution.routes';

export type InstitutionWorkspaceSection =
  | 'requests'
  | 'new-request'
  | 'request-detail'
  | 'donations'
  | 'donation-detail'
  | 'offers'
  | 'history';

const SECTION_META: Record<
  InstitutionWorkspaceSection,
  {
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyBody: string;
  }
> = {
  requests: {
    title: 'Institutional Needs & Requests',
    subtitle: 'Manage active food, clothing, and daily essential requests.',
    emptyTitle: 'No institutional needs published yet',
    emptyBody:
      'Your institution is verified and approved. Need creation endpoints are scheduled for the next milestone.',
  },
  'new-request': {
    title: 'Create New Institutional Request',
    subtitle: 'Prepare an institutional resource request for donor contributions.',
    emptyTitle: 'Need creation workflow ready for Day 2 integration',
    emptyBody:
      'Once the `/api/needs` creation endpoint is finalized with the team, you will publish requests directly from here.',
  },
  'request-detail': {
    title: 'Request Details',
    subtitle: 'Track remaining quantities and linked donor commitments.',
    emptyTitle: 'Request record not found',
    emptyBody:
      'Detailed single-need tracking activates once `/api/needs/:id` is connected.',
  },
  donations: {
    title: 'Incoming Donor Contributions',
    subtitle: 'Review donor pledges and upcoming pickups or deliveries.',
    emptyTitle: 'No incoming donations yet',
    emptyBody:
      'Pledges submitted by donors and community groups toward your published needs will appear here.',
  },
  'donation-detail': {
    title: 'Contribution Details',
    subtitle: 'Inspect donation items, pickup coordination, and receipt state.',
    emptyTitle: 'Contribution record not found',
    emptyBody:
      'Detailed fulfilment receipt tracking connects once `/api/donations` and `/api/fulfilments` are implemented.',
  },
  offers: {
    title: 'Surplus-Food Offers & Matches',
    subtitle: 'Explainable rule-based food matches for your institution.',
    emptyTitle: 'No matched surplus-food offers right now',
    emptyBody:
      'Matched restaurant and hotel offers will appear here once `/api/matching/:offerId` is implemented.',
  },
  history: {
    title: 'Request & Fulfilment History',
    subtitle: 'Completed institutional needs and past verified deliveries.',
    emptyTitle: 'No fulfilled request history yet',
    emptyBody:
      'Requests completed when remaining quantity reaches zero will be archived here for audit traceability.',
  },
};

export interface InstitutionWorkspacePageProps {
  section: InstitutionWorkspaceSection;
}

export function InstitutionWorkspacePage({ section }: InstitutionWorkspacePageProps) {
  const { requestId, donationId } = useParams();
  const meta = SECTION_META[section];
  const Icon =
    section === 'offers'
      ? Utensils
      : section === 'history'
        ? Clock
        : section === 'donations' || section === 'donation-detail'
          ? Gift
          : ClipboardList;

  return (
    <InstitutionDashboardLayout>
      {({ dashboard }) => {
        const hasRequests =
          (section === 'requests' || section === 'history') &&
          dashboard.recentRequests.length > 0;
        const hasDonations =
          section === 'donations' && dashboard.recentContributions.length > 0;

        return (
          <div className="mx-auto max-w-4xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
                  {meta.title}
                </h1>
                <p className="mt-1 text-xs text-[#8A6A5C]">{meta.subtitle}</p>
              </div>
              <Link
                to={INSTITUTION_ROUTES.DASHBOARD}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Home
              </Link>
            </div>

            {(requestId || donationId) && (
              <p className="text-xs font-medium text-[#8A6A5C]">
                Reference ID: <span className="text-[#3A2016]">{requestId ?? donationId}</span>
              </p>
            )}

            {hasRequests ? (
              <Card>
                <ul className="space-y-3">
                  {dashboard.recentRequests.map((reqItem) => (
                    <li
                      key={reqItem.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#2B1A12]">
                          {reqItem.title}
                        </p>
                        <p className="mt-0.5 text-[#8A6A5C]">
                          {reqItem.category} · Remaining {reqItem.remainingQuantity}/
                          {reqItem.quantityRequired} {reqItem.unit}
                        </p>
                      </div>
                      <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-1 font-semibold text-[#3A2016]">
                        {reqItem.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : hasDonations ? (
              <Card>
                <ul className="space-y-3">
                  {dashboard.recentContributions.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-4 text-xs"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#2B1A12]">
                          {item.needTitle}
                        </p>
                        <p className="mt-0.5 text-[#8A6A5C]">
                          From {item.donorName} · {item.quantity} {item.unit}
                        </p>
                      </div>
                      <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-1 font-semibold text-[#3A2016]">
                        {item.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : (
              <Card className="flex flex-col items-start gap-3 p-6 sm:p-8">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#B85F38]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="font-display text-xl text-[#2B1A12]">
                  {meta.emptyTitle}
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-[#8A6A5C]">
                  {meta.emptyBody}
                </p>
              </Card>
            )}
          </div>
        );
      }}
    </InstitutionDashboardLayout>
  );
}
