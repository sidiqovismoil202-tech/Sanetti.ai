import type { PaymentProvider, StorePaymentSettings } from '../types';

export interface PaymentProviderAdapter {
  id: PaymentProvider;
  label: string;
  description: string;
  enabled: boolean;
  requiresReceipt: boolean;
  /**
   * Future integration hook for Click / Payme checkout session initiation.
   * For manual card transfer, receipt upload is required before order submission.
   */
  initiate?: (params: {
    orderCode: string;
    totalAmount: number;
    settings: StorePaymentSettings | null;
  }) => Promise<{ redirectUrl?: string; transactionId?: string }>;
}

export const PAYMENT_PROVIDERS: PaymentProviderAdapter[] = [
  {
    id: 'card_transfer',
    label: "Karta orqali o'tkazma",
    description: "Click, Payme yoki bank ilovasi orqali do'kon kartasiga o'tkazing va chek rasmini yuklang.",
    enabled: true,
    requiresReceipt: true,
  },
  {
    id: 'click',
    label: 'Click (tez kunda)',
    description: "Click to'lov tizimini keyinchalik ulash uchun tayyor.",
    enabled: false,
    requiresReceipt: false,
  },
  {
    id: 'payme',
    label: 'Payme (tez kunda)',
    description: "Payme to'lov tizimini keyinchalik ulash uchun tayyor.",
    enabled: false,
    requiresReceipt: false,
  },
];

export function getActivePaymentProvider(): PaymentProviderAdapter {
  return PAYMENT_PROVIDERS.find((p) => p.enabled) ?? PAYMENT_PROVIDERS[0];
}
