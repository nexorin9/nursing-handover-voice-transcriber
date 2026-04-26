/**
 * CSV导出模块
 * 将缺口清单和交班记录导出为CSV格式
 */
import * as fs from 'fs';
import type { GapItem, GapDetectionResult } from '../types/gap-item.js';
import type { ShiftRecord, HandoverEntry } from '../types/shift-record.js';

/**
 * CSV导出器类
 */
export class CSVExporter {
  /**
   * 将对象数组转换为CSV字符串
   * @param data 对象数组
   * @param headers 列标题映射
   */
  toCSVString<T>(data: T[], headers: Record<string, string>): string {
    if (data.length === 0) {
      return '';
    }

    // 生成表头行
    const headerRow = Object.values(headers).map(this.escapeCSVField).join(',');

    // 生成数据行
    const dataRows = data.map(row => {
      return Object.keys(headers).map(key => {
        const value = (row as Record<string, unknown>)[key];
        return this.escapeCSVField(this.formatValue(value));
      }).join(',');
    });

    return [headerRow, ...dataRows].join('\n');
  }

  /**
   * 转义CSV特殊字符
   * @param field 字段值
   */
  private escapeCSVField(field: string | number | undefined | null): string {
    if (field === undefined || field === null) {
      return '';
    }

    const str = String(field);

    // 如果包含逗号、引号或换行符，需要用双引号包裹
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      // 双引号转义为两个双引号
      return `"${str.replace(/"/g, '""')}"`;
    }

    return str;
  }

  /**
   * 格式化值为字符串
   */
  private formatValue(value: unknown): string {
    if (value === undefined || value === null) {
      return '';
    }

    if (Array.isArray(value)) {
      return value.join('; ');
    }

    if (typeof value === 'object') {
      return JSON.stringify(value);
    }

    return String(value);
  }

  /**
   * 导出缺口清单为CSV
   * @param gapItems 缺口列表
   * @param outputPath 输出文件路径（可选，如果不提供则返回CSV字符串）
   */
  exportGapList(gapItems: GapItem[], outputPath?: string): string {
    const headers: Record<string, string> = {
      gapId: '缺口ID',
      gapCategory: '缺口类别',
      gapSeverity: '严重程度',
      bedNumber: '床位号',
      patientName: '患者姓名',
      description: '缺口描述',
      verbalMention: '口头提到',
      emrRecord: 'EMR记录',
      discrepancyDetail: '差异详情',
      suggestedAction: '建议处理',
      detectedAt: '检测时间'
    };

    const csvContent = this.toCSVString(gapItems, headers);

    if (outputPath) {
      // 如果提供了输出路径，写入文件
      this.writeFile(outputPath, csvContent);
    }

    return csvContent;
  }

  /**
   * 导出缺口检测结果摘要为CSV
   * @param gapDetection 缺口检测结果
   * @param outputPath 输出文件路径（可选）
   */
  exportGapSummary(gapDetection: GapDetectionResult, outputPath?: string): string {
    const summaryData = [
      {
        recordId: gapDetection.recordId,
        totalGaps: gapDetection.totalGaps,
        highSeverityGaps: gapDetection.highSeverityGaps,
        summary: gapDetection.summary,
        gapCount: gapDetection.gaps.length
      }
    ];

    const headers: Record<string, string> = {
      recordId: '记录ID',
      totalGaps: '总缺口数',
      highSeverityGaps: '高危缺口数',
      summary: '摘要',
      gapCount: '缺口清单数'
    };

    const csvContent = this.toCSVString(summaryData, headers);

    if (outputPath) {
      this.writeFile(outputPath, csvContent);
    }

    return csvContent;
  }

  /**
   * 导出交班记录为CSV
   * @param records 交班记录列表
   * @param outputPath 输出文件路径（可选）
   */
  exportShiftRecords(records: ShiftRecord[], outputPath?: string): string {
    // 将嵌套结构展平为平面记录
    const flatRecords: Record<string, unknown>[] = [];

    for (const record of records) {
      for (const entry of record.entries) {
        flatRecords.push({
          recordId: record.recordId,
          shiftType: record.shiftType,
          shiftDate: record.shiftDate,
          department: record.department,
          recorder: record.recorder || '',
          bedNumber: entry.bedNumber || '',
          patientName: entry.patientName || '',
          diagnosis: entry.diagnosis?.join('; ') || '',
          concernItems: entry.concernItems?.join('; ') || '',
          todoItems: entry.todoItems?.join('; ') || '',
          createdAt: record.createdAt
        });
      }
    }

    const headers: Record<string, string> = {
      recordId: '记录ID',
      shiftType: '班次',
      shiftDate: '日期',
      department: '科室',
      recorder: '记录人',
      bedNumber: '床位号',
      patientName: '患者姓名',
      diagnosis: '诊断',
      concernItems: '关注事项',
      todoItems: '待办事项',
      createdAt: '创建时间'
    };

    const csvContent = this.toCSVString(flatRecords, headers);

    if (outputPath) {
      this.writeFile(outputPath, csvContent);
    }

    return csvContent;
  }

  /**
   * 导出单条交班记录的条目为CSV
   * @param record 交班记录
   * @param outputPath 输出文件路径（可选）
   */
  exportSingleShiftRecord(record: ShiftRecord, outputPath?: string): string {
    return this.exportShiftRecords([record], outputPath);
  }

  /**
   * 导出汇总统计为CSV
   * @param summary 汇总统计对象
   * @param outputPath 输出文件路径（可选）
   */
  exportSummary(summary: Record<string, unknown>, outputPath?: string): string {
    // 将汇总对象转换为单行数组
    const summaryArray = [summary];
    const headers: Record<string, string> = {};

    // 动态生成表头
    for (const key of Object.keys(summary)) {
      headers[key] = key;
    }

    const csvContent = this.toCSVString(summaryArray, headers);

    if (outputPath) {
      this.writeFile(outputPath, csvContent);
    }

    return csvContent;
  }

  /**
   * 生成班次汇总统计CSV
   * @param records 交班记录数组
   * @param gapDetection 缺口检测结果（可选）
   */
  generateShiftSummary(records: ShiftRecord[], gapDetection?: GapDetectionResult): Record<string, unknown> {
    const totalRecords = records.length;
    let totalEntries = 0;
    const departments = new Set<string>();
    const beds = new Set<string>();

    for (const record of records) {
      departments.add(record.department);
      totalEntries += record.entries.length;

      for (const entry of record.entries) {
        if (entry.bedNumber) {
          beds.add(entry.bedNumber);
        }
      }
    }

    const summary: Record<string, unknown> = {
      totalRecords,
      totalEntries,
      uniqueDepartments: departments.size,
      uniqueBeds: beds.size,
      departmentList: Array.from(departments).join('; ')
    };

    if (gapDetection) {
      summary.totalGaps = gapDetection.totalGaps;
      summary.highSeverityGaps = gapDetection.highSeverityGaps;
    }

    return summary;
  }

  /**
   * 导出班次汇总统计CSV
   * @param records 交班记录数组
   * @param gapDetection 缺口检测结果（可选）
   * @param outputPath 输出文件路径（可选）
   */
  exportShiftSummary(records: ShiftRecord[], gapDetection?: GapDetectionResult, outputPath?: string): string {
    const summary = this.generateShiftSummary(records, gapDetection);
    return this.exportSummary(summary, outputPath);
  }

  /**
   * 写入文件（Node.js环境）
   * @param filePath 文件路径
   * @param content 内容
   */
  private writeFile(filePath: string, content: string): void {
    fs.writeFileSync(filePath, content, 'utf-8');
  }
}

export default CSVExporter;