import { useState } from 'react';
import { ArrowLeft, ClipboardPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../../components/common/Card';
import { InstitutionDashboardLayout } from './i-InstitutionDashboardLayout';
import { NeedForm } from './i-NeedForm';
import { parseInstitutionServiceError } from './i-institution.service';
import { INSTITUTION_ROUTES } from './i-institution.routes';
import { createInstitutionNeed } from './i-need.service';
import type { CreateNeedPayload, UpdateNeedPayload } from './i-need.types';

export function InstitutionCreateNeedPage() {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

  const handleCreate = async (payload: CreateNeedPayload | UpdateNeedPayload) => {
    setIsSubmitting(true);
    setServerError(null);
    setServerFieldErrors({});

    try {
      const createdNeed = await createInstitutionNeed(payload as CreateNeedPayload);
      navigate(`/institution/requests/${createdNeed.id}`, {
        replace: true,
        state: {
          justCreated: true,
        },
      });
    } catch (error) {
      const parsed = parseInstitutionServiceError(
        error,
        'Unable to publish institutional requirement right now.'
      );
      setServerError(parsed.message);
      setServerFieldErrors(parsed.fieldErrors ?? {});
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <InstitutionDashboardLayout>
      {({ dashboard }) => (
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to={INSTITUTION_ROUTES.REQUESTS}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85F38] hover:text-[#3A2016]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to My Requests
            </Link>
          </div>

          <Card className="p-5 sm:p-8">
            <div className="mb-6 flex items-start gap-4 border-b border-[#EBD4C6] pb-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F2D9C9] text-[#B85F38]">
                <ClipboardPlus className="h-6 w-6" aria-hidden="true" />
              </span>
              <div>
                <h1 className="font-display text-2xl text-[#2B1A12] sm:text-3xl">
                  Create Institutional Requirement
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C] sm:text-sm">
                  Publish a verified resource request for{' '}
                  <strong className="text-[#3A2016]">
                    {dashboard.institution.name}
                  </strong>
                  . Initial fulfilled quantity begins at 0 until donors commit
                  contributions.
                </p>
              </div>
            </div>

            <NeedForm
              mode="create"
              isSubmitting={isSubmitting}
              serverError={serverError}
              serverFieldErrors={serverFieldErrors}
              onSubmit={handleCreate}
              onCancel={() => navigate(INSTITUTION_ROUTES.REQUESTS)}
            />
          </Card>
        </div>
      )}
    </InstitutionDashboardLayout>
  );
}
