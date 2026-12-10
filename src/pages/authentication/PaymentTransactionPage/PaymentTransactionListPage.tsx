import { DataTable } from '@/components/DataTable/DataTable'
import { useList } from '@/hooks'
import type { ReviewTransaction } from '@/models/PaymentTransaction'
import { ReviewTransactionStatus } from '@/models/PaymentTransaction'
import { RoutePath } from '@/router/RoutePath'
import { listReviewTransactions } from '@/services/PaymentTransaction'
import { formatOrderAmount } from '@/utils/formatOrderAmount'
import { formatTimestamp } from '@/utils/time'
import { Alert, Card, Select, Space, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Link } from 'react-router-dom'

const statusLabel: Record<ReviewTransactionStatus, string> = {
  [ReviewTransactionStatus.REVIEW_REQUIRED]: 'Cần kiểm tra',
  [ReviewTransactionStatus.UNMATCHED]: 'Không khớp đơn',
}

const statusColor: Record<ReviewTransactionStatus, string> = {
  [ReviewTransactionStatus.REVIEW_REQUIRED]: 'warning',
  [ReviewTransactionStatus.UNMATCHED]: 'error',
}

// Reasons the payment worker records when a transfer is not applied.
const reasonLabel: Record<string, string> = {
  AMOUNT_MISMATCH: 'Sai số tiền',
  DUPLICATE_PAYMENT: 'Chuyển trùng (đơn đã thanh toán)',
  LATE_PAYMENT: 'Chuyển sau khi hết hạn',
  AMBIGUOUS_CODE: 'Không tìm thấy mã thanh toán',
  INVALID_PROVIDER_STATE: 'Trạng thái giao dịch không hợp lệ',
  REVERSAL: 'Giao dịch đảo/hoàn',
  WRONG_DIRECTION: 'Tiền ra, không phải tiền vào',
  UNSUPPORTED_CURRENCY: 'Sai loại tiền tệ',
}

interface ListParams {
  page: number
  pageSize: number
  status?: ReviewTransactionStatus
}

export const PaymentTransactionListPage = () => {
  const {
    items,
    data: listData,
    isLoading,
    params,
    setParams,
  } = useList<ReviewTransaction, ListParams>(
    current =>
      listReviewTransactions({
        page: current.page,
        limit: current.pageSize,
        status: current.status,
      }),
    { initialParams: { page: 1, pageSize: 20 } },
  )

  const columns: ColumnsType<ReviewTransaction> = [
    {
      title: 'Thời điểm',
      dataIndex: 'occurredAt',
      key: 'occurredAt',
      width: 180,
      render: (value: string) => formatTimestamp(value),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'matchStatus',
      key: 'matchStatus',
      width: 150,
      render: (value: ReviewTransactionStatus) => (
        <Tag color={statusColor[value]}>{statusLabel[value]}</Tag>
      ),
    },
    {
      title: 'Lý do',
      dataIndex: 'exceptionReason',
      key: 'exceptionReason',
      render: (value: string | null) =>
        value ? (
          (reasonLabel[value] ?? value)
        ) : (
          <Typography.Text type="secondary">-</Typography.Text>
        ),
    },
    {
      title: 'Số tiền',
      key: 'amount',
      width: 160,
      align: 'right',
      render: (_, record) => `${formatOrderAmount(record.amountMinor, 0)} ${record.currency}`,
    },
    {
      title: 'Mã thanh toán',
      dataIndex: 'extractedPaymentCode',
      key: 'extractedPaymentCode',
      width: 150,
      render: (value: string | null) =>
        value ?? <Typography.Text type="secondary">-</Typography.Text>,
    },
    {
      title: 'Nội dung chuyển khoản',
      dataIndex: 'paymentReference',
      key: 'paymentReference',
      render: (value: string | null) =>
        value ?? <Typography.Text type="secondary">-</Typography.Text>,
    },
    {
      title: 'Đơn liên quan',
      key: 'order',
      width: 170,
      render: (_, record) =>
        record.order ? (
          <Link to={RoutePath.OrderDetailPage.getPath(record.order.id)}>
            {record.order.orderCode}
          </Link>
        ) : (
          <Typography.Text type="secondary">Không xác định</Typography.Text>
        ),
    },
  ]

  return (
    <Space direction="vertical" size={16} className="w-full">
      <Alert
        type="info"
        showIcon
        message="Giao dịch đã nhận nhưng chưa được áp vào đơn nào"
        description="Hệ thống không tự xử lý các giao dịch này. Đối chiếu với sao kê, rồi hoàn tiền cho khách hoặc xử lý đơn liên quan thủ công."
      />
      <Card>
        <DataTable<ReviewTransaction>
          title="Giao dịch cần kiểm tra"
          columns={columns}
          dataSource={items}
          loading={isLoading}
          extraAction={{
            items: [
              <Select
                key="status"
                allowClear
                placeholder="Trạng thái"
                style={{ width: 180 }}
                value={params.status}
                onChange={value =>
                  setParams(current => ({ ...current, status: value ?? undefined, page: 1 }))
                }
                options={Object.values(ReviewTransactionStatus).map(value => ({
                  label: statusLabel[value],
                  value,
                }))}
              />,
            ],
          }}
          paginationAction={{
            showPagination: true,
            currentPage: listData?.pagination.page ?? params.page,
            pageSize: listData?.pagination.pageSize ?? params.pageSize,
            totalRecords: listData?.pagination.totalItems ?? 0,
            showSizeChanger: true,
            pageSizeOptions: [20, 50, 100],
            onPageChange(page, pageSize) {
              setParams(p => ({ ...p, page, pageSize }))
            },
          }}
        />
      </Card>
    </Space>
  )
}
