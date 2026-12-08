export function GoogleButton() {
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      title="Google OAuth is not available yet"
      className="flex h-12 w-full cursor-not-allowed items-center justify-between rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/75 px-4 text-sm font-semibold text-[#8A6A5C] opacity-80"
    >
      <span className="flex items-center gap-2.5">
        <svg
          className="h-4 w-4 shrink-0"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            fill="#EA4335"
            d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
          />
          <path
            fill="#34A853"
            d="M3.6 7.4l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 4.9z"
          />
          <path
            fill="#FBBC05"
            d="M12 21.5c2.6 0 4.8-.9 6.4-2.4l-3-2.4c-.8.6-1.9 1.1-3.4 1.1-2.6 0-4.9-1.7-5.7-4.1l-3.2 2.5c1.5 3.1 4.8 5.3 8.9 5.3z"
          />
          <path
            fill="#4285F4"
            d="M21.1 14.2c0-.5-.1-.9-.1-1.3H12v3.9h5.4c-.3 1.2-1 2.1-2 2.8l3 2.4c1.8-1.7 2.7-4.1 2.7-7.8z"
          />
        </svg>
        <span>Continue with Google</span>
      </span>
      <span className="rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6A5C]">
        Coming soon
      </span>
    </button>
  );
}
