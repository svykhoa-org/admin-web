import axiosInstance from '@/lib/axios'
import type { ReviewTransaction, ReviewTransactionStatus } from '@/models/PaymentTransaction'
import type { ApiListData, ApiListResponse } from '@/types/api'
import { unwrapList } from '@/utils/apiResponse'

export interface ListReviewTransactionInput {
  page: number
  limit: number
  status?: ReviewTransactionStatus
}

export async function listReviewTransactions(
  input: ListReviewTransactionInput,
): Promise<ApiListData<ReviewTransaction>> {
  const response = await axiosInstance.get<ApiListResponse<ReviewTransaction>>(
    '/payment-transactions',
    { params: input },
  )
  return unwrapList(response.data)
}
