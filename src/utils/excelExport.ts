import { strToU8, zipSync } from 'fflate';
import type {
  AuthUser,
  Order,
  OrderStatus,
  Product,
  SupplierZone,
  TeamGroup,
} from '../types/marketplace';
import { ORDER_STATUS_META, formatDateFr } from './format';

type CellType = 'str' | 'num' | 'formula';

interface XlsxCell {
  type: CellType;
  value?: string | number;
  formula?: string;
  cached?: number;
  style?: number;
}

interface XlsxSheet {
  name: string;
  colWidths: number[];
  freezeRow?: number;
  rows: (XlsxCell | string | number | null | undefined)[][];
}

// Style indices matching xl/styles.xml below
const ST = {
  NORMAL: 0,
  HEADER: 1,
  SECTION: 2,
  FCFA: 3,
  FCFA_TOTAL: 4,
  PCT: 5,
  PCT_TOTAL: 6,
  INT: 7,
  INT_TOTAL: 8,
  BOLD: 9,
  EDIT_PCT: 10,
  TITLE: 11,
  FCFA_HIGHLIGHT: 12,
  PCT_HIGHLIGHT: 13,
} as const;

function xmlEscape(input: string): string {
  return input
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(name: string, used: Set<string>): string {
  const cleaned = name
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31) || 'Feuille';
  let candidate = cleaned;
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`;
    candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    counter += 1;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function colLetter(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function toCellObj(raw: XlsxCell | string | number | null | undefined): XlsxCell {
  if (raw === null || raw === undefined) {
    return { type: 'str', value: '', style: ST.NORMAL };
  }
  if (typeof raw === 'number') {
    return { type: 'num', value: Number.isFinite(raw) ? raw : 0, style: ST.NORMAL };
  }
  if (typeof raw === 'string') {
    return { type: 'str', value: raw, style: ST.NORMAL };
  }
  return raw;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="#,##0 &quot;FCFA&quot;"/>
    <numFmt numFmtId="165" formatCode="0.0%"/>
    <numFmt numFmtId="166" formatCode="#,##0"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="10"/><color rgb="FF141916"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1F4A3A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF141916"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FF1F4A3A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F4A3A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEBF1EE"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F4F2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF8DC"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD6DDD8"/></left>
      <right style="thin"><color rgb="FFD6DDD8"/></right>
      <top style="thin"><color rgb="FFD6DDD8"/></top>
      <bottom style="thin"><color rgb="FFD6DDD8"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFB5C2B9"/></left>
      <right style="thin"><color rgb="FFB5C2B9"/></right>
      <top style="medium"><color rgb="FF1F4A3A"/></top>
      <bottom style="thin"><color rgb="FF1F4A3A"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="14">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="4" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="3" fillId="4" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="3" fillId="4" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="165" fontId="3" fillId="5" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="2" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

function buildWorksheetXml(sheet: XlsxSheet): string {
  const colsXml = sheet.colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const sheetViewsXml =
    sheet.freezeRow && sheet.freezeRow > 0
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.freezeRow}" topLeftCell="A${sheet.freezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  const rowsXml = sheet.rows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const cellsXml = row
        .map((raw, cIdx) => {
          const cell = toCellObj(raw);
          const ref = `${colLetter(cIdx)}${rNum}`;
          const styleAttr = ` s="${cell.style ?? ST.NORMAL}"`;
          if (cell.type === 'formula' && cell.formula) {
            const safeVal =
              typeof cell.cached === 'number' && Number.isFinite(cell.cached)
                ? cell.cached
                : 0;
            return `<c r="${ref}"${styleAttr}><f>${xmlEscape(cell.formula)}</f><v>${safeVal}</v></c>`;
          }
          if (cell.type === 'num') {
            const safeNum =
              typeof cell.value === 'number' && Number.isFinite(cell.value)
                ? cell.value
                : 0;
            return `<c r="${ref}"${styleAttr}><v>${safeNum}</v></c>`;
          }
          const text = String(cell.value ?? '');
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`;
        })
        .join('');
      const isHeader = row.some((c) => typeof c === 'object' && c !== null && c.style === ST.HEADER);
      const isTitle = row.some((c) => typeof c === 'object' && c !== null && c.style === ST.TITLE);
      const htAttr = isTitle ? ' ht="26" customHeight="1"' : isHeader ? ' ht="24" customHeight="1"' : ' ht="19" customHeight="1"';
      return `<row r="${rNum}"${htAttr}>${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViewsXml}
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function buildXlsxBlob(rawSheets: XlsxSheet[]): Blob {
  const usedNames = new Set<string>();
  const sheets = rawSheets.map((s) => ({
    ...s,
    name: sanitizeSheetName(s.name, usedNames),
  }));

  const contentTypesOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const workbookSheets = sheets
    .map(
      (s, i) =>
        `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  const workbookRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`
    ),
    '_rels/.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    ),
    'xl/workbook.xml': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheets}</sheets>
</workbook>`
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRels}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    ),
    'xl/styles.xml': strToU8(buildStylesXml()),
  };

  sheets.forEach((s, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(buildWorksheetXml(s));
  });

  const zipped = zipSync(files, { level: 6 });
  return new Blob([new Uint8Array(zipped)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function H(text: string): XlsxCell {
  return { type: 'str', value: text, style: ST.HEADER };
}
function SEC(text: string): XlsxCell {
  return { type: 'str', value: text, style: ST.SECTION };
}
function T(text: string): XlsxCell {
  return { type: 'str', value: text, style: ST.TITLE };
}
function B(text: string): XlsxCell {
  return { type: 'str', value: text, style: ST.BOLD };
}
function N(val: number, style: number = ST.INT): XlsxCell {
  return { type: 'num', value: Math.round(val * 100) / 100, style };
}
function F(formula: string, cached: number, style: number): XlsxCell {
  return { type: 'formula', formula, cached, style };
}

function buyerTypeLabel(bt?: string): string {
  if (bt === 'commercant') return 'Commerçant / Grossiste';
  if (bt === 'restaurant') return 'Restaurant / Cantine';
  return 'Particulier / Foyer';
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

// ── 1. Users by Category Excel Workbook ──
export function downloadUsersExcelReport(params: {
  users: AuthUser[];
  teamMembers?: AuthUser[];
  teams?: TeamGroup[];
  suppliers: SupplierZone[];
  includeTeam?: boolean;
}): void {
  const { users, teamMembers = [], teams = [], suppliers, includeTeam = false } = params;
  const supplierMap = new Map(suppliers.map((s) => [s.id, s.zoneLabel]));
  const teamMap = new Map(teams.map((t) => [t.id, t.name]));

  const buyers = users.filter((u) => u.role === 'buyer');
  const sellers = users.filter((u) => u.role === 'seller');
  const staff = includeTeam ? teamMembers.filter((m) => m.role === 'admin') : [];

  const buyerRows: (XlsxCell | string | number)[][] = [
    [
      H('ID'),
      H('Nom complet'),
      H('Catégorie acheteur'),
      H('Adresse e-mail'),
      H('WhatsApp / Téléphone'),
      H('Statut'),
      H('E-mail vérifié'),
      H('Rappels e-mail'),
      H('Date inscription'),
    ],
    ...buyers.map((u) => [
      u.id,
      u.name,
      buyerTypeLabel(u.buyerType),
      u.email,
      u.phone || '—',
      u.isActive !== false ? 'Actif' : 'Suspendu',
      u.emailVerified ? 'Oui' : 'Non',
      u.emailOptIn !== false ? 'Oui' : 'Non',
      formatDateFr(u.createdAt),
    ]),
  ];

  const sellerRows: (XlsxCell | string | number)[][] = [
    [
      H('ID'),
      H('Nom / Boutique'),
      H('Zone d’approvisionnement'),
      H('Adresse e-mail'),
      H('WhatsApp / Téléphone'),
      H('Statut'),
      H('E-mail vérifié'),
      H('Rappels e-mail'),
      H('Date inscription'),
    ],
    ...sellers.map((u) => [
      u.id,
      u.name,
      (u.zoneId && supplierMap.get(u.zoneId)) || 'Non assignée',
      u.email,
      u.phone || '—',
      u.isActive !== false ? 'Actif' : 'Suspendu',
      u.emailVerified ? 'Oui' : 'Non',
      u.emailOptIn !== false ? 'Oui' : 'Non',
      formatDateFr(u.createdAt),
    ]),
  ];

  const staffRows: (XlsxCell | string | number)[][] = [
    [
      H('ID'),
      H('Nom'),
      H('Équipe / Pôle'),
      H('Poste'),
      H('Adresse e-mail'),
      H('WhatsApp / Téléphone'),
      H('Rôle'),
      H('Statut'),
      H('Date ajout'),
    ],
    ...staff.map((m) => [
      m.id,
      m.name,
      (m.teamId && teamMap.get(m.teamId)) || '—',
      m.position || '—',
      m.email,
      m.phone || '—',
      m.isOwner ? 'Propriétaire' : 'Collaborateur',
      m.isActive !== false ? 'Actif' : 'Suspendu',
      formatDateFr(m.createdAt),
    ]),
  ];

  const allCombined = [...buyers, ...sellers, ...staff];
  const allEndRow = Math.max(2, allCombined.length + 1);

  const allRows: (XlsxCell | string | number)[][] = [
    [
      H('ID'),
      H('Catégorie principale'),
      H('Sous-catégorie / Zone'),
      H('Nom'),
      H('Adresse e-mail'),
      H('WhatsApp / Téléphone'),
      H('Statut'),
      H('E-mail vérifié'),
      H('Date inscription'),
    ],
    ...allCombined.map((u) => [
      u.id,
      u.role === 'admin' ? 'Équipe Pro' : u.role === 'seller' ? 'Vendeur' : 'Acheteur',
      u.role === 'admin'
        ? (u.teamId && teamMap.get(u.teamId)) || (u.isOwner ? 'Propriétaire' : 'Collaborateur')
        : u.role === 'seller'
        ? (u.zoneId && supplierMap.get(u.zoneId)) || 'Non assignée'
        : buyerTypeLabel(u.buyerType),
      u.name,
      u.email,
      u.phone || '—',
      u.isActive !== false ? 'Actif' : 'Suspendu',
      u.emailVerified ? 'Oui' : 'Non',
      formatDateFr(u.createdAt),
    ]),
  ];

  const particuliers = buyers.filter((u) => (u.buyerType ?? 'particulier') === 'particulier').length;
  const commercants = buyers.filter((u) => u.buyerType === 'commercant').length;
  const restaurants = buyers.filter((u) => u.buyerType === 'restaurant').length;
  const activeCount = allCombined.filter((u) => u.isActive !== false).length;
  const suspendedCount = allCombined.filter((u) => u.isActive === false).length;
  const verifiedCount = allCombined.filter((u) => u.emailVerified).length;

  const summaryRows: (XlsxCell | string | number)[][] = [
    [T('AGRI-D MARKET — Utilisateurs par catégorie'), '', ''],
    [`Généré le ${formatDateFr(new Date().toISOString())}`, '', ''],
    ['', '', ''],
    [H('Catégorie'), H('Nombre'), H('Part du total')],
    [
      'Acheteurs — Particulier / Foyer',
      buyers.length > 0
        ? F(`COUNTIF('Acheteurs'!C2:C${buyers.length + 1},"Particulier / Foyer")`, particuliers, ST.INT)
        : N(0, ST.INT),
      F('IFERROR(B5/$B$10,0)', allCombined.length ? particuliers / allCombined.length : 0, ST.PCT),
    ],
    [
      'Acheteurs — Commerçant / Grossiste',
      buyers.length > 0
        ? F(`COUNTIF('Acheteurs'!C2:C${buyers.length + 1},"Commerçant / Grossiste")`, commercants, ST.INT)
        : N(0, ST.INT),
      F('IFERROR(B6/$B$10,0)', allCombined.length ? commercants / allCombined.length : 0, ST.PCT),
    ],
    [
      'Acheteurs — Restaurant / Cantine',
      buyers.length > 0
        ? F(`COUNTIF('Acheteurs'!C2:C${buyers.length + 1},"Restaurant / Cantine")`, restaurants, ST.INT)
        : N(0, ST.INT),
      F('IFERROR(B7/$B$10,0)', allCombined.length ? restaurants / allCombined.length : 0, ST.PCT),
    ],
    [
      'Vendeurs / Fournisseurs',
      F(`COUNTIF('Tous'!B2:B${allEndRow},"Vendeur")`, sellers.length, ST.INT),
      F('IFERROR(B8/$B$10,0)', allCombined.length ? sellers.length / allCombined.length : 0, ST.PCT),
    ],
    [
      'Équipe Pro / Administrateurs',
      F(`COUNTIF('Tous'!B2:B${allEndRow},"Équipe Pro")`, staff.length, ST.INT),
      F('IFERROR(B9/$B$10,0)', allCombined.length ? staff.length / allCombined.length : 0, ST.PCT),
    ],
    [
      B('TOTAL UTILISATEURS'),
      F('SUM(B5:B9)', allCombined.length, ST.INT_TOTAL),
      F('IFERROR(SUM(C5:C9),0)', allCombined.length > 0 ? 1 : 0, ST.PCT_TOTAL),
    ],
    ['', '', ''],
    [SEC('État des comptes'), SEC('Nombre'), SEC('Part du total')],
    [
      'Comptes actifs',
      F(`COUNTIF('Tous'!G2:G${allEndRow},"Actif")`, activeCount, ST.INT),
      F('IFERROR(B13/$B$10,0)', allCombined.length ? activeCount / allCombined.length : 0, ST.PCT),
    ],
    [
      'Comptes suspendus',
      F(`COUNTIF('Tous'!G2:G${allEndRow},"Suspendu")`, suspendedCount, ST.INT),
      F('IFERROR(B14/$B$10,0)', allCombined.length ? suspendedCount / allCombined.length : 0, ST.PCT),
    ],
    [
      'E-mails vérifiés',
      F(`COUNTIF('Tous'!H2:H${allEndRow},"Oui")`, verifiedCount, ST.INT),
      F('IFERROR(B15/$B$10,0)', allCombined.length ? verifiedCount / allCombined.length : 0, ST.PCT),
    ],
  ];

  const sheets: XlsxSheet[] = [
    { name: 'Résumé', colWidths: [38, 16, 16], freezeRow: 4, rows: summaryRows },
    {
      name: 'Acheteurs',
      colWidths: [18, 26, 24, 30, 20, 12, 14, 14, 18],
      freezeRow: 1,
      rows: buyerRows,
    },
    {
      name: 'Vendeurs',
      colWidths: [18, 26, 28, 30, 20, 12, 14, 14, 18],
      freezeRow: 1,
      rows: sellerRows,
    },
  ];
  if (includeTeam) {
    sheets.push({
      name: 'Équipe Pro',
      colWidths: [18, 24, 24, 22, 30, 20, 15, 12, 18],
      freezeRow: 1,
      rows: staffRows,
    });
  }
  sheets.push({
    name: 'Tous',
    colWidths: [18, 20, 26, 26, 30, 20, 12, 14, 18],
    freezeRow: 1,
    rows: allRows,
  });

  triggerDownload(
    buildXlsxBlob(sheets),
    `AGRI-D_Utilisateurs_par_categorie_${dateStamp()}.xlsx`
  );
}

// ── 2. Revenue & Margins Financial Workbook ──
export interface OrderLineFinancial {
  order: Order;
  productRevenueGross: number;
  negotiationAdjustment: number;
  productRevenueNet: number;
  productCostFloor: number;
  productMargin: number;
  deliveryRevenue: number;
  deliveryCostEstimated: number;
  deliveryMargin: number;
  totalRevenue: number;
  totalMargin: number;
  isValidated: boolean;
  isActive: boolean;
}

export interface FinancialTotals {
  count: number;
  productRevenue: number;
  productCost: number;
  productMargin: number;
  productMarginPct: number;
  deliveryRevenue: number;
  deliveryCost: number;
  deliveryMargin: number;
  deliveryMarginPct: number;
  globalRevenue: number;
  globalMargin: number;
  globalMarginPct: number;
}

export interface FinancialSummary {
  lines: OrderLineFinancial[];
  validated: FinancialTotals;
  active: FinancialTotals;
  byStatus: Record<OrderStatus, { count: number; totalRevenue: number; productMargin: number; deliveryMargin: number; globalMargin: number }>;
  byProduct: {
    productId: string;
    title: string;
    qty: number;
    revenue: number;
    cost: number;
    margin: number;
    marginPct: number;
  }[];
}

const VALIDATED_STATUSES: OrderStatus[] = ['confirmee', 'en_livraison', 'livree'];
const ALL_STATUSES: OrderStatus[] = [
  'nouvelle',
  'negociation_whatsapp',
  'confirmee',
  'en_livraison',
  'livree',
  'annulee',
];

export function computeFinancialSummary(
  orders: Order[],
  products: Product[],
  deliveryCostPct: number
): FinancialSummary {
  const ratio = Math.min(1, Math.max(0, deliveryCostPct / 100));
  const floorMap = new Map<string, number>();
  products.forEach((p) => floorMap.set(p.id, p.floorPrice || 0));

  const lines: OrderLineFinancial[] = orders.map((order) => {
    const productRevenueGross = order.subtotal || order.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
    const deliveryRevenue = order.shippingEstimate || 0;
    const hasNegotiated = typeof order.negotiatedTotal === 'number' && order.negotiatedTotal >= 0;
    const negotiationAdjustment = hasNegotiated
      ? (order.negotiatedTotal as number) - (productRevenueGross + deliveryRevenue)
      : 0;
    const productRevenueNet = Math.max(0, productRevenueGross + negotiationAdjustment);
    const productCostFloor = order.items.reduce((s, it) => {
      const unitFloor = it.floorPrice > 0 ? it.floorPrice : floorMap.get(it.productId) ?? 0;
      return s + unitFloor * it.quantity;
    }, 0);
    const productMargin = productRevenueNet - productCostFloor;
    const deliveryCostEstimated = Math.round(deliveryRevenue * ratio);
    const deliveryMargin = deliveryRevenue - deliveryCostEstimated;
    const totalRevenue = productRevenueNet + deliveryRevenue;
    const totalMargin = productMargin + deliveryMargin;

    return {
      order,
      productRevenueGross,
      negotiationAdjustment,
      productRevenueNet,
      productCostFloor,
      productMargin,
      deliveryRevenue,
      deliveryCostEstimated,
      deliveryMargin,
      totalRevenue,
      totalMargin,
      isValidated: VALIDATED_STATUSES.includes(order.status),
      isActive: order.status !== 'annulee',
    };
  });

  const sumLines = (subset: OrderLineFinancial[]): FinancialTotals => {
    const productRevenue = subset.reduce((s, l) => s + l.productRevenueNet, 0);
    const productCost = subset.reduce((s, l) => s + l.productCostFloor, 0);
    const productMargin = productRevenue - productCost;
    const deliveryRevenue = subset.reduce((s, l) => s + l.deliveryRevenue, 0);
    const deliveryCost = subset.reduce((s, l) => s + l.deliveryCostEstimated, 0);
    const deliveryMargin = deliveryRevenue - deliveryCost;
    const globalRevenue = productRevenue + deliveryRevenue;
    const globalMargin = productMargin + deliveryMargin;
    return {
      count: subset.length,
      productRevenue,
      productCost,
      productMargin,
      productMarginPct: productRevenue > 0 ? productMargin / productRevenue : 0,
      deliveryRevenue,
      deliveryCost,
      deliveryMargin,
      deliveryMarginPct: deliveryRevenue > 0 ? deliveryMargin / deliveryRevenue : 0,
      globalRevenue,
      globalMargin,
      globalMarginPct: globalRevenue > 0 ? globalMargin / globalRevenue : 0,
    };
  };

  const byStatus = {} as FinancialSummary['byStatus'];
  ALL_STATUSES.forEach((st) => {
    const sub = lines.filter((l) => l.order.status === st);
    byStatus[st] = {
      count: sub.length,
      totalRevenue: sub.reduce((s, l) => s + l.totalRevenue, 0),
      productMargin: sub.reduce((s, l) => s + l.productMargin, 0),
      deliveryMargin: sub.reduce((s, l) => s + l.deliveryMargin, 0),
      globalMargin: sub.reduce((s, l) => s + l.totalMargin, 0),
    };
  });

  const prodAgg = new Map<string, { title: string; qty: number; revenue: number; cost: number }>();
  lines
    .filter((l) => l.isActive)
    .forEach((l) => {
      l.order.items.forEach((item) => {
        const unitFloor = item.floorPrice > 0 ? item.floorPrice : floorMap.get(item.productId) ?? 0;
        const prev = prodAgg.get(item.productId) ?? {
          title: item.title,
          qty: 0,
          revenue: 0,
          cost: 0,
        };
        prev.qty += item.quantity;
        prev.revenue += item.unitPrice * item.quantity;
        prev.cost += unitFloor * item.quantity;
        prodAgg.set(item.productId, prev);
      });
    });

  const byProduct = Array.from(prodAgg.entries())
    .map(([productId, v]) => {
      const margin = v.revenue - v.cost;
      return {
        productId,
        title: v.title,
        qty: v.qty,
        revenue: v.revenue,
        cost: v.cost,
        margin,
        marginPct: v.revenue > 0 ? margin / v.revenue : 0,
      };
    })
    .sort((a, b) => b.margin - a.margin);

  return {
    lines,
    validated: sumLines(lines.filter((l) => l.isValidated)),
    active: sumLines(lines.filter((l) => l.isActive)),
    byStatus,
    byProduct,
  };
}

export function downloadFinancialExcelReport(params: {
  orders: Order[];
  products: Product[];
  deliveryCostPct: number;
}): void {
  const { orders, products, deliveryCostPct } = params;
  const ratio = Math.min(1, Math.max(0, deliveryCostPct / 100));
  const summary = computeFinancialSummary(orders, products, deliveryCostPct);

  const detailCount = summary.lines.length;
  const startRow = 2;
  const endRow = Math.max(startRow, detailCount + 1);
  const totalRow = endRow + 1;

  // Columns in 'Détail commandes' (1-indexed letters)
  // A: Ref, B: Date, C: Statut, D: Validée, E: Active, F: Client, G: Type, H: Ville, I: Zone livr.
  // J: Poids kg, K: CA Prod brut, L: Ajust. négo, M: CA Prod net, N: Coût Prod, O: Marge Prod, P: % Marge Prod
  // Q: CA Livraison, R: Coût Livraison est., S: Marge Livraison, T: % Marge Livraison
  // U: CA Global, V: Marge Globale, W: % Marge Globale
  const detailRows: (XlsxCell | string | number)[][] = [
    [
      H('Référence'),
      H('Date'),
      H('Statut'),
      H('Validée'),
      H('Active'),
      H('Client'),
      H('Profil client'),
      H('Ville'),
      H('Zone livraison'),
      H('Poids (kg)'),
      H('CA Produits brut'),
      H('Ajust. négo'),
      H('CA Produits net'),
      H('Coût plancher Prod.'),
      H('Marge Produits'),
      H('% Marge Prod.'),
      H('CA Livraison'),
      H('Coût Livraison est.'),
      H('Marge Livraison'),
      H('% Marge Livr.'),
      H('CA Global'),
      H('Marge Globale'),
      H('% Marge Globale'),
    ],
    ...summary.lines.map((l, idx) => {
      const r = startRow + idx;
      const stLabel = ORDER_STATUS_META[l.order.status]?.label ?? l.order.status;
      return [
        l.order.reference,
        formatDateFr(l.order.createdAt),
        stLabel,
        l.isValidated ? 'Oui' : 'Non',
        l.isActive ? 'Oui' : 'Non',
        l.order.customer.fullName,
        buyerTypeLabel(l.order.customer.buyerType),
        l.order.customer.city,
        l.order.customer.deliveryZone,
        N(l.order.weightKgTotal, ST.INT),
        N(l.productRevenueGross, ST.FCFA),
        N(l.negotiationAdjustment, ST.FCFA),
        F(`MAX(0,K${r}+L${r})`, l.productRevenueNet, ST.FCFA),
        N(l.productCostFloor, ST.FCFA),
        F(`M${r}-N${r}`, l.productMargin, ST.FCFA),
        F(`IFERROR(O${r}/M${r},0)`, l.productRevenueNet > 0 ? l.productMargin / l.productRevenueNet : 0, ST.PCT),
        N(l.deliveryRevenue, ST.FCFA),
        F(`ROUND(Q${r}*'Synthèse'!$C$4,0)`, l.deliveryCostEstimated, ST.FCFA),
        F(`Q${r}-R${r}`, l.deliveryMargin, ST.FCFA),
        F(`IFERROR(S${r}/Q${r},0)`, l.deliveryRevenue > 0 ? l.deliveryMargin / l.deliveryRevenue : 0, ST.PCT),
        F(`M${r}+Q${r}`, l.totalRevenue, ST.FCFA),
        F(`O${r}+S${r}`, l.totalMargin, ST.FCFA),
        F(`IFERROR(V${r}/U${r},0)`, l.totalRevenue > 0 ? l.totalMargin / l.totalRevenue : 0, ST.PCT),
      ];
    }),
  ];

  // Ensure at least 1 placeholder row if 0 orders so SUM formulas stay clean
  if (detailCount === 0) {
    detailRows.push([
      '—', '—', '—', 'Non', 'Non', 'Aucune commande', '—', '—', '—',
      N(0, ST.INT), N(0, ST.FCFA), N(0, ST.FCFA), N(0, ST.FCFA), N(0, ST.FCFA),
      N(0, ST.FCFA), N(0, ST.PCT), N(0, ST.FCFA), N(0, ST.FCFA), N(0, ST.FCFA),
      N(0, ST.PCT), N(0, ST.FCFA), N(0, ST.FCFA), N(0, ST.PCT),
    ]);
  }

  // Total row at bottom of detail sheet
  const allActive = summary.active;
  detailRows.push([
    B('TOTAL TOUTES LIGNES'), '', '', '', '', '', '', '', '',
    F(`SUM(J${startRow}:J${endRow})`, summary.lines.reduce((s, l) => s + l.order.weightKgTotal, 0), ST.INT_TOTAL),
    F(`SUM(K${startRow}:K${endRow})`, summary.lines.reduce((s, l) => s + l.productRevenueGross, 0), ST.FCFA_TOTAL),
    F(`SUM(L${startRow}:L${endRow})`, summary.lines.reduce((s, l) => s + l.negotiationAdjustment, 0), ST.FCFA_TOTAL),
    F(`SUM(M${startRow}:M${endRow})`, summary.lines.reduce((s, l) => s + l.productRevenueNet, 0), ST.FCFA_TOTAL),
    F(`SUM(N${startRow}:N${endRow})`, summary.lines.reduce((s, l) => s + l.productCostFloor, 0), ST.FCFA_TOTAL),
    F(`SUM(O${startRow}:O${endRow})`, summary.lines.reduce((s, l) => s + l.productMargin, 0), ST.FCFA_TOTAL),
    F(`IFERROR(O${totalRow}/M${totalRow},0)`, allActive.productMarginPct, ST.PCT_TOTAL),
    F(`SUM(Q${startRow}:Q${endRow})`, summary.lines.reduce((s, l) => s + l.deliveryRevenue, 0), ST.FCFA_TOTAL),
    F(`SUM(R${startRow}:R${endRow})`, summary.lines.reduce((s, l) => s + l.deliveryCostEstimated, 0), ST.FCFA_TOTAL),
    F(`SUM(S${startRow}:S${endRow})`, summary.lines.reduce((s, l) => s + l.deliveryMargin, 0), ST.FCFA_TOTAL),
    F(`IFERROR(S${totalRow}/Q${totalRow},0)`, allActive.deliveryMarginPct, ST.PCT_TOTAL),
    F(`SUM(U${startRow}:U${endRow})`, summary.lines.reduce((s, l) => s + l.totalRevenue, 0), ST.FCFA_TOTAL),
    F(`SUM(V${startRow}:V${endRow})`, summary.lines.reduce((s, l) => s + l.totalMargin, 0), ST.FCFA_TOTAL),
    F(`IFERROR(V${totalRow}/U${totalRow},0)`, allActive.globalMarginPct, ST.PCT_TOTAL),
  ]);

  // Synthèse sheet with live cross-sheet formulas
  const v = summary.validated;
  const a = summary.active;
  const dRange = (col: string) => `'Détail commandes'!${col}${startRow}:${col}${endRow}`;

  const synthRows: (XlsxCell | string | number)[][] = [
    [T('AGRI-D MARKET — Chiffres d’affaires & Marges'), '', '', ''],
    [`Généré le ${formatDateFr(new Date().toISOString())} · Formules Excel dynamiques (compatibles Google Sheets)`, '', '', ''],
    ['', '', '', ''],
    [B('Paramètre modifiable : Coût estimé livreur (% des frais facturés)'), '', N(ratio, ST.EDIT_PCT), 'Modifiez la cellule jaune pour recalculer toutes les marges livraison'],
    ['', '', '', ''],
    [H('Indicateur financier'), H('Commandes validées'), H('Toutes actives (hors annulées)'), H('Remarque')],
    [
      'Nombre de commandes',
      F(`COUNTIF(${dRange('D')},"Oui")`, v.count, ST.INT),
      F(`COUNTIF(${dRange('E')},"Oui")`, a.count, ST.INT),
      'Validées = Confirmées, En livraison, Livrées',
    ],
    [SEC('1. VENTES PRODUITS'), SEC(''), SEC(''), SEC('')],
    [
      'Chiffre d’affaires Produits (net)',
      F(`SUMIF(${dRange('D')},"Oui",${dRange('M')})`, v.productRevenue, ST.FCFA),
      F(`SUMIF(${dRange('E')},"Oui",${dRange('M')})`, a.productRevenue, ST.FCFA),
      'Sous-total produits après ajustement négo.',
    ],
    [
      'Coût d’achat / Prix plancher Produits',
      F(`SUMIF(${dRange('D')},"Oui",${dRange('N')})`, v.productCost, ST.FCFA),
      F(`SUMIF(${dRange('E')},"Oui",${dRange('N')})`, a.productCost, ST.FCFA),
      'Basé sur les coûts planchers fournisseurs',
    ],
    [
      B('Marge sur ventes Produits (FCFA)'),
      F('B9-B10', v.productMargin, ST.FCFA_HIGHLIGHT),
      F('C9-C10', a.productMargin, ST.FCFA_TOTAL),
      'CA Produits net - Coût plancher',
    ],
    [
      'Taux de marge Produits (%)',
      F('IFERROR(B11/B9,0)', v.productMarginPct, ST.PCT_HIGHLIGHT),
      F('IFERROR(C11/C9,0)', a.productMarginPct, ST.PCT_TOTAL),
      'Rentabilité brute sur produits',
    ],
    [SEC('2. LIVRAISONS'), SEC(''), SEC(''), SEC('')],
    [
      'Chiffre d’affaires Livraisons (facturé)',
      F(`SUMIF(${dRange('D')},"Oui",${dRange('Q')})`, v.deliveryRevenue, ST.FCFA),
      F(`SUMIF(${dRange('E')},"Oui",${dRange('Q')})`, a.deliveryRevenue, ST.FCFA),
      'Frais de livraison facturés au client',
    ],
    [
      'Coût estimé Livraisons (cellule C4)',
      F(`SUMIF(${dRange('D')},"Oui",${dRange('R')})`, v.deliveryCost, ST.FCFA),
      F(`SUMIF(${dRange('E')},"Oui",${dRange('R')})`, a.deliveryCost, ST.FCFA),
      'Frais facturés × % coût livreur (C4)',
    ],
    [
      B('Marge sur Livraisons (FCFA)'),
      F('B14-B15', v.deliveryMargin, ST.FCFA_HIGHLIGHT),
      F('C14-C15', a.deliveryMargin, ST.FCFA_TOTAL),
      'CA Livraison - Coût livreur estimé',
    ],
    [
      'Taux de marge Livraisons (%)',
      F('IFERROR(B16/B14,0)', v.deliveryMarginPct, ST.PCT_HIGHLIGHT),
      F('IFERROR(C16/C14,0)', a.deliveryMarginPct, ST.PCT_TOTAL),
      'Rentabilité brute sur livraisons',
    ],
    [SEC('3. RÉSULTAT GLOBAL (PRODUITS + LIVRAISONS)'), SEC(''), SEC(''), SEC('')],
    [
      B('Chiffre d’affaires GLOBAL (FCFA)'),
      F('B9+B14', v.globalRevenue, ST.FCFA_HIGHLIGHT),
      F('C9+C14', a.globalRevenue, ST.FCFA_TOTAL),
      'Total encaissé (produits + livraisons)',
    ],
    [
      B('Marge GLOBALE (FCFA)'),
      F('B11+B16', v.globalMargin, ST.FCFA_HIGHLIGHT),
      F('C11+C16', a.globalMargin, ST.FCFA_TOTAL),
      'Marge Produits + Marge Livraisons',
    ],
    [
      B('Taux de marge GLOBAL (%)'),
      F('IFERROR(B20/B19,0)', v.globalMarginPct, ST.PCT_HIGHLIGHT),
      F('IFERROR(C20/C19,0)', a.globalMarginPct, ST.PCT_TOTAL),
      'Rentabilité globale sur CA total',
    ],
    ['', '', '', ''],
    [H('Répartition par statut'), H('Nb commandes'), H('CA Global'), H('Marge Globale')],
    ...ALL_STATUSES.map((st, idx) => {
      const label = ORDER_STATUS_META[st]?.label ?? st;
      const stats = summary.byStatus[st];
      const rowNum = 24 + idx;
      return [
        label,
        F(`COUNTIF(${dRange('C')},A${rowNum})`, stats.count, ST.INT),
        F(`SUMIF(${dRange('C')},A${rowNum},${dRange('U')})`, stats.totalRevenue, ST.FCFA),
        F(`SUMIF(${dRange('C')},A${rowNum},${dRange('V')})`, stats.globalMargin, ST.FCFA),
      ];
    }),
  ];

  // Par produit sheet
  const pEndRow = Math.max(2, summary.byProduct.length + 1);
  const prodRows: (XlsxCell | string | number)[][] = [
    [
      H('Produit'),
      H('Quantités (actives)'),
      H('CA Produits'),
      H('Coût plancher'),
      H('Marge Produit'),
      H('% Marge'),
    ],
    ...summary.byProduct.map((p, idx) => {
      const r = 2 + idx;
      return [
        p.title,
        N(p.qty, ST.INT),
        N(p.revenue, ST.FCFA),
        N(p.cost, ST.FCFA),
        F(`C${r}-D${r}`, p.margin, ST.FCFA),
        F(`IFERROR(E${r}/C${r},0)`, p.marginPct, ST.PCT),
      ];
    }),
    ...(summary.byProduct.length === 0
      ? [['Aucune vente active', N(0, ST.INT), N(0, ST.FCFA), N(0, ST.FCFA), N(0, ST.FCFA), N(0, ST.PCT)]]
      : []),
    [
      B('TOTAL PRODUITS'),
      F(`SUM(B2:B${pEndRow})`, summary.byProduct.reduce((s, p) => s + p.qty, 0), ST.INT_TOTAL),
      F(`SUM(C2:C${pEndRow})`, summary.byProduct.reduce((s, p) => s + p.revenue, 0), ST.FCFA_TOTAL),
      F(`SUM(D2:D${pEndRow})`, summary.byProduct.reduce((s, p) => s + p.cost, 0), ST.FCFA_TOTAL),
      F(`SUM(E2:E${pEndRow})`, summary.byProduct.reduce((s, p) => s + p.margin, 0), ST.FCFA_TOTAL),
      F(`IFERROR(E${pEndRow + 1}/C${pEndRow + 1},0)`, allActive.productMarginPct, ST.PCT_TOTAL),
    ],
  ];

  const sheets: XlsxSheet[] = [
    { name: 'Synthèse', colWidths: [42, 22, 24, 38], freezeRow: 6, rows: synthRows },
    {
      name: 'Détail commandes',
      colWidths: [14, 15, 20, 10, 10, 22, 20, 14, 14, 11, 18, 15, 18, 18, 18, 13, 16, 18, 16, 13, 18, 18, 14],
      freezeRow: 1,
      rows: detailRows,
    },
    {
      name: 'Par produit',
      colWidths: [34, 18, 18, 18, 18, 13],
      freezeRow: 1,
      rows: prodRows,
    },
  ];

  triggerDownload(
    buildXlsxBlob(sheets),
    `AGRI-D_Chiffre_Affaires_Marges_${dateStamp()}.xlsx`
  );
}
