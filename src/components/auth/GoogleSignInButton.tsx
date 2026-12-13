interface GoogleSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}

export function GoogleSignInButton({
  onClick,
  disabled = false,
  label = 'Continue with Google',
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl bg-white hover:bg-[#FAF9F7] border border-[#E5E7EB] hover:border-[#D6D3D1] px-4 py-2.5 text-sm font-semibold text-[#1C1917] shadow-2xs transition cursor-pointer disabled:opacity-60"
    >
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.03 21.17 7.18 24 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.02 14.01c-.25-.73-.39-1.51-.39-2.31s.14-1.58.39-2.31V6.25H1.01A11.96 11.96 0 0 0 0 11.7c0 1.93.46 3.76 1.01 5.45l4.01-3.14z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.18 0 3.03 2.83 1.01 6.95l4.01 3.14C6 6.94 8.75 4.75 12 4.75z"
        />
      </svg>
      <span>{label}</span>
    </button>
  );
}
