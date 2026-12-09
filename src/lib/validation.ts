export type AuthFieldKey =
  | 'fullName'
  | 'email'
  | 'mobileNumber'
  | 'password'
  | 'confirmPassword'
  | 'general';

export interface AuthDiagnostic {
  message: string;
  fields: AuthFieldKey[];
  hints: string[];
}

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'hotmal.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
};

export function detectEmailTypoSuggestion(email: string): string | null {
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2) return null;
  const suggestion = COMMON_DOMAIN_TYPOS[parts[1]];
  return suggestion ? `${parts[0]}@${suggestion}` : null;
}

export function validateEmailField(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'Email Address is required — please enter your email.';
  }
  if (/\s/.test(trimmed)) {
    return 'Email Address issue: Remove spaces inside your email.';
  }
  if (!trimmed.includes('@')) {
    return "Email Address issue: Missing '@' symbol (e.g., name@gmail.com).";
  }
  const [local, domain, ...extra] = trimmed.split('@');
  if (extra.length > 0 || !local) {
    return 'Email Address issue: Enter a single valid name before @.';
  }
  if (!domain || !domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) {
    return "Email Address issue: Enter a valid domain after '@' (e.g., gmail.com).";
  }
  return null;
}

export function validatePasswordField(password: string, minLength = 6): string | null {
  if (!password) {
    return 'Password is required — please enter your password.';
  }
  if (password.length < minLength) {
    return `Password issue: Must be at least ${minLength} characters (currently ${password.length}).`;
  }
  return null;
}

export function validateMobileField(mobile: string): string | null {
  const trimmed = mobile.trim();
  if (!trimmed) {
    return 'Mobile Contact Number is required.';
  }
  if (/[^0-9+\-\s()]/.test(trimmed)) {
    return 'Mobile Number issue: Contains letters or invalid symbols — use digits only.';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10) {
    return `Mobile Number issue: Must be at least 10 digits (currently ${digits.length} digits).`;
  }
  return null;
}

export function classifyAuthError(
  rawError: string,
  options: { email?: string; portal: 'public' | 'admin' | 'register' | 'reset' }
): AuthDiagnostic {
  const lower = rawError.toLowerCase();
  const emailTrim = options.email?.trim() ?? '';
  const typo = emailTrim ? detectEmailTypoSuggestion(emailTrim) : null;

  // Admin portal rejection for non-admin accounts
  if (
    lower.includes('administrator') ||
    lower.includes('customer and seller') ||
    lower.includes('restricted')
  ) {
    return {
      message: rawError,
      fields: ['email'],
      hints: ['Only authorized Admin accounts can access this portal.'],
    };
  }

  // Exact neutral rejection when an Admin tries logging in on the public Customer/Seller portal
  if (rawError.trim() === 'Invalid credentials.') {
    return {
      message: 'Invalid credentials.',
      fields: ['email', 'password'],
      hints: ['Double-check your Email Address and Password before trying again.'],
    };
  }

  // Supabase invalid email or password
  if (lower.includes('invalid login credentials')) {
    const hints: string[] = [];
    if (typo) {
      hints.push(`Email typo check: Did you mean "${typo}"?`);
    } else if (emailTrim) {
      hints.push(
        `Check if "${emailTrim}" is spelled accurately and registered with a password (not Google-only).`
      );
    }
    hints.push('Verify your Password spelling and check that Caps Lock is off.');
    if (options.portal === 'public') {
      hints.push('If you forgot your password, click "Forgot password?" above.');
    }

    return {
      message: typo
        ? `Invalid credentials — Email Address looks misspelled (did you mean "${typo}"?) or Password is incorrect.`
        : 'Wrong Email Address or Password — please check the highlighted inputs below.',
      fields: typo ? ['email', 'password'] : ['email', 'password'],
      hints,
    };
  }

  if (lower.includes('email not confirmed')) {
    return {
      message: `Email verification pending for "${emailTrim || 'your email'}".`,
      fields: ['email'],
      hints: ['Open the confirmation link in your email inbox before signing in.'],
    };
  }

  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return {
      message: `Email Address "${emailTrim}" is already registered.`,
      fields: ['email'],
      hints: ['Sign in using your existing account or enter a different Email Address.'],
    };
  }

  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return {
      message: 'Email Address format is invalid.',
      fields: ['email'],
      hints: ['Use a complete email format such as name@gmail.com.'],
    };
  }

  if (lower.includes('password') || lower.includes('same_password')) {
    return {
      message: rawError,
      fields: ['password'],
      hints: ['Ensure your Password meets at least 6 characters and differs from old passwords.'],
    };
  }

  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      message: 'Too many authentication attempts.',
      fields: ['general'],
      hints: ['Please wait a short moment before trying again.'],
    };
  }

  return {
    message: rawError,
    fields: ['general'],
    hints: [],
  };
}
