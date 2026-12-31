import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  STATUS_LABELS,
  addDays,
  formatDubaiDateTime,
  formatDubaiTime,
  formatHoursDecimal,
  type ComputedDayRow,
} from './attendanceCalc';
import { COMPANY_LOGO_PATH, COMPANY_NAME } from './config';
import type { EmployeeRecord, SiteRecord } from '../types/attendance';

export interface EmployeeSummaryRow {
  employeeId: string;
  employeeName: string;
  username: string;
  primarySiteName: string;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  missingOutDays: number;
  sickLeaveDays: number;
  annualLeaveDays: number;
  otherLeaveDays: number;
  holidayDays: number;
  manualEntries: number;
  regularMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number;
}

export interface SiteSummaryRow {
  siteId: string;
  siteName: string;
  workedShifts: number;
  lateShifts: number;
  absentShifts: number;
  sickLeaveDays: number;
  annualLeaveDays: number;
  otherLeaveDays: number;
  holidayDays: number;
  manualEntries: number;
  regularMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number;
}

export function expandDateRange(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  if (!fromDate || !toDate || toDate < fromDate) return out;
  let cur = fromDate;
  while (cur <= toDate && out.length < 366) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

export function formatDayStatusLabel(row: ComputedDayRow): string {
  const base =
    row.status === 'leave' && row.leaveTypeName
      ? row.leaveTypeName
      : STATUS_LABELS[row.status];
  return row.isManual ? `${base} (Manual)` : base;
}

export function buildReportSummaries(params: {
  rows: ComputedDayRow[];
  employees: EmployeeRecord[];
  sites: SiteRecord[];
  siteFilter: string;
  employeeFilter: string;
}): {
  employeeSummaries: EmployeeSummaryRow[];
  siteSummaries: SiteSummaryRow[];
} {
  const { rows, employees, sites, siteFilter, employeeFilter } = params;
  const siteById = Object.fromEntries(sites.map((s) => [s.id, s]));

  const empMap = new Map<string, EmployeeSummaryRow>();
  for (const emp of employees) {
    if (!emp.isActive) continue;
    if (employeeFilter !== 'all' && emp.id !== employeeFilter) continue;
    empMap.set(emp.id, {
      employeeId: emp.id,
      employeeName: emp.fullName,
      username: emp.username,
      primarySiteName: siteById[emp.primarySiteId]?.name ?? '—',
      presentDays: 0,
      lateDays: 0,
      halfDays: 0,
      absentDays: 0,
      missingOutDays: 0,
      sickLeaveDays: 0,
      annualLeaveDays: 0,
      otherLeaveDays: 0,
      holidayDays: 0,
      manualEntries: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      workedMinutes: 0,
    });
  }

  const siteMap = new Map<string, SiteSummaryRow>();
  for (const site of sites) {
    if (siteFilter !== 'all' && site.id !== siteFilter) continue;
    siteMap.set(site.id, {
      siteId: site.id,
      siteName: site.name,
      workedShifts: 0,
      lateShifts: 0,
      absentShifts: 0,
      sickLeaveDays: 0,
      annualLeaveDays: 0,
      otherLeaveDays: 0,
      holidayDays: 0,
      manualEntries: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      workedMinutes: 0,
    });
  }

  for (const row of rows) {
    const empSum = empMap.get(row.employee.id);
    if (empSum) {
      if (['present', 'late', 'half_day'].includes(row.status)) empSum.presentDays++;
      if (row.isLate) empSum.lateDays++;
      if (row.status === 'half_day') empSum.halfDays++;
      if (row.status === 'absent') empSum.absentDays++;
      if (row.status === 'missing_punch_out') empSum.missingOutDays++;
      if (row.status === 'leave') {
        if (row.leaveTypeCode === 'sick') empSum.sickLeaveDays++;
        else if (row.leaveTypeCode === 'annual') empSum.annualLeaveDays++;
        else empSum.otherLeaveDays++;
      }
      if (row.status === 'holiday') empSum.holidayDays++;
      if (row.isManual) empSum.manualEntries++;
      empSum.regularMinutes += row.regularMinutes;
      empSum.overtimeMinutes += row.overtimeMinutes;
      empSum.workedMinutes += row.workedMinutes;
    }

    if (row.siteId) {
      const siteSum = siteMap.get(row.siteId);
      if (siteSum) {
        if (['present', 'late', 'half_day'].includes(row.status)) siteSum.workedShifts++;
        if (row.isLate) siteSum.lateShifts++;
        if (row.status === 'absent' || row.status === 'missing_punch_out') {
          siteSum.absentShifts++;
        }
        if (row.status === 'leave') {
          if (row.leaveTypeCode === 'sick') siteSum.sickLeaveDays++;
          else if (row.leaveTypeCode === 'annual') siteSum.annualLeaveDays++;
          else siteSum.otherLeaveDays++;
        }
        if (row.status === 'holiday') siteSum.holidayDays++;
        if (row.isManual) siteSum.manualEntries++;
        siteSum.regularMinutes += row.regularMinutes;
        siteSum.overtimeMinutes += row.overtimeMinutes;
        siteSum.workedMinutes += row.workedMinutes;
      }
    }
  }

  return {
    employeeSummaries: Array.from(empMap.values()).sort((a, b) =>
      a.employeeName.localeCompare(b.employeeName)
    ),
    siteSummaries: Array.from(siteMap.values()).sort((a, b) =>
      a.siteName.localeCompare(b.siteName)
    ),
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF111827' },
  };
  row.alignment = { vertical: 'middle', horizontal: 'left' };
  row.height = 24;
}

export async function exportExcelReport(params: {
  fromDate: string;
  toDate: string;
  filterLabel: string;
  employeeSummaries: EmployeeSummaryRow[];
  siteSummaries: SiteSummaryRow[];
  detailRows: ComputedDayRow[];
}) {
  const { fromDate, toDate, filterLabel, employeeSummaries, siteSummaries, detailRows } =
    params;
  const wb = new ExcelJS.Workbook();
  wb.creator = COMPANY_NAME;
  wb.created = new Date();
  const generatedLabel = `${formatDubaiDateTime(new Date().toISOString())} (Asia/Dubai)`;

  // Sheet 1: Summary by Employee
  const empSheet = wb.addWorksheet('By Employee', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  empSheet.addRow([`${COMPANY_NAME} — Attendance Summary by Employee`]).font = {
    bold: true,
    size: 13,
  };
  empSheet.addRow([
    `Period: ${fromDate} to ${toDate}  |  Scope: ${filterLabel}  |  Generated: ${generatedLabel}`,
  ]).font = { size: 9, color: { argb: 'FF4B5563' } };
  empSheet.addRow([]);

  const empHeaders = [
    'Employee',
    'Username',
    'Primary Site',
    'Present',
    'Late',
    'Half-Day',
    'Absent',
    'Missing Out',
    'Sick Leave',
    'Annual Leave',
    'Other Leave',
    'Holiday',
    'Manual Entries',
    'Regular Hrs',
    'OT Hrs',
    'Total Worked Hrs',
  ];
  styleHeaderRow(empSheet.addRow(empHeaders));

  for (const e of employeeSummaries) {
    empSheet.addRow([
      e.employeeName,
      e.username,
      e.primarySiteName,
      e.presentDays,
      e.lateDays,
      e.halfDays,
      e.absentDays,
      e.missingOutDays,
      e.sickLeaveDays,
      e.annualLeaveDays,
      e.otherLeaveDays,
      e.holidayDays,
      e.manualEntries,
      Number(formatHoursDecimal(e.regularMinutes)),
      Number(formatHoursDecimal(e.overtimeMinutes)),
      Number(formatHoursDecimal(e.workedMinutes)),
    ]);
  }
  empSheet.columns = [
    { width: 28 },
    { width: 18 },
    { width: 20 },
    { width: 9 },
    { width: 8 },
    { width: 10 },
    { width: 9 },
    { width: 12 },
    { width: 11 },
    { width: 13 },
    { width: 12 },
    { width: 9 },
    { width: 14 },
    { width: 12 },
    { width: 9 },
    { width: 16 },
  ];

  // Sheet 2: Summary by Site
  const siteSheet = wb.addWorksheet('By Site', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  siteSheet.addRow([`${COMPANY_NAME} — Attendance Summary by Site`]).font = {
    bold: true,
    size: 13,
  };
  siteSheet.addRow([
    `Period: ${fromDate} to ${toDate}  |  Scope: ${filterLabel}  |  Generated: ${generatedLabel}`,
  ]).font = { size: 9, color: { argb: 'FF4B5563' } };
  siteSheet.addRow([]);

  styleHeaderRow(
    siteSheet.addRow([
      'Site',
      'Worked Shifts',
      'Late Shifts',
      'Absent / Missing',
      'Sick Leave',
      'Annual Leave',
      'Other Leave',
      'Holiday',
      'Manual Entries',
      'Regular Hrs',
      'OT Hrs',
      'Total Worked Hrs',
    ])
  );
  for (const s of siteSummaries) {
    siteSheet.addRow([
      s.siteName,
      s.workedShifts,
      s.lateShifts,
      s.absentShifts,
      s.sickLeaveDays,
      s.annualLeaveDays,
      s.otherLeaveDays,
      s.holidayDays,
      s.manualEntries,
      Number(formatHoursDecimal(s.regularMinutes)),
      Number(formatHoursDecimal(s.overtimeMinutes)),
      Number(formatHoursDecimal(s.workedMinutes)),
    ]);
  }
  siteSheet.columns = [
    { width: 22 },
    { width: 14 },
    { width: 12 },
    { width: 16 },
    { width: 11 },
    { width: 13 },
    { width: 12 },
    { width: 9 },
    { width: 14 },
    { width: 12 },
    { width: 9 },
    { width: 16 },
  ];

  // Sheet 3: Daily Detail
  const detSheet = wb.addWorksheet('Daily Detail', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  detSheet.addRow([`${COMPANY_NAME} — Daily Attendance Detail`]).font = {
    bold: true,
    size: 13,
  };
  detSheet.addRow([
    `Period: ${fromDate} to ${toDate}  |  Scope: ${filterLabel}  |  Generated: ${generatedLabel}`,
  ]).font = { size: 9, color: { argb: 'FF4B5563' } };
  detSheet.addRow([]);

  styleHeaderRow(
    detSheet.addRow([
      'Date',
      'Employee',
      'Actual Site',
      'Shift',
      'Source',
      'Punch In',
      'Punch Out',
      'Regular Hrs',
      'OT Hrs',
      'Worked Hrs',
      'Status / Leave',
      'Reason / Note',
    ])
  );
  for (const r of detailRows) {
    detSheet.addRow([
      r.dateKey,
      r.employee.fullName,
      r.siteName,
      r.shiftLabel,
      r.source,
      formatDubaiTime(r.punchInAt),
      formatDubaiTime(r.punchOutAt),
      Number(formatHoursDecimal(r.regularMinutes)),
      Number(formatHoursDecimal(r.overtimeMinutes)),
      Number(formatHoursDecimal(r.workedMinutes)),
      formatDayStatusLabel(r),
      r.note ?? '',
    ]);
  }
  detSheet.columns = [
    { width: 12 },
    { width: 26 },
    { width: 20 },
    { width: 13 },
    { width: 12 },
    { width: 10 },
    { width: 10 },
    { width: 12 },
    { width: 9 },
    { width: 12 },
    { width: 20 },
    { width: 32 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    `omnypark-attendance-${fromDate}-to-${toDate}.xlsx`
  );
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch(COMPANY_LOGO_PATH);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportPdfReport(params: {
  fromDate: string;
  toDate: string;
  filterLabel: string;
  employeeSummaries: EmployeeSummaryRow[];
  siteSummaries: SiteSummaryRow[];
  detailRows: ComputedDayRow[];
  includeDailyDetail: boolean;
}) {
  const {
    fromDate,
    toDate,
    filterLabel,
    employeeSummaries,
    siteSummaries,
    detailRows,
    includeDailyDetail,
  } = params;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoDataUrl = await loadLogoDataUrl();
  const generatedLabel = `${formatDubaiDateTime(new Date().toISOString())} (Asia/Dubai)`;

  let startY = 14;
  if (logoDataUrl) {
    // Preserve exact 1072x372 aspect ratio (~2.88:1)
    doc.addImage(logoDataUrl, 'PNG', 14, 10, 40, 13.88);
    doc.setFontSize(14);
    doc.setTextColor(17, 24, 39);
    doc.text('Attendance Report', 60, 16);
    doc.setFontSize(9);
    doc.setTextColor(75, 85, 99);
    doc.text(`Period: ${fromDate} to ${toDate}  |  ${filterLabel}  |  ${generatedLabel}`, 60, 22);
    startY = 30;
  } else {
    doc.setFontSize(15);
    doc.text(`${COMPANY_NAME} — Attendance Report`, 14, 16);
    doc.setFontSize(9);
    doc.setTextColor(75, 85, 99);
    doc.text(`Period: ${fromDate} to ${toDate}  |  ${filterLabel}  |  ${generatedLabel}`, 14, 22);
    startY = 28;
  }

  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('Summary by Employee', 14, startY);

  autoTable(doc, {
    startY: startY + 3,
    head: [
      [
        'Employee',
        'Site',
        'Present',
        'Late',
        'Half',
        'Absent',
        'Miss Out',
        'Sick',
        'Annual',
        'Other',
        'Holiday',
        'Manual',
        'Reg Hrs',
        'OT Hrs',
        'Total Hrs',
      ],
    ],
    body: employeeSummaries.map((e) => [
      e.employeeName,
      e.primarySiteName,
      e.presentDays,
      e.lateDays,
      e.halfDays,
      e.absentDays,
      e.missingOutDays,
      e.sickLeaveDays,
      e.annualLeaveDays,
      e.otherLeaveDays,
      e.holidayDays,
      e.manualEntries,
      formatHoursDecimal(e.regularMinutes),
      formatHoursDecimal(e.overtimeMinutes),
      formatHoursDecimal(e.workedMinutes),
    ]),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [17, 24, 39], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 249, 250] },
    margin: { left: 14, right: 14 },
  });

  const afterEmpY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;
  const siteTitleY = afterEmpY + 10;
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text('Summary by Site', 14, siteTitleY);

  autoTable(doc, {
    startY: siteTitleY + 3,
    head: [
      [
        'Site',
        'Worked Shifts',
        'Late',
        'Absent / Miss',
        'Sick',
        'Annual',
        'Other',
        'Holiday',
        'Manual',
        'Reg Hrs',
        'OT Hrs',
        'Total Hrs',
      ],
    ],
    body: siteSummaries.map((s) => [
      s.siteName,
      s.workedShifts,
      s.lateShifts,
      s.absentShifts,
      s.sickLeaveDays,
      s.annualLeaveDays,
      s.otherLeaveDays,
      s.holidayDays,
      s.manualEntries,
      formatHoursDecimal(s.regularMinutes),
      formatHoursDecimal(s.overtimeMinutes),
      formatHoursDecimal(s.workedMinutes),
    ]),
    styles: { fontSize: 8, cellPadding: 2.2 },
    headStyles: { fillColor: [4, 120, 87], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 249, 250] },
    margin: { left: 14, right: 14 },
  });

  if (includeDailyDetail && detailRows.length > 0) {
    doc.addPage('a4', 'landscape');
    doc.setFontSize(11);
    doc.setTextColor(17, 24, 39);
    doc.text(`Daily Attendance Detail (${fromDate} to ${toDate})`, 14, 14);

    autoTable(doc, {
      startY: 18,
      head: [
        [
          'Date',
          'Employee',
          'Site',
          'Shift',
          'In / Out',
          'Reg / OT',
          'Status / Leave',
          'Note',
        ],
      ],
      body: detailRows.map((r) => [
        r.dateKey,
        r.employee.fullName,
        r.siteName,
        r.shiftLabel,
        `${formatDubaiTime(r.punchInAt)} / ${formatDubaiTime(r.punchOutAt)}`,
        `${formatHoursDecimal(r.regularMinutes)} / ${formatHoursDecimal(r.overtimeMinutes)}`,
        formatDayStatusLabel(r),
        (r.note ?? '').slice(0, 42),
      ]),
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [17, 24, 39], textColor: 255 },
      alternateRowStyles: { fillColor: [248, 249, 250] },
      margin: { left: 14, right: 14 },
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(
      `${COMPANY_NAME} · Page ${i} of ${pageCount}`,
      14,
      doc.internal.pageSize.getHeight() - 7
    );
  }

  doc.save(`omnypark-attendance-${fromDate}-to-${toDate}.pdf`);
}

export function downloadJsonFile(data: Record<string, unknown>, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });
  triggerDownload(blob, filename);
}
