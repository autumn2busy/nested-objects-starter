// =================================================================
// /app/api/webhooks/outseta/route.ts
// Receives webhooks from Outseta and syncs to Supabase profiles
// Handles BOTH Person-centric and Account-centric webhook payloads
// =================================================================

import { NextRequest, NextResponse } from 'next/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { verifyOutsetaSignature } from '@/lib/security';
import { buildPaidLifecycleDecision } from '@/lib/free-to-pro-lifecycle';
import { recordConversionEvent } from '@/lib/conversion-events';
import { emitFreeJourneySourceEvent } from '@/lib/free-journey-operation-producer';
import { mapOutsetaBillingStage } from '@/lib/outseta-billing-stage';
import { isConfiguredDirectoryPass, mapOutsetaPlanTier, outsetaSubscriptionEndDate, type MembershipTier } from '@/lib/outseta-plan-billing';
import type { SyncResult } from '@/lib/active-campaign-sync-result';

// =================================================================
// TYPES
// =================================================================

interface OutsetaPerson {
  Uid: string;
  Email: string;
  FirstName?: string;
  LastName?: string;
  FullName?: string;
  PhoneMobile?: string;
  PhoneWork?: string;
  IPAddress?: string;
  Referer?: string;
  UserAgent?: string;
  Created?: string;
  Updated?: string;
  LastLoginDateTime?: string;
  // Person payloads include PersonAccount array
  PersonAccount?: OutsetaPersonAccount[];
}

interface OutsetaPlan {
  Uid: string;
  PlanFamily?: { Uid?: string };
  Name: string;
  MonthlyRate?: number;
  AnnualRate?: number;
  OneTimeRate?: number;
  ExpiresAfterMonths?: number;
}

interface OutsetaSubscription {
  Uid: string;
  BillingRenewalTerm?: number;
  Plan?: OutsetaPlan;
  StartDate?: string;
  EndDate?: string | null;
  RenewalDate?: string | null;
  ExpirationDate?: string | null;
}

interface OutsetaAccount {
  Uid: string;
  Name?: string;
  AccountStage?: number;
  AccountStageLabel?: string;
  CurrentSubscription?: OutsetaSubscription;
  LatestSubscription?: OutsetaSubscription;
  Created?: string;
  Updated?: string;
}

interface OutsetaPersonAccount {
  Uid: string;
  Person?: OutsetaPerson;
  Account?: OutsetaAccount;
  IsPrimary: boolean;
  Created?: string;
  Updated?: string;
}

// Account-centric payload (e.g., Subscription Started)
interface OutsetaAccountPayload extends OutsetaAccount {
  PersonAccount?: OutsetaPersonAccount[];
}

interface ExistingProfileSnapshot {
  id: string;
  user_email: string;
  outseta_updated_at: string | null;
  outseta_account_id: string | null;
  subscription_tier: ProfileUpdateData['subscription_tier'] | null;
  subscription_status: ProfileUpdateData['subscription_status'] | null;
  subscription_start_date: string | null;
  subscription_end_date: string | null;
  plan_name: string | null;
  plan_uid: string | null;
  billing_renewal_term: number | null;
}

// The webhook can send either type
type OutsetaWebhookPayload = OutsetaPerson | OutsetaAccountPayload;

export interface ProfileUpdateData {
  outseta_person_uid: string;
  outseta_account_id: string | null;
  user_email: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  display_name: string | null;
  phone: string | null;
  subscription_tier: MembershipTier;
  subscription_status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'paused' | null;
  subscription_start_date: string | null;
  subscription_end_date: string | null;
  plan_uid: string | null;
  plan_name: string | null;
  billing_renewal_term: number | null;
  outseta_created_at: string | null;
  outseta_updated_at: string | null;
  outseta_data: object;
  last_login_at: string | null;
  last_active_at: string;
}

// =================================================================
// HELPERS
// =================================================================

function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

/**
 * Determine if this is a Person-centric or Account-centric payload
 * Person payloads have Email at root level
 * Account payloads have Name at root level and PersonAccount contains Person objects
 */
function isPersonPayload(payload: OutsetaWebhookPayload): payload is OutsetaPerson {
  return 'Email' in payload && typeof payload.Email === 'string';
}

// A firm purchase is not a member signup. Match the selected account, never
// another account owned by the same person or a substring in a product name.
const firmPlanIds = new Set(['wmjGbGQV', 'A93NbYQ0', 'B9lYgEW8', 'rQVag1m6']);

function isFirmBillingEvent(payload: OutsetaWebhookPayload) {
  const account = isPersonPayload(payload)
    ? (payload.PersonAccount?.find(link => link.IsPrimary) || payload.PersonAccount?.[0])?.Account
    : payload;
  const current = account?.CurrentSubscription?.Plan;
  const plan = current?.Uid || current?.PlanFamily?.Uid ? current : account?.LatestSubscription?.Plan;
  return plan?.PlanFamily?.Uid === 'xmebPBQV' || (plan?.Uid && firmPlanIds.has(plan.Uid));
}

function subscriptionUidFromPayload(payload: OutsetaWebhookPayload) {
  const account = isPersonPayload(payload)
    ? payload.PersonAccount?.find(personAccount => personAccount.IsPrimary)?.Account
      || payload.PersonAccount?.[0]?.Account
    : payload;
  const value = account?.CurrentSubscription?.Uid || account?.LatestSubscription?.Uid;
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(value.trim()) ? value.trim() : null;
}

function subscriptionStartFromPayload(payload: OutsetaWebhookPayload) {
  const account = isPersonPayload(payload)
    ? payload.PersonAccount?.find(personAccount => personAccount.IsPrimary)?.Account
      || payload.PersonAccount?.[0]?.Account
    : payload;
  const value = account?.CurrentSubscription?.StartDate || account?.LatestSubscription?.StartDate;
  return typeof value === 'string' ? value : null;
}

function mapAccountStageToStatus(stage?: number, label?: string): ProfileUpdateData['subscription_status'] {
  return mapOutsetaBillingStage(stage, label);
}

function mapPlanToTier(planName?: string, planUid?: string): ProfileUpdateData['subscription_tier'] {
  return mapOutsetaPlanTier(planName, planUid);
}

function isPaidTier(tier?: ProfileUpdateData['subscription_tier'] | null) {
  return !!tier && tier !== 'free';
}

function preserveStoredMembershipContext(
  incoming: ProfileUpdateData,
  existing: ExistingProfileSnapshot | null
): ProfileUpdateData {
  if (!existing || incoming.plan_uid || incoming.plan_name || !isPaidTier(existing.subscription_tier)) {
    return incoming;
  }

  return {
    ...incoming,
    outseta_account_id: incoming.outseta_account_id || existing.outseta_account_id,
    subscription_tier: isConfiguredDirectoryPass(existing.plan_uid) ? 'directory_pass' : existing.subscription_tier!,
    subscription_start_date: incoming.subscription_start_date || existing.subscription_start_date,
    subscription_end_date: incoming.subscription_end_date || existing.subscription_end_date,
    plan_uid: existing.plan_uid,
    plan_name: existing.plan_name,
    billing_renewal_term: incoming.billing_renewal_term ?? existing.billing_renewal_term,
  };
}

/**
 * Extract profile data from webhook payload
 * Handles both Person Updated and Account/Subscription events
 */
function mapOutsetaToProfile(payload: OutsetaWebhookPayload): ProfileUpdateData {

  // =====================================================
  // PERSON-CENTRIC PAYLOAD (Person Created/Updated)
  // The Person is at root, Account info is nested inside PersonAccount
  // =====================================================
  if (isPersonPayload(payload)) {
    const person = payload;
    const email = person.Email.toLowerCase().trim();

    // Get account info from PersonAccount array if available
    const primaryPersonAccount = person.PersonAccount?.find(pa => pa.IsPrimary)
      || person.PersonAccount?.[0];
    const account = primaryPersonAccount?.Account;

    // For Person events, we may not have full subscription info
    // We'll update what we can
    const subscription = account?.CurrentSubscription || account?.LatestSubscription;
    const plan = subscription?.Plan;

    return {
      outseta_person_uid: person.Uid,
      outseta_account_id: account?.Uid || null,
      user_email: email,
      email: email,
      first_name: person.FirstName || null,
      last_name: person.LastName || null,
      full_name: person.FullName || null,
      display_name: person.FullName || `${person.FirstName || ''} ${person.LastName || ''}`.trim() || null,
      phone: person.PhoneMobile || person.PhoneWork || null,
      subscription_tier: mapPlanToTier(plan?.Name, plan?.Uid),
      subscription_status: mapAccountStageToStatus(account?.AccountStage, account?.AccountStageLabel),
      subscription_start_date: subscription?.StartDate || null,
      subscription_end_date: outsetaSubscriptionEndDate(subscription),
      plan_uid: plan?.Uid || null,
      plan_name: plan?.Name || null,
      billing_renewal_term: subscription?.BillingRenewalTerm ?? null,
      outseta_created_at: person.Created || null,
      outseta_updated_at: person.Updated || new Date().toISOString(),
      outseta_data: payload,
      last_login_at: person.LastLoginDateTime || null,
      last_active_at: new Date().toISOString(),
    };
  }

  // =====================================================
  // ACCOUNT-CENTRIC PAYLOAD (Subscription Started/Updated/Cancelled)
  // The Account is at root, Person info is nested inside PersonAccount
  // =====================================================
  const account = payload as OutsetaAccountPayload;

  // Find primary person from PersonAccount array
  const primaryPersonAccount = account.PersonAccount?.find(pa => pa.IsPrimary)
    || account.PersonAccount?.[0];
  const person = primaryPersonAccount?.Person;

  if (!person?.Email) {
    throw new Error(`No person email in account payload. Account UID: ${account.Uid}`);
  }

  const email = person.Email.toLowerCase().trim();
  const subscription = account.CurrentSubscription || account.LatestSubscription;
  const plan = subscription?.Plan;

  return {
    outseta_person_uid: person.Uid,
    outseta_account_id: account.Uid,
    user_email: email,
    email: email,
    first_name: person.FirstName || null,
    last_name: person.LastName || null,
    full_name: person.FullName || null,
    display_name: person.FullName || `${person.FirstName || ''} ${person.LastName || ''}`.trim() || null,
    phone: person.PhoneMobile || person.PhoneWork || null,
    subscription_tier: mapPlanToTier(plan?.Name, plan?.Uid),
    subscription_status: mapAccountStageToStatus(account.AccountStage, account.AccountStageLabel),
    subscription_start_date: subscription?.StartDate || null,
    subscription_end_date: outsetaSubscriptionEndDate(subscription),
    plan_uid: plan?.Uid || null,
    plan_name: plan?.Name || null,
    billing_renewal_term: subscription?.BillingRenewalTerm ?? null,
    outseta_created_at: person.Created || null,
    outseta_updated_at: person.Updated || new Date().toISOString(),
    outseta_data: payload,
    last_login_at: person.LastLoginDateTime || null,
    last_active_at: new Date().toISOString(),
  };
}

// =================================================================
// ROUTE HANDLERS
// =================================================================

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  const requestId = crypto.randomUUID().slice(0, 8);

  console.log(`[${requestId}] Outseta webhook received`);

  try {
    const bodyText = await request.text();

    // Verify signature
    const webhookSecret = process.env.OUTSETA_WEBHOOK_SECRET;

    // In production, strictly enforce the secret
    if (!webhookSecret && (process.env.NODE_ENV === 'production' || ['verify', 'apply'].includes(process.env.AC_NONRECURRING_SYNC_MODE || ''))) {
      console.error(`[${requestId}] Configuration error: OUTSETA_WEBHOOK_SECRET missing in production`);
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const signature = request.headers.get('x-hub-signature-256') || '';

    // If secret is present, verify it. If missing (non-prod), warn.
    if (webhookSecret) {
      if (!verifyOutsetaSignature(signature, bodyText, webhookSecret)) {
        console.error(`[${requestId}] Signature verification failed`);
        return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
      }
    } else {
      console.warn(`[${requestId}] WARNING: Webhook secret not configured. Skipping signature verification.`);
    }

    // Parse payload
    const payload: OutsetaWebhookPayload = JSON.parse(bodyText);
    const payloadType = isPersonPayload(payload) ? 'Person' : 'Account';
    console.log(`[${requestId}] Payload type: ${payloadType}`);

    if (isFirmBillingEvent(payload)) {
      return NextResponse.json({ profileSynced: false, skipped: true, reason: 'firm_billing' });
    }

    // Map to profile data
    let profileData = mapOutsetaToProfile(payload);
    console.log(`[${requestId}] Processing: ${profileData.email} | Person UID: ${profileData.outseta_person_uid}`);

    const supabase = getSupabaseAdmin();

    // Check if profile exists
    const { data: existing } = await supabase
      .from('profiles')
      .select('id, user_email, outseta_updated_at, outseta_account_id, subscription_tier, subscription_status, subscription_start_date, subscription_end_date, plan_name, plan_uid, billing_renewal_term')
      .eq('user_email', profileData.user_email)
      .single() as { data: ExistingProfileSnapshot | null };

    profileData = preserveStoredMembershipContext(profileData, existing);

    let result;

    if (existing) {
      // IDEMPOTENCY CHECK
      // This only rejects older projection updates. It is not a durable AC
      // delivery receipt and must not be used to claim duplicate-safe recovery.
      if (existing.outseta_updated_at && profileData.outseta_updated_at) {
        const existingTime = new Date(existing.outseta_updated_at).getTime();
        const incomingTime = new Date(profileData.outseta_updated_at).getTime();

        if (existingTime > incomingTime) {
          console.log(`[${requestId}] Skipping update: Incoming payload is older than existing record (${existing.outseta_updated_at})`);
          return NextResponse.json({
            success: true,
            operation: 'skipped',
            reason: 'older_version',
            requestId,
            duration: `${Date.now() - startTime}ms`
          });
        }
      }

      // UPDATE - only update fields we have data for
      // UPDATE - only update fields we have data for
      const updatePayload: Record<string, unknown> = {
        outseta_person_uid: profileData.outseta_person_uid,
        email: profileData.email,
        first_name: profileData.first_name,
        last_name: profileData.last_name,
        full_name: profileData.full_name,
        display_name: profileData.display_name,
        phone: profileData.phone,
        outseta_updated_at: profileData.outseta_updated_at,
        outseta_data: profileData.outseta_data,
        last_active_at: profileData.last_active_at,
      };

      // Only update these if we have values (don't overwrite with nulls)
      if (profileData.outseta_account_id) updatePayload.outseta_account_id = profileData.outseta_account_id;
      if (profileData.plan_uid) updatePayload.plan_uid = profileData.plan_uid;
      if (profileData.plan_name) updatePayload.plan_name = profileData.plan_name;
      if (profileData.subscription_start_date) updatePayload.subscription_start_date = profileData.subscription_start_date;
      if (profileData.subscription_end_date) updatePayload.subscription_end_date = profileData.subscription_end_date;
      if (profileData.billing_renewal_term) updatePayload.billing_renewal_term = profileData.billing_renewal_term;
      if (profileData.last_login_at) updatePayload.last_login_at = profileData.last_login_at;

      // Only update subscription info if we got it from an Account event
      if (payloadType === 'Account' || profileData.plan_name) {
        updatePayload.subscription_tier = profileData.subscription_tier;
        if (profileData.subscription_status) updatePayload.subscription_status = profileData.subscription_status;
      }

      const { data, error } = await supabase
        .from('profiles')
        .update(updatePayload)
        .eq('user_email', profileData.user_email)
        .select('id, user_email, outseta_person_uid, subscription_tier, plan_name')
        .single();

      if (error) throw error;
      result = { operation: 'update', data };

    } else {
      // INSERT new profile
      const { data, error } = await supabase
        .from('profiles')
        .insert(profileData)
        .select('id, user_email, outseta_person_uid, subscription_tier, plan_name')
        .single();

      if (error) throw error;
      result = { operation: 'insert', data };
    }

    const duration = Date.now() - startTime;
    console.log(`[${requestId}] ${result.operation.toUpperCase()} complete in ${duration}ms`);

    // The webhook is the authoritative fallback for account creation. Client-side
    // signup tracking is still useful for attribution, while this guarantees the
    // cohort denominator exists even when a browser event is blocked.
    if (result.operation === 'insert') {
      try {
        await recordConversionEvent(supabase, {
          eventName: 'signup_completed',
          clientEventId: `outseta-signup:${profileData.outseta_person_uid}`,
          memberUid: profileData.outseta_person_uid,
          memberEmail: profileData.email,
          planUid: profileData.plan_uid,
          planName: profileData.plan_name || profileData.subscription_tier,
          eventData: {
            sourcePage: 'outseta_webhook',
            source: 'outseta',
            plan: profileData.subscription_tier,
          },
          occurredAt: profileData.outseta_created_at,
        });
      } catch (conversionError) {
        console.error(`[${requestId}] Signup conversion event failed:`, conversionError);
      }
    }

    // The opt-in no-email path runs AFTER the membership projection exists, so
    // Free signup does not depend on ordering of two provider callbacks. Its
    // fresh account/person/hold read is the authority, never the cached tier.
    if (profileData.subscription_tier === 'free' && ['verify', 'apply'].includes(process.env.AC_NONRECURRING_SYNC_MODE || '')) {
      const { reconcileNonrecurringAccount } = await import('@/lib/nonrecurring-ac-sync');
      const nonrecurringSync = await reconcileNonrecurringAccount(profileData.outseta_account_id || '');
      return NextResponse.json({ profileSynced: true, nonrecurringSync }, {
        status: ['blocked', 'uncertain'].includes(nonrecurringSync.state) ? 409 : 200,
      });
    }

    // TRIGGER AC SYNC
    // We await this to ensure it completes before Vercel freezes the lambda.
    // In a high-volume setup, we might push this to a queue. 
    // For now, inline orchestration as requested.
    let acSync: SyncResult;
    try {
      console.log(`[${requestId}] Starting AC Sync...`);
      const { syncFullProfileDeepData } = await import('@/lib/active-campaign-deep-data');
      acSync = await syncFullProfileDeepData(profileData);
    } catch {
      acSync = {
        status: 'failed', recoveryRequired: true, automaticRetry: false,
        steps: [{ step: 'orchestration', state: 'failed', code: 'unexpected_failure' }],
        logs: ['orchestration:failed:unexpected_failure'],
      };
    }
    if (acSync.recoveryRequired) {
      console.error(`[${requestId}] AC sync requires recovery`, { status: acSync.status, steps: acSync.steps });
    } else {
      console.log(`[${requestId}] AC sync result`, { status: acSync.status, steps: acSync.steps });
    }

    if (!acSync.recoveryRequired && profileData.subscription_tier !== 'directory_pass') {
      const journeyRouting = await emitFreeJourneySourceEvent({
        kind: 'signup',
        occurredAt: subscriptionStartFromPayload(payload) || profileData.outseta_created_at,
        outsetaPersonUid: profileData.outseta_person_uid,
        subscriptionUid: subscriptionUidFromPayload(payload),
      });
      if (journeyRouting.recoveryRequired) {
        console.error(`[${requestId}] Free journey routing requires recovery`, {
          code: journeyRouting.code,
          httpStatus: journeyRouting.httpStatus,
        });
      }
    }

    // Fire AC server-side events only when the subscription actually changes.
    // This gives #513 and GA4-style reporting a reliable upgrade/purchase signal
    // without emitting duplicate subscription_created events on routine profile updates.
    let lifecycleEventLogs: string[] = [];
    try {
      const {
        trackPurchase,
        trackSubscriptionCreated,
        trackSubscriptionUpgraded,
      } = await import('@/lib/ac-event-tracking');

      const lifecycleDecision = buildPaidLifecycleDecision({
        operation: result.operation,
        previous: existing,
        current: profileData,
      });

      if (lifecycleDecision.shouldTrack && lifecycleDecision.purchasePayload) {
        try {
          await recordConversionEvent(supabase, {
            eventName: 'purchase',
            clientEventId: `outseta-purchase:${profileData.outseta_person_uid}:${profileData.plan_uid || profileData.subscription_tier}:${profileData.subscription_start_date || profileData.outseta_updated_at}`,
            memberUid: profileData.outseta_person_uid,
            memberEmail: profileData.email,
            planUid: profileData.plan_uid,
            planName: lifecycleDecision.subscriptionPlan || profileData.plan_name || profileData.subscription_tier,
            eventData: {
              sourcePage: 'outseta_webhook',
              source: 'outseta',
              previousPlan: lifecycleDecision.previousPlan || 'free',
              value: lifecycleDecision.subscriptionAmount || 0,
              currency: 'USD',
            },
            occurredAt: profileData.subscription_start_date || profileData.outseta_updated_at,
          });
          lifecycleEventLogs.push('conversion_purchase=recorded');
        } catch (conversionError) {
          console.error(`[${requestId}] Purchase conversion event failed:`, conversionError);
          lifecycleEventLogs.push('conversion_purchase=not_recorded');
        }

        const purchaseTracked = await trackPurchase(profileData.email, lifecycleDecision.purchasePayload);
        lifecycleEventLogs.push(`purchase=${purchaseTracked ? 'tracked' : 'not_tracked'}`);

        if (lifecycleDecision.subscriptionEvent === 'subscription_created') {
          const createdTracked = await trackSubscriptionCreated(
            profileData.email,
            lifecycleDecision.subscriptionPlan || profileData.plan_name || profileData.subscription_tier,
            lifecycleDecision.subscriptionAmount || 0
          );
          lifecycleEventLogs.push(`subscription_created=${createdTracked ? 'tracked' : 'not_tracked'}`);
        } else {
          const upgradedTracked = await trackSubscriptionUpgraded(
            profileData.email,
            lifecycleDecision.previousPlan || 'free',
            lifecycleDecision.subscriptionPlan || profileData.plan_name || profileData.subscription_tier
          );
          lifecycleEventLogs.push(`subscription_upgraded=${upgradedTracked ? 'tracked' : 'not_tracked'}`);
        }
      } else {
        lifecycleEventLogs.push(`no_subscription_event_needed:${lifecycleDecision.reason}`);
      }
    } catch (eventErr) {
      console.error(`[${requestId}] AC Event Tracking Failed:`, eventErr);
      lifecycleEventLogs.push(`event tracking failed: ${eventErr}`);
    }

    return NextResponse.json({
      // Acknowledge the saved membership projection without inviting Outseta to
      // replay all side effects. AC recovery is explicit and requires readback;
      // this HTTP 200 is not a claim that every marketing operation completed.
      success: !acSync.recoveryRequired,
      profileSynced: true,
      ...result,
      acSync,
      lifecycleEvents: lifecycleEventLogs,
      requestId,
      duration: `${Date.now() - startTime}ms`
    });

  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[${requestId}] Error after ${duration}ms:`, error);
    return NextResponse.json(
      { error: 'Processing failed', details: (error as Error).message, requestId },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'active',
    service: 'Nested Objects - Outseta Webhook',
    timestamp: new Date().toISOString()
  });
}
