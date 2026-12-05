'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/app-shell';
import { postedOn } from '@/components/bulletin';
import { ConfirmButton, PageTitle, Select, Status } from '@/components/ui-kit';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, useApi } from '@/lib/api';
import { rupiah } from '@/lib/school';

const statusText = { PENDING: 'Menunggu', READY: 'Siap diambil', COMPLETED: 'Selesai', CANCELLED: 'Dibatalkan' };

interface Order {
  id: string;
  ordererName: string;
  status: keyof typeof statusText;
  total: number;
  note: string | null;
  createdAt: string;
  items: { name: string; price: number; quantity: number }[];
}

export default function CanteenOrders() {
  const role = useSession().me.membership?.role;
  const admin = role === 'SCHOOL_ADMIN';
  const allowed = admin || role === 'TEACHER' || role === 'STUDENT';
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const orders = useApi<Order[]>(allowed ? `/canteen-orders${status ? `?status=${status}` : ''}` : null);
  const { reload } = orders;

  // New orders and status changes show up without refreshing the page.
  useEffect(() => {
    const timer = setInterval(reload, 30_000);
    return () => clearInterval(timer);
  }, [reload]);

  if (!allowed) return <Status error="Anda tidak memiliki akses ke halaman ini." />;

  const act = async (path: string, body: object = {}) => {
    await api(path, { method: 'POST', body });
    reload();
  };
  const move = (order: Order, next: 'READY' | 'COMPLETED') => {
    setError('');
    act(`/canteen-orders/${order.id}/status`, { status: next }).catch((failure: Error) => setError(failure.message));
  };

  return (
    <>
      <PageTitle title={admin ? 'Pesanan Kantin' : 'Pesanan Saya'} description="Pembayaran tunai saat pesanan diambil. Halaman ini diperbarui tiap 30 detik." />
      <p className="text-sm"><Link href="/m/e-kantin" className="font-semibold text-primary hover:underline">Buka menu kantin</Link></p>
      <div className="w-48">
        <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Semua</option>
          {Object.entries(statusText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Status loading={orders.loading} error={orders.error} empty={orders.data?.length === 0 ? 'Belum ada pesanan.' : undefined} />
      <ul className="grid gap-3">
        {orders.data?.map((order) => {
          const open = order.status === 'PENDING' || order.status === 'READY';
          return (
            <li key={order.id} className="grid gap-2 rounded-xl border bg-card p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto font-bold break-words">{admin ? order.ordererName : postedOn(order.createdAt)}</h2>
                <p className="font-bold">{rupiah(order.total)}</p>
                <Badge variant="secondary">{statusText[order.status]}</Badge>
              </div>
              <ul className="text-sm">
                {order.items.map((item, index) => <li key={index}>{item.quantity} x {item.name} ({rupiah(item.price)})</li>)}
              </ul>
              {order.note && <p className="text-sm text-muted-foreground">Catatan: {order.note}</p>}
              {admin && <p className="text-xs text-muted-foreground">Dipesan {postedOn(order.createdAt)}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                {admin && order.status === 'PENDING' && <Button type="button" size="sm" onClick={() => move(order, 'READY')}>Siap diambil</Button>}
                {admin && order.status === 'READY' && <Button type="button" size="sm" onClick={() => move(order, 'COMPLETED')}>Sudah diambil dan dibayar</Button>}
                {admin && open && (
                  <ConfirmButton label="Batalkan" yes="Ya, batalkan" onConfirm={() => act(`/canteen-orders/${order.id}/status`, { status: 'CANCELLED' })} />
                )}
                {!admin && order.status === 'PENDING' && (
                  <ConfirmButton label="Batalkan" yes="Ya, batalkan" onConfirm={() => act(`/canteen-orders/${order.id}/cancel`)} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
