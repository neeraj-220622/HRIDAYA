import {
  AlertCircle,
  BadgeCheck,
  Building2,
  ClipboardList,
  Loader2,
  MapPin,
  RefreshCw,
  Utensils,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { InstitutionShell } from './i-InstitutionShell';
import { getInstitutionRouteForApplication } from './i-institution.routes';
import { useInstitutionApplication } from './i-useInstitutionApplication';

function formatInstitutionType(type: string): string {
  return type === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home';
}

export function InstitutionDashboardPage() {
  const { application, isLoading, error, reload } = useInstitutionApplication();

  if (isLoading) {
    return (
      <InstitutionShell subtitle="Institution Dashboard">
        <div className="mx-auto max-w-3xl py-10">
          <Card className="flex items-center justify-center py-12">
            <div role="status" className="flex items-center gap-3 text-sm text-[#8A6A5C]">
              <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
              <span>Loading your verified institution workspace...</span>
            </div>
          </Card>
        </div>
      </InstitutionShell>
    );
  }

  if (error) {
    return (
      <InstitutionShell subtitle="Institution Dashboard">
        <div className="mx-auto max-w-2xl py-8">
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#A8382A]" aria-hidden="true" />
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12]">
                  Unable to verify institution dashboard access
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

  if (!application || application.verificationStatus !== 'APPROVED') {
    return <Navigate to={getInstitutionRouteForApplication(application)} replace />;
  }

  return (
    <InstitutionShell subtitle="Verified Institution Workspace">
      <div className="space-y-6">
        <Card className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#E9B68F]/25"
          />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B85F38]/30 bg-[#F2D9C9] px-3.5 py-1 text-xs font-semibold text-[#3A2016]">
                <BadgeCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                Verified Institution · APPROVED
              </span>
              <h1 className="font-display text-3xl text-[#2B1A12] sm:text-4xl">
                {application.name}
              </h1>
              <p className="text-sm text-[#8A6A5C]">
                {formatInstitutionType(application.institutionType)}
                {application.registrationNumber ? ` · Reg. No. ${application.registrationNumber}` : ''}
                {application.residentCapacity !== null
                  ? ` · ${application.residentCapacity} Residents`
                  : ''}
              </p>
            </div>

            <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 px-4 py-3 text-xs text-[#3A2016]">
              <p className="flex items-center gap-1.5 font-semibold">
                <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                {application.address.district}, {application.address.state}
              </p>
              <p className="mt-1 text-[#8A6A5C]">
                Representative: {application.representative.fullName} (
                {application.representative.designation})
              </p>
            </div>
          </div>
        </Card>

        <div className="grid gap-5 md:grid-cols-3">
          <Card
            title="Institutional Needs"
            description="Create and manage verified food, clothing, and daily essential requests for your residents."
          >
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-xs font-semibold text-[#8A6A5C]">
              <ClipboardList className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Needs module coming next
            </div>
          </Card>

          <Card
            title="Surplus-Food Matches"
            description="Review eligible surplus-food offers matched to your institution location and capacity."
          >
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-xs font-semibold text-[#8A6A5C]">
              <Utensils className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Matching module coming next
            </div>
          </Card>

          <Card
            title="Institution Profile"
            description="Your verification status is active. Representative and contact details stay synced with HRIDAYA."
          >
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-xs font-semibold text-[#3A2016]">
              <Building2 className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              Active &amp; Verified
            </div>
          </Card>
        </div>
      </div>
    </InstitutionShell>
  );
}
