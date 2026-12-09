import { useId, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  SIGNUP_ROLE_OPTIONS,
  type AuthUser,
  type SignupRole,
} from '../../types/auth';
import { getPostAuthRoute } from '../../utils/authRedirect';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import { GoogleButton } from './GoogleButton';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INDIAN_PHONE_PATTERN = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;

interface FieldErrors {
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  password?: string;
  confirmPassword?: string;
}

export interface RegisterFormProps {
  onGoToLogin?: () => void;
}

export function RegisterForm({ onGoToLogin }: RegisterFormProps) {
  const roleSelectId = useId();
  const roleErrorId = `${roleSelectId}-error`;
  const navigate = useNavigate();
  const location = useLocation();
  const {
    register,
    setPendingRestaurantSignup,
    isLoading,
    authError,
    clearAuthError,
  } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<SignupRole>('DONOR');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const validate = (): boolean => {
    const nextErrors: FieldErrors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      nextErrors.name = 'Full name is required.';
    } else if (trimmedName.length > 100) {
      nextErrors.name = 'Name cannot exceed 100 characters.';
    }

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!trimmedPhone) {
      nextErrors.phone = 'Phone number is required.';
    } else if (!INDIAN_PHONE_PATTERN.test(trimmedPhone)) {
      nextErrors.phone = 'Enter a valid 10-digit Indian mobile number.';
    }

    const allowedRoles = SIGNUP_ROLE_OPTIONS.map((item) => item.value);
    if (!allowedRoles.includes(role)) {
      nextErrors.role = 'Please select a valid account role.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      nextErrors.password =
        'Use at least 8 characters with uppercase, lowercase, and a number.';
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.';
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const clearFieldError = (field: keyof FieldErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (authError) {
      clearAuthError();
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearAuthError();
    setSuccessMessage(null);

    if (!validate()) {
      return;
    }

    if (role === 'RESTAURANT_REPRESENTATIVE') {
      setPendingRestaurantSignup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
      });
      navigate('/restaurant/onboarding');
      return;
    }

    const result = await register({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password,
      role,
    });

    if (result) {
      setPassword('');
      setSuccessMessage(
        `${result.message}. Please log in with ${result.user.email} to continue.`
      );
    }
  };

  const handleGoogleSuccess = (loggedInUser: AuthUser) => {
    const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname;
    const target = getPostAuthRoute(loggedInUser, fromPath);
    if (target !== '/' || (fromPath && fromPath !== '/login' && fromPath !== '/register')) {
      navigate(target, { replace: true });
    }
  };

  return (
    <div className="space-y-4">
      <GoogleButton selectedRole={role} onSuccess={handleGoogleSuccess} />

      <div className="relative flex items-center py-0.5">
        <div className="grow border-t border-[#EBD4C6]" />
        <span className="mx-3 shrink-0 text-[11px] font-semibold tracking-wider text-[#8A6A5C]">
          OR REGISTER WITH EMAIL
        </span>
        <div className="grow border-t border-[#EBD4C6]" />
      </div>

      {successMessage ? (
        <div
          role="status"
          className="space-y-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-5"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#2B1A12]">
                Account created
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#8A6A5C]">
                {successMessage}
              </p>
            </div>
          </div>

          {onGoToLogin && (
            <Button
              type="button"
              variant="primary"
              icon={ArrowRight}
              onClick={onGoToLogin}
              className="w-full"
            >
              Proceed to Login
            </Button>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="space-y-3.5"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Input
              label="Full name"
              type="text"
              name="name"
              autoComplete="name"
              placeholder="Asha Rao"
              value={name}
              disabled={isLoading}
              error={errors.name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError('name');
              }}
            />

            <Input
              label="Phone number"
              type="tel"
              name="phone"
              autoComplete="tel"
              placeholder="9876543210"
              value={phone}
              disabled={isLoading}
              error={errors.phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearFieldError('phone');
              }}
            />
          </div>

          <Input
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            disabled={isLoading}
            error={errors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearFieldError('email');
            }}
          />

          <div className="w-full">
            <label
              htmlFor={roleSelectId}
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              I am joining as
            </label>
            <select
              id={roleSelectId}
              name="role"
              value={role}
              disabled={isLoading}
              aria-invalid={Boolean(errors.role)}
              aria-describedby={errors.role ? roleErrorId : undefined}
              onChange={(e) => {
                setRole(e.target.value as SignupRole);
                clearFieldError('role');
              }}
              className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12] transition-colors focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55"
            >
              {SIGNUP_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.role && (
              <p
                id={roleErrorId}
                role="alert"
                className="mt-1.5 text-xs font-medium text-[#A8382A]"
              >
                {errors.role}
              </p>
            )}
          </div>

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="new-password"
            placeholder="Min. 8 chars, upper/lower & number"
            value={password}
            disabled={isLoading}
            error={errors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              clearFieldError('password');
            }}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#8A6A5C] transition-colors hover:bg-[#F2D9C9] hover:text-[#3A2016] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
          />

          <Input
            label="Confirm password"
            type={showPassword ? 'text' : 'password'}
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            disabled={isLoading}
            error={errors.confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              clearFieldError('confirmPassword');
            }}
          />

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#A8382A]/30 bg-[#A8382A]/10 px-4 py-3 text-xs leading-relaxed text-[#A8382A]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{authError}</span>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={isLoading}
            className="w-full"
          >
            {isLoading
              ? 'Creating Account...'
              : role === 'RESTAURANT_REPRESENTATIVE'
                ? 'Continue to Restaurant Registration'
                : 'Create Account'}
          </Button>
        </form>
      )}
    </div>
  );
}
