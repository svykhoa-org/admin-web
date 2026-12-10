import axiosInstance from '@/lib/axios'
import type { Order } from '@/models/Order'
import type { ApiDetailResponse } from '@/types/api'
import { unwrapDetail } from '@/utils/apiResponse'

export async function retryOrderFulfillment(input: { id: string }): Promise<Order> {
  const response = await axiosInstance.post<ApiDetailResponse<Order>>(
    `/orders/${input.id}/fulfillment/retry`,
  )
  return unwrapDetail(response.data)
}
