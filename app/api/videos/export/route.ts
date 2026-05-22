import { NextResponse } from "next/server";
import { analyzeSnapshots, toSnapshotInput } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { getMetricValue } from "@/lib/metric-values";
import { getDashboardConfig, getMetricDefinitions } from "@/lib/settings";
import { listVideos } from "@/lib/video-service";

export const runtime = "nodejs";

type ExportCell = string | number | null;

type ExportColumn = {
  key: string;
  label: string;
  kind: "string" | "number";
};

export async function GET(request: Request) {
  const format = new URL(request.url).searchParams.get("format") ?? "xlsx";
  if (format !== "xlsx" && format !== "dta") {
    return NextResponse.json({ error: "不支持的导出格式" }, { status: 400 });
  }

  const { columns, rows } = await buildExportRows();
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
  const filename = `videos-${timestamp}.${format}`;
  const body = format === "xlsx" ? buildXlsx(columns, rows) : buildDta(columns, rows);
  const contentType = format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/octet-stream";

  return new Response(body, {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${filename}"`
    }
  });
}

async function buildExportRows() {
  const videos = await listVideos({ snapshotTake: 120 });
  const config = await getDashboardConfig();
  const metricDefinitions = getMetricDefinitions(config);
  const columns: ExportColumn[] = [
    { key: "title", label: "视频标题", kind: "string" },
    { key: "author", label: "作者", kind: "string" },
    { key: "platform", label: "平台", kind: "string" },
    { key: "platformVideoId", label: "平台视频ID", kind: "string" },
    { key: "url", label: "视频链接", kind: "string" },
    { key: "status", label: "状态", kind: "string" },
    { key: "groups", label: "内容分组", kind: "string" },
    { key: "publishedAt", label: "发布时间", kind: "string" },
    { key: "latestSnapshotAt", label: "最近快照", kind: "string" },
    { key: "durationSeconds", label: "视频时长秒", kind: "number" },
    { key: "videoType", label: "视频类型", kind: "string" },
    { key: "topicDirection", label: "选题方向", kind: "string" },
    { key: "titleStyle", label: "标题风格", kind: "string" },
    { key: "isHotTopic", label: "是否热点", kind: "number" },
    { key: "isSeries", label: "是否系列", kind: "number" },
    { key: "autoTags", label: "自动标签", kind: "string" },
    { key: "manualTags", label: "手动标签", kind: "string" },
    { key: "coverUrl", label: "封面链接", kind: "string" },
    ...metricDefinitions.map((metric) => ({ key: `metric_${metric.key}`, label: metric.label, kind: "number" as const }))
  ];

  const rows = videos.map((video) => {
    const snapshots = video.snapshots
      .slice()
      .reverse()
      .map(toSnapshotInput);
    const latest = video.snapshots[0];
    const analysis = analyzeSnapshots(video, snapshots, 0, 0, 0, config.statusRules);
    const row: Record<string, ExportCell> = {
      title: video.title ?? video.platformVideoId,
      author: video.author ?? "",
      platform: video.platform,
      platformVideoId: video.platformVideoId,
      url: video.url,
      status: analysis.status,
      groups: video.groupMemberships.map((membership) => membership.group.name).join("、"),
      publishedAt: formatDate(video.publishedAt?.toISOString() ?? null),
      latestSnapshotAt: formatDate(latest?.recordedAt.toISOString() ?? null),
      durationSeconds: video.durationSeconds ?? null,
      videoType: video.videoType ?? "",
      topicDirection: video.topicDirection ?? "",
      titleStyle: video.titleStyle ?? "",
      isHotTopic: video.isHotTopic ? 1 : 0,
      isSeries: video.isSeries ? 1 : 0,
      autoTags: video.autoTags ?? "",
      manualTags: video.manualTags ?? "",
      coverUrl: video.coverUrl ?? ""
    };
    for (const metric of metricDefinitions) {
      row[`metric_${metric.key}`] = getMetricValue(metric.key, { latest, analysis }, metricDefinitions);
    }
    return row;
  });

  return { columns, rows };
}

function buildXlsx(columns: ExportColumn[], rows: Array<Record<string, ExportCell>>) {
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews><sheetView workbookViewId="0" tabSelected="1"/></sheetViews>
  <sheetData>
    ${xlsxRow(1, columns.map((column) => column.label))}
    ${rows.map((row, index) => xlsxRow(index + 2, columns.map((column) => row[column.key]))).join("")}
  </sheetData>
</worksheet>`;
  const files = [
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    },
    {
      name: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="视频数据" sheetId="1" r:id="rId1"/></sheets></workbook>`
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
    },
    { name: "xl/worksheets/sheet1.xml", content: worksheet }
  ];
  return buildZip(files.map((file) => ({ name: file.name, data: Buffer.from(file.content, "utf8") })));
}

function xlsxRow(rowNumber: number, values: ExportCell[]) {
  return `<row r="${rowNumber}">${values
    .map((value, index) => {
      const ref = `${columnName(index + 1)}${rowNumber}`;
      if (typeof value === "number" && Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(value ?? "")}</t></is></c>`;
    })
    .join("")}</row>`;
}

function columnName(index: number) {
  let name = "";
  let current = index;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    current = Math.floor((current - 1) / 26);
  }
  return name;
}

function buildZip(files: Array<{ name: string; data: Buffer }>) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const crc = crc32(file.data);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    name.copy(local, 30);
    localParts.push(local, file.data);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(file.data.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);
    centralParts.push(central);
    offset += local.length + file.data.length;
  }
  const centralStart = offset;
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(centralStart, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let index = 0; index < 8; index += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildDta(columns: ExportColumn[], rows: Array<Record<string, ExportCell>>) {
  const dtaColumns = columns.map((column, index) => ({
    ...column,
    name: sanitizeDtaName(column.key, index),
    type: column.kind === "number" ? 255 : 244
  }));
  const nvar = dtaColumns.length;
  const nobs = rows.length;
  const parts: Buffer[] = [];
  parts.push(Buffer.from([114, 2, 1, 0]));
  const counts = Buffer.alloc(6);
  counts.writeUInt16LE(nvar, 0);
  counts.writeUInt32LE(nobs, 2);
  parts.push(counts, fixedBuffer("Bilibili video export", 81), fixedBuffer("", 18));
  parts.push(Buffer.from(dtaColumns.map((column) => column.type)));
  for (const column of dtaColumns) parts.push(fixedBuffer(column.name, 33));
  const sortList = Buffer.alloc((nvar + 1) * 2);
  parts.push(sortList);
  for (const column of dtaColumns) parts.push(fixedBuffer(column.kind === "number" ? "%12.0g" : "%244s", 49));
  for (const column of dtaColumns) parts.push(fixedBuffer("", 33));
  for (const column of dtaColumns) parts.push(fixedBuffer(column.label, 81));
  parts.push(Buffer.from([0, 0, 0, 0, 0]));
  for (const row of rows) {
    for (const column of dtaColumns) {
      const value = row[column.key];
      if (column.kind === "number") {
        const buffer = Buffer.alloc(8);
        buffer.writeDoubleLE(typeof value === "number" && Number.isFinite(value) ? value : 0, 0);
        parts.push(buffer);
      } else {
        parts.push(fixedBuffer(String(value ?? ""), 244));
      }
    }
  }
  return Buffer.concat(parts);
}

function fixedBuffer(value: string, length: number) {
  const buffer = Buffer.alloc(length);
  Buffer.from(value, "utf8").copy(buffer, 0, 0, length - 1);
  return buffer;
}

function sanitizeDtaName(value: string, index: number) {
  const cleaned = value.replace(/^metric_/, "").replace(/[^a-zA-Z0-9_]/g, "_");
  const name = /^[a-zA-Z_]/.test(cleaned) ? cleaned : `v_${cleaned}`;
  return (name || `v${index + 1}`).slice(0, 32);
}

function xmlEscape(value: ExportCell) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
