import { clearAllSessionDrafts } from '../hooks/useSessionDraft';
import type { UserRole } from '../types/database';
import { supabase } from './supabase';

function isMissingRpcError(msg: string | undefined): boolean {
  if (!msg) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes('schema cache') ||
    lower.includes('could not find the function') ||
    lower.includes('does not exist')
  );
}

/**
 * Deletes the authenticated Customer or Seller account cleanly.
 * Falls back to delete_own_customer_account for customers on V2 schemas, and
 * surfaces a clear actionable SQL patch notice if PostgREST lacks the RPC.
 */
export async function deleteOwnAccountSafe(
  role?: UserRole
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('delete_own_account');
  if (!error) {
    clearAllSessionDrafts();
    return { error: null };
  }

  if (isMissingRpcError(error.message)) {
    if (role === 'customer') {
      const { error: legacyErr } = await supabase.rpc('delete_own_customer_account');
      if (!legacyErr) {
        clearAllSessionDrafts();
        return { error: null };
      }
    }
    return {
      error:
        'Database setup update needed: please run supabase/APPLY_ALL_FIXES.sql once in your Supabase SQL Editor to register public.delete_own_account() in the schema cache.',
    };
  }

  return { error: error.message };
}

/**
 * Deletes the authenticated Seller's store/shop while keeping their account intact.
 */
export async function deleteOwnStoreSafe(
  userId?: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('delete_own_store');
  if (!error) return { error: null };

  if (isMissingRpcError(error.message) && userId) {
    const { error: directErr } = await supabase
      .from('businesses')
      .delete()
      .eq('owner_id', userId);
    if (!directErr) return { error: null };
    return {
      error:
        'Database setup update needed: please run supabase/APPLY_ALL_FIXES.sql once in your Supabase SQL Editor to enable store self-deletion.',
    };
  }

  return { error: error.message };
}

/**
 * Submits a seller reactivation / re-registration appeal to administrators.
 */
export async function submitSellerReregistrationSafe(
  note: string | null
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('submit_seller_reregistration_request', {
    p_note: note,
  });
  if (!error) return { error: null };

  if (isMissingRpcError(error.message)) {
    return {
      error:
        'Database setup update needed: please run supabase/APPLY_ALL_FIXES.sql once in your Supabase SQL Editor to enable Seller Re-Registration Appeals.',
    };
  }

  return { error: error.message };
}
