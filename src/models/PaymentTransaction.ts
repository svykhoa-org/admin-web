import type { AbstractModel } from './AbstractModel'

export enum ReviewTransactionStatus {
  REVIEW_REQUIRED = 'REVIEW_REQUIRED',
  UNMATCHED = 'UNMATCHED',
}

/** A provider transfer that no order absorbed — settled by staff by hand. */
export interface ReviewTransaction extends AbstractModel {
  matchStatus: ReviewTransactionStatus
  exceptionReason: string | null
  amountMinor: string
  currency: string
  occurredAt: string
  paymentReference: string | null
  extractedPaymentCode: string | null
  order: { id: string; orderCode: string } | null
}
