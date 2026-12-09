import {
  AlertCircle,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InstitutionShell } from './i-InstitutionShell';
import { getInstitutionRouteForApplication } from './i-institution.routes';
import { useInstitutionApplication } from './i-useInstitutionApplication';

export function InstitutionRejectedPage() {
  const { application, isLoading, error, reload } = useInstitutionApplication();

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Application Status">
        <div className="mx-auto max-w-2xl py-10">
          <Card className="flex items-center justify-center py-12">
            <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
              <span>Loading application decision...</span>
            </div>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (error) {
    return (
      <InstitutionShell subtitle="Application Status">
        <div className="mx-auto max-w-2xl py-8">
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#A8382A]" aria-hidden="true" />
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12]">
                  Unable to load application status
                </h1>
                <p role="alert" className="mt-1 text-sm text-[#8A6A5C]">
                  {error}
                </p>
              </div>
            </div>
            <Button icon={RefreshCw} iconPosition="left" onClick={() => void reload()}>
              Retry
            </Button>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (!application || application.verificationStatus !== 'REJECTED') {
    return <Navigate to={getInstitutionRouteForApplication(application)} replace />;
  }

  return (
    <InstitutionShell subtitle="Verification Decision">
      <div className="mx-auto max-w-3xl">
        <Card className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#A8382A]/12 text-[#A8382A]">
                <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <span className="inline-block rounded-full border border-[#A8382A]/30 bg-[#A8382A]/10 px-3 py-0.5 text-xs font-semibold text-[#A8382A]">
                  Status: REJECTED
                </span>
                <h1 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
                  {application.name}
                </h1>
              </div>
            </div>

            <Button
              variant="secondary"
              icon={RefreshCw}
              iconPosition="left"
              onClick={() => void reload()}
            >
              Refresh Status
            </Button>
          </div>

          <div className="rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/75 p-5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#8A6A5C]">
              Verification Feedback
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#2B1A12]">
              {application.rejectionReason ??
                'Your institution application could not be approved in the current verification cycle. Specific review comments have not been attached yet.'}
            </p>
          </div>

          <div className="space-y-2 text-sm leading-relaxed text-[#8A6A5C]">
            <h2 className="font-semibold text-[#3A2016]">Recommended Next Steps</h2>
            <ul className="list-disc space-y-1 pl-5 text-xs sm:text-sm">
              <li>
                Verify that your government registration number ({application.registrationNumber ?? 'N/A'}) and official institution contact details match active records.
              </li>
              <li>
                Prepare updated institutional documentation and coordinate with the HRIDAYA verification support team before requesting a reinspection.
              </li>
              <li>
                Public institutional needs remain restricted until verification is approved.
              </li>
            </ul>
          </div>
        </Card>
      </div>
    </InstitutionShell>
  );
}
