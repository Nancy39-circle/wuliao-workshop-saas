import type { CheckoutSession, PaymentProcessorId } from "./paymentProcessor";
import { stripePaymentProcessorClient } from "./stripe/paymentProcessorClient";

/**
 * The client-side part of a payment processor, which opens the checkout
 * session created by the server-side payment processor.
 */
export interface PaymentProcessorClient {
  id: PaymentProcessorId;
  openCheckout: (session: CheckoutSession) => Promise<void>;
}

// 与 src/payment/paymentProcessor.ts 一致：Stripe。
export const paymentProcessorClient: PaymentProcessorClient =
  stripePaymentProcessorClient;
