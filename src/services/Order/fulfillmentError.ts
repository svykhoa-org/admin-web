import axiosInstance from '@/lib/axios'
import type { OrderFulfillmentError } from '@/models/Order'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'

interface OrderPaymentStatus {
  fulfillment: { status: string | null; lastError?: OrderFulfillmentError | null }
}

/** Why the latest grant attempt of an order failed (staff-only field). */
export async function getOrderFulfillmentError(input: {
  id: string
}): Promise<OrderFulfillmentError | null> {
  const response = await axiosInstance.get<ApiDetailResponse<OrderPaymentStatus>>(
    `/orders/${input.id}/payment`,
  )
  return unwrapDetail(response.data).fulfillment.lastError ?? null
}
