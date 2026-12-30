import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Package, TrendingUp, Truck, Users } from 'lucide-react';
import type {
  AuthUser,
  Order,
  OrderStatus,
  Product,
  SupplierZone,
  TeamGroup,
} from '../types/marketplace';
import { fetchAdminUsers } from '../utils/api';
import {
  computeFinancialSummary,
  downloadFinancialExcelReport,
  downloadUsersExcelReport,
} from '../utils/excelExport';
import { ORDER_STATUS_META, formatFcfa } from '../utils/format';

interface AdminReportsPanelProps {
  orders: Order[];
  products: Product[];
  suppliers: SupplierZone[];
  teams: TeamGroup[];
  teamMembers: AuthUser[];
  buyerCount: number;
  sellerCount: number;
  isOwner: boolean;
  canUsers: boolean;
  canOrders: boolean;
  canCosts: boolean;
  onToast: (message: string) => void;
}

const STATUS_ORDER: OrderStatus[] = [
  'nouvelle',
  'negociation_whatsapp',
  'confirmee',
  'en_livraison',
  'livree',
  'annulee',
];

function formatPct(value: number): string {
  return `${(value * 100).toFixed(1).replace('.', ',')} %`;
}

export function AdminReportsPanel({
  orders,
  products,
  suppliers,
  teams,
  teamMembers,
  buyerCount,
  sellerCount,
  isOwner,
  canUsers,
  canOrders,
  canCosts,
  onToast,
}: AdminReportsPanelProps) {
  const [deliveryCostPct, setDeliveryCostPct] = useState(80);
  const [scope, setScope] = useState<'validated' | 'active'>('active');
  const [exportingUsers, setExportingUsers] = useState(false);

  const canFinance = isOwner || (canOrders && canCosts);

  const summary = useMemo(
    () => computeFinancialSummary(orders, products, deliveryCostPct),
    [orders, products, deliveryCostPct]
  );

  const activeTotals = scope === 'validated' ? summary.validated : summary.active;

  const handleExportUsers = async () => {
    setExportingUsers(true);
    try {
      const res = await fetchAdminUsers();
      downloadUsersExcelReport({
        users: res.users,
        teamMembers,
        teams,
        suppliers,
        includeTeam: isOwner,
      });
      onToast(
        `Fichier Excel téléchargé (${res.users.length} compte(s) acheteur/vendeur${
          isOwner ? ` + ${teamMembers.length} équipe` : ''
        }).`
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : 'Impossible de générer le fichier utilisateurs.'
      );
    } finally {
      setExportingUsers(false);
    }
  };

  const handleExportFinance = () => {
    try {
      downloadFinancialExcelReport({
        orders,
        products,
        deliveryCostPct,
      });
      onToast(
        `Fichier Excel CA & Marges téléchargé (${orders.length} commande(s), formules dynamiques incluses).`
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : 'Impossible de générer le fichier financier.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + 2 Excel Workbook Download Cards */}
      <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-normal text-[#141916]">
              Exports Excel & Marges financières
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#525C55]">
              Téléchargez de vrais classeurs <strong>.xlsx</strong> avec formules automatiques — compatibles <strong>Microsoft Excel</strong>, LibreOffice et importables en un clic dans <strong>Google Sheets</strong>.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#C8D8D0] bg-[#EBF1EE] px-2.5 py-1 text-xs font-medium text-[#1F4A3A]">
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Format .xlsx natif</span>
          </span>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {/* Card 1: Users by Category */}
          {canUsers ? (
            <div className="flex flex-col justify-between rounded-lg border border-[#E2E5E2] bg-[#F8F9F8] p-5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#141916]">
                  <Users className="h-4 w-4 text-[#1F4A3A]" aria-hidden="true" />
                  <span>Utilisateurs par catégorie</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#525C55]">
                  Classeur multi-onglets : <strong>Résumé</strong> (totaux & % par formules), <strong>Acheteurs</strong> (particuliers, commerçants, restaurants), <strong>Vendeurs</strong> (par zone)
                  {isOwner ? (
                    <>
                      , <strong>Équipe Pro</strong>
                    </>
                  ) : null}{' '}
                  et <strong>Tous</strong>.
                </p>
                <p className="mt-2 font-mono text-xs text-[#1F4A3A]">
                  {buyerCount} acheteur{buyerCount > 1 ? 's' : ''} · {sellerCount} vendeur
                  {sellerCount > 1 ? 's' : ''}
                  {isOwner ? ` · ${teamMembers.length} équipe` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={exportingUsers}
                onClick={() => {
                  void handleExportUsers();
                }}
                className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md border border-[#1F4A3A] bg-white px-4 py-2 text-xs font-medium text-[#1F4A3A] transition-colors hover:bg-[#EBF1EE] disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {exportingUsers
                    ? 'Préparation du classeur...'
                    : 'Télécharger Utilisateurs (.xlsx)'}
                </span>
              </button>
            </div>
          ) : null}

          {/* Card 2: Revenue & Margins */}
          {canFinance ? (
            <div className="flex flex-col justify-between rounded-lg border border-[#C8D8D0] bg-[#EBF1EE]/60 p-5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1F4A3A]">
                  <TrendingUp className="h-4 w-4 text-[#1F4A3A]" aria-hidden="true" />
                  <span>Chiffres d’affaires & Marges</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#525C55]">
                  Classeur financier à 3 onglets (<strong>Synthèse</strong>, <strong>Détail commandes</strong>, <strong>Par produit</strong>) avec formules Excel dynamiques différenciant les marges <strong>produits</strong>, <strong>livraisons</strong> et <strong>globales</strong>.
                </p>
                <p className="mt-2 font-mono text-xs text-[#1F4A3A]">
                  {orders.length} commande{orders.length > 1 ? 's' : ''} · {summary.byProduct.length} produit
                  {summary.byProduct.length > 1 ? 's' : ''} vendu{summary.byProduct.length > 1 ? 's' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportFinance}
                className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-md bg-[#1F4A3A] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#16362A] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Télécharger CA & Marges (.xlsx)</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Live Revenue & Margin Breakdown */}
      {canFinance ? (
        <>
          <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
            <div className="flex flex-col gap-4 border-b border-[#EFF2F0] pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-wrap items-center gap-2 rounded-md bg-[#EFF2F0] p-1">
                <button
                  type="button"
                  onClick={() => setScope('active')}
                  className={`min-h-[34px] rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                    scope === 'active'
                      ? 'bg-white text-[#141916] shadow-xs'
                      : 'text-[#525C55] hover:text-[#141916]'
                  }`}
                >
                  Toutes actives ({summary.active.count})
                </button>
                <button
                  type="button"
                  onClick={() => setScope('validated')}
                  className={`min-h-[34px] rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                    scope === 'validated'
                      ? 'bg-white text-[#141916] shadow-xs'
                      : 'text-[#525C55] hover:text-[#141916]'
                  }`}
                >
                  Validées / Livrées ({summary.validated.count})
                </button>
              </div>

              <label className="flex flex-col gap-1 text-xs text-[#525C55] sm:items-end">
                <span className="font-medium text-[#141916]">
                  Coût estimé livreur :{' '}
                  <span className="font-mono text-[#1F4A3A]">{deliveryCostPct} %</span> des frais facturés
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={deliveryCostPct}
                    onChange={(e) => setDeliveryCostPct(Number(e.target.value))}
                    className="w-36 accent-[#1F4A3A]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={deliveryCostPct}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val)) {
                        setDeliveryCostPct(Math.min(100, Math.max(0, Math.round(val))));
                      }
                    }}
                    className="w-16 rounded border border-[#E2E5E2] px-2 py-1 text-right font-mono text-xs tabular-nums text-[#141916]"
                  />
                </div>
                <span className="text-[11px] text-[#6E7871]">
                  Aussi modifiable dans la cellule jaune C4 de l’Excel
                </span>
              </label>
            </div>

            {/* 3-Column Differentiated Margin Cards */}
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {/* Produits */}
              <div className="rounded-lg border border-[#E2E5E2] bg-[#F8F9F8] p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#525C55]">
                  <Package className="h-3.5 w-3.5 text-[#1F4A3A]" aria-hidden="true" />
                  <span>1. Ventes Produits</span>
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525C55]">CA Produits net</span>
                    <span className="font-mono font-medium tabular-nums text-[#141916]">
                      {formatFcfa(activeTotals.productRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525C55]">Coût plancher</span>
                    <span className="font-mono tabular-nums text-[#6E7871]">
                      − {formatFcfa(activeTotals.productCost)}
                    </span>
                  </div>
                </div>
                <div className="mt-3 border-t border-[#E2E5E2] pt-3">
                  <p className="text-[11px] text-[#525C55]">Marge Produits</p>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#1F4A3A]">
                      {formatFcfa(activeTotals.productMargin)}
                    </span>
                    <span className="font-mono text-xs font-medium text-[#1F4A3A]">
                      {formatPct(activeTotals.productMarginPct)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Livraisons */}
              <div className="rounded-lg border border-[#E2E5E2] bg-[#F8F9F8] p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#525C55]">
                  <Truck className="h-3.5 w-3.5 text-[#1F4A3A]" aria-hidden="true" />
                  <span>2. Livraisons</span>
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525C55]">CA Livraisons facturé</span>
                    <span className="font-mono font-medium tabular-nums text-[#141916]">
                      {formatFcfa(activeTotals.deliveryRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525C55]">Coût livreur ({deliveryCostPct}%)</span>
                    <span className="font-mono tabular-nums text-[#6E7871]">
                      − {formatFcfa(activeTotals.deliveryCost)}
                    </span>
                  </div>
                </div>
                <div className="mt-3 border-t border-[#E2E5E2] pt-3">
                  <p className="text-[11px] text-[#525C55]">Marge Livraisons</p>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#1F4A3A]">
                      {formatFcfa(activeTotals.deliveryMargin)}
                    </span>
                    <span className="font-mono text-xs font-medium text-[#1F4A3A]">
                      {formatPct(activeTotals.deliveryMarginPct)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Global */}
              <div className="rounded-lg border border-[#1F4A3A]/35 bg-[#EBF1EE] p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1F4A3A]">
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>3. Résultat Global</span>
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525C55]">CA Global (Prod. + Livr.)</span>
                    <span className="font-mono font-semibold tabular-nums text-[#141916]">
                      {formatFcfa(activeTotals.globalRevenue)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#525C55]">Coûts totaux estimés</span>
                    <span className="font-mono tabular-nums text-[#525C55]">
                      − {formatFcfa(activeTotals.productCost + activeTotals.deliveryCost)}
                    </span>
                  </div>
                </div>
                <div className="mt-3 border-t border-[#C8D8D0] pt-3">
                  <p className="text-[11px] font-medium text-[#1F4A3A]">Marge Globale</p>
                  <div className="mt-0.5 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-lg font-semibold tabular-nums text-[#1F4A3A]">
                      {formatFcfa(activeTotals.globalMargin)}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#1F4A3A]">
                      {formatPct(activeTotals.globalMarginPct)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Breakdown by Order Status */}
          <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
            <h3 className="text-sm font-semibold text-[#141916]">
              Détail par statut de commande
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E5E2] text-[#525C55]">
                    <th className="py-2 pr-4 font-medium">Statut</th>
                    <th className="py-2 px-3 text-right font-medium">Cmds</th>
                    <th className="py-2 px-3 text-right font-medium">CA Global</th>
                    <th className="py-2 px-3 text-right font-medium">Marge Prod.</th>
                    <th className="py-2 px-3 text-right font-medium">Marge Livr.</th>
                    <th className="py-2 pl-3 text-right font-medium">Marge Globale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF2F0]">
                  {STATUS_ORDER.map((st) => {
                    const row = summary.byStatus[st];
                    return (
                      <tr key={st}>
                        <td className="py-2.5 pr-4 font-medium text-[#141916]">
                          {ORDER_STATUS_META[st]?.label ?? st}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#525C55]">
                          {row.count}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#141916]">
                          {formatFcfa(row.totalRevenue)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#525C55]">
                          {formatFcfa(row.productMargin)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#525C55]">
                          {formatFcfa(row.deliveryMargin)}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums text-[#1F4A3A]">
                          {formatFcfa(row.globalMargin)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top Products by Margin */}
          {summary.byProduct.length > 0 ? (
            <div className="rounded-lg border border-[#E2E5E2] bg-white p-6">
              <h3 className="text-sm font-semibold text-[#141916]">
                Rentabilité par produit (commandes actives)
              </h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E5E2] text-[#525C55]">
                      <th className="py-2 pr-4 font-medium">Produit</th>
                      <th className="py-2 px-3 text-right font-medium">Qté</th>
                      <th className="py-2 px-3 text-right font-medium">CA Produit</th>
                      <th className="py-2 px-3 text-right font-medium">Coût plancher</th>
                      <th className="py-2 px-3 text-right font-medium">Marge</th>
                      <th className="py-2 pl-3 text-right font-medium">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF2F0]">
                    {summary.byProduct.slice(0, 12).map((p) => (
                      <tr key={p.productId}>
                        <td className="py-2.5 pr-4 font-medium text-[#141916]">{p.title}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#525C55]">
                          {p.qty}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#141916]">
                          {formatFcfa(p.revenue)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#6E7871]">
                          {formatFcfa(p.cost)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-[#1F4A3A]">
                          {formatFcfa(p.margin)}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-[#1F4A3A]">
                          {formatPct(p.marginPct)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
