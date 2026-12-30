import { describe, expect, it } from 'vitest';
import {
  classifyAuthError,
  detectEmailTypoSuggestion,
  validateEmailField,
  validateMobileField,
  validatePasswordField,
} from '../../src/lib/validation';

describe('auth & input validation helpers', () => {
  it('detects common email domain typos', () => {
    expect(detectEmailTypoSuggestion('juan@gmial.com')).toBe('juan@gmail.com');
    expect(detectEmailTypoSuggestion('ana@yaho.com')).toBe('ana@yahoo.com');
    expect(detectEmailTypoSuggestion('user@gmail.com')).toBeNull();
  });

  it('validates email fields accurately', () => {
    expect(validateEmailField('')).toContain('required');
    expect(validateEmailField('bad email@gmail.com')).toContain('Remove spaces');
    expect(validateEmailField('noatsign.com')).toContain("Missing '@'");
    expect(validateEmailField('user@invalid')).toContain('valid domain');
    expect(validateEmailField('rechel@gmail.com')).toBeNull();
  });

  it('validates password length requirements', () => {
    expect(validatePasswordField('')).toContain('required');
    expect(validatePasswordField('12345')).toContain('at least 6 characters');
    expect(validatePasswordField('123456', 8)).toContain('at least 8 characters');
    expect(validatePasswordField('secret123')).toBeNull();
  });

  it('validates mobile phone numbers', () => {
    expect(validateMobileField('')).toContain('required');
    expect(validateMobileField('0917abc1234')).toContain('invalid symbols');
    expect(validateMobileField('0917123')).toContain('at least 10 digits');
    expect(validateMobileField('+63 917-123-4567')).toBeNull();
  });

  it('classifies auth errors with helpful field diagnostics', () => {
    const typoLogin = classifyAuthError('Invalid login credentials', {
      email: 'user@gmial.com',
      portal: 'public',
    });
    expect(typoLogin.fields).toEqual(['email', 'password']);
    expect(typoLogin.message).toContain('user@gmail.com');

    const neutralAdmin = classifyAuthError('Invalid credentials.', {
      email: 'admin@hungrab.app',
      portal: 'public',
    });
    expect(neutralAdmin.message).toBe('Invalid credentials.');

    const unconfirmed = classifyAuthError('Email not confirmed', {
      email: 'new@gmail.com',
      portal: 'public',
    });
    expect(unconfirmed.fields).toEqual(['email']);
  });
});
