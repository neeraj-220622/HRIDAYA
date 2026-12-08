import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Database,
  HeartHandshake,
  Loader2,
  RefreshCw,
  Server,
} from 'lucide-react';
import api from '../services/api';
import { HealthCheckResponse, isValidHealthResponse } from '../types/health';

const CONNECTION_ERROR_MESSAGE =
  'Unable to connect to HRIDAYA API. Please ensure the backend server is running.';

export function HealthStatus() {
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await api.get<unknown>('/health');
      const payload = response.data;

      if (!isValidHealthResponse(payload)) {
        setHealth(null);
        setErrorMessage('Received an invalid response format from HRIDAYA API.');
        return;
      }

      if (!payload.success) {
        setHealth(payload);
        setErrorMessage(
          payload.message || 'HRIDAYA API reported an unsuccessful health check.'
        );
        return;
      }

      setHealth(payload);
      setLastCheckedAt(payload.timestamp);
    } catch (error: unknown) {
      setHealth(null);

      if (axios.isAxiosError(error)) {
        if (!error.response) {
          setErrorMessage(CONNECTION_ERROR_MESSAGE);
        } else {
          const responseData = error.response.data as unknown;
          if (isValidHealthResponse(responseData) && responseData.message) {
            setHealth(responseData);
            setErrorMessage(responseData.message);
          } else {
            setErrorMessage(
              `HRIDAYA API returned HTTP ${error.response.status}. Please check backend logs.`
            );
          }
        }
      } else {
        setErrorMessage(CONNECTION_ERROR_MESSAGE);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const apiHealthy = Boolean(health?.success && !errorMessage);
  const dbStatusText = health?.database ?? (isLoading ? 'Checking...' : 'Unavailable');
  const isDbConnected = Boolean(
    apiHealthy && health?.database.toLowerCase() === 'connected'
  );

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-stone-900 flex flex-col">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-sans text-lg font-semibold tracking-tight text-stone-900">
                HRIDAYA
              </h1>
              <p className="text-xs font-medium text-stone-500">A Little From You</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Landing Page
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              Day 1 Dev Status
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-sans text-2xl font-semibold tracking-tight text-stone-900">
              Development Environment Status
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Live connectivity overview for the HRIDAYA frontend and backend health
              endpoint.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void checkHealth()}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 shadow-xs transition-colors hover:border-emerald-600 hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isLoading ? 'Checking...' : 'Refresh'}
          </button>
        </div>

        {isLoading && !health && !errorMessage && (
          <div
            role="status"
            className="mt-6 flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-4 text-sm text-stone-700"
          >
            <Loader2
              className="h-4 w-4 animate-spin text-emerald-700"
              aria-hidden="true"
            />
            <span>Checking HRIDAYA backend API and database status...</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <div>
              <p className="font-medium">Health Check Failed</p>
              <p className="mt-0.5 text-red-700">{errorMessage}</p>
            </div>
          </div>
        )}

        <section
          aria-label="Service status cards"
          className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2"
        >
          <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Server className="h-5 w-5 text-stone-600" aria-hidden="true" />
                <h3 className="text-sm font-medium text-stone-600">Backend API Status</h3>
              </div>
              {apiHealthy ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Online
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700 border border-stone-200">
                  {isLoading ? 'Checking' : 'Unavailable'}
                </span>
              )}
            </div>

            <p className="mt-4 text-xl font-semibold text-stone-900">
              {isLoading && !health
                ? 'Checking...'
                : apiHealthy
                  ? 'Connected'
                  : 'Disconnected'}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Endpoint: <code className="font-mono">GET /api/health</code>
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Database className="h-5 w-5 text-stone-600" aria-hidden="true" />
                <h3 className="text-sm font-medium text-stone-600">
                  Database Connection Status
                </h3>
              </div>
              {isDbConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 border border-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700 border border-stone-200">
                  {isLoading ? 'Checking' : 'Unverified'}
                </span>
              )}
            </div>

            <p className="mt-4 text-xl font-semibold text-stone-900">{dbStatusText}</p>
            <p className="mt-1 text-xs text-stone-500">
              Reported directly by the backend health response
            </p>
          </div>
        </section>

        <section
          aria-label="Health response details"
          className="mt-5 rounded-xl border border-stone-200 bg-white p-5 shadow-xs"
        >
          <h3 className="text-sm font-medium text-stone-700">API Response Details</h3>

          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg bg-[#FAF9F6] p-3.5 border border-stone-200/80">
              <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">
                API Response Message
              </dt>
              <dd className="mt-1 text-sm font-medium text-stone-900">
                {health?.message ??
                  (isLoading ? 'Waiting for response...' : 'No response received')}
              </dd>
            </div>

            <div className="rounded-lg bg-[#FAF9F6] p-3.5 border border-stone-200/80">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-stone-500">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Last Successful Health-Check Timestamp
              </dt>
              <dd className="mt-1 font-mono text-sm text-stone-900 break-all">
                {lastCheckedAt ?? 'Not yet recorded'}
              </dd>
            </div>
          </dl>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-col gap-1 px-4 py-4 text-xs text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>HRIDAYA — Needs-Driven Donation &amp; Resource Coordination Platform</span>
          <span>Frontend Development Build (Port 5173)</span>
        </div>
      </footer>
    </div>
  );
}
