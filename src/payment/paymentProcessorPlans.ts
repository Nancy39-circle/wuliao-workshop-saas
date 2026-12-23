import { env } from "wasp/server";
import { paymentPlansSchema } from "./env";
import { type PaymentPlan, PaymentPlanId } from "./plans";

/**
 * The ID under which this payment plan is identified on your payment processor.
 *
 * E.g. price id on Stripe, or variant id on LemonSqueezy.
 */
function getPaymentProcessorPlanIds(): Record<PaymentPlanId, string> {
  const config = paymentPlansSchema.parse(env);
  return {
    [PaymentPlanId.Hobby]: config.PAYMENTS_HOBBY_SUBSCRIPTION_PLAN_ID,
    [PaymentPlanId.Pro]: config.PAYMENTS_PRO_SUBSCRIPTION_PLAN_ID,
    [PaymentPlanId.Credits10]: config.PAYMENTS_CREDITS_10_PLAN_ID,
  };
}

/**
 * Returns your payment processor plan ID for a given Open SaaS `PaymentPlan`.
 */
export function getPaymentProcessorPlanId(paymentPlan: PaymentPlan): string {
  return getPaymentProcessorPlanIds()[paymentPlan.id];
}

/**
 * Returns Open SaaS `PaymentPlanId` for some payment provider's plan ID.
 *
 * Different payment providers track plan ID in different ways.
 * e.g. Stripe price ID, Polar product ID...
 */
export function getPaymentPlanIdByPaymentProcessorPlanId(
  paymentProcessorPlanId: string,
): PaymentPlanId {
  for (const [planId, processorPlanId] of Object.entries(
    getPaymentProcessorPlanIds(),
  )) {
    if (processorPlanId === paymentProcessorPlanId) {
      return planId as PaymentPlanId;
    }
  }

  throw new Error(
    `Unknown payment processor plan ID: ${paymentProcessorPlanId}`,
  );
}
