import { ArrowLeft, CheckCircle2, HeartHandshake, LogOut } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { InteractiveBubbleField } from '../components/common/InteractiveBubbleField';
import { useAuth } from '../context/AuthContext';

export interface RoleDashboardPlaceholderProps {
  area: 'donor' | 'restaurant';
}

export function RoleDashboardPlaceholder({ area }: RoleDashboardPlaceholderProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const isDonor = area === 'donor';

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#F6E8DF] text-[#2B1A12]">
      <InteractiveBubbleField />
      <header className="relative z-10 border-b border-[#EBD4C6] bg-[#FCF4EE]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-display text-xl tracking-[0.06em] text-[#3A2016]">
                HRIDAYA
              </span>
              <span className="block text-[11px] font-medium text-[#8A6A5C]">
                {isDonor ? 'Donor Workspace' : 'Restaurant Partner Workspace'}
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>
            <Button
              variant="primary"
              icon={LogOut}
              iconPosition="left"
              onClick={() => {
                logout();
                navigate('/login', { replace: true });
              }}
              className="min-h-[36px] px-4 py-2 text-xs"
            >
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-12 sm:px-6">
        <Card className="w-full space-y-5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl text-[#2B1A12]">
                {isDonor ? 'Donor Dashboard' : 'Restaurant Partner Dashboard'}
              </h1>
              <p className="text-xs text-[#8A6A5C]">
                Signed in as {user?.name} ({user?.role})
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#8A6A5C]">
            {isDonor
              ? 'Your donor session is active. Individual donations and community coordination modules are being integrated by Developer 1.'
              : 'Your restaurant partner session is active. Surplus-food offer publishing and matching modules are being integrated by Developer 2.'}
          </p>
        </Card>
      </main>
    </div>
  );
}
