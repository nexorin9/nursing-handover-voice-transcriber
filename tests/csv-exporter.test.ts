/**
 * CSV导出功能测试
 */
import { CSVExporter } from '../src/modules/csv-exporter.js';
import type { GapItem, GapCategory, GapSeverity } from '../src/types/gap-item.js';
import type { ShiftRecord } from '../src/types/shift-record.js';

describe('CSVExporter', () => {
  let exporter: CSVExporter;

  beforeEach(() => {
    exporter = new CSVExporter();
  });

  describe('toCSVString', () => {
    test('应将对象数组转换为CSV字符串', () => {
      const data = [
        { name: '张三', age: 30 },
        { name: '李四', age: 25 }
      ];
      const headers: Record<string, string> = { name: '姓名', age: '年龄' };
      const csv = exporter.toCSVString(data, headers);

      expect(csv).toContain('姓名,年龄');
      expect(csv).toContain('张三,30');
      expect(csv).toContain('李四,25');
    });

    test('应处理特殊字符转义', () => {
      const data = [
        { name: '张"三', note: '测试,逗号' }
      ];
      const headers: Record<string, string> = { name: '姓名', note: '备注' };
      const csv = exporter.toCSVString(data, headers);

      expect(csv).toContain('"张""三"');
      expect(csv).toContain('"测试,逗号"');
    });

    test('空数组应返回表头空字符串', () => {
      const headers: Record<string, string> = { name: '姓名', age: '年龄' };
      const csv = exporter.toCSVString([], headers);

      expect(csv).toBe('');
    });
  });

  describe('exportGapList', () => {
    test('应导出缺口清单CSV', () => {
      const gapItems: GapItem[] = [
        {
          gapId: 'GAP-1',
          gapCategory: '诊断缺失' as GapCategory,
          gapSeverity: '中危' as GapSeverity,
          bedNumber: '3',
          patientName: '李明',
          description: '口头提到诊断但EMR无记录',
          verbalMention: '新冠肺炎',
          emrRecord: '急性心肌梗死',
          suggestedAction: '建议确认是否需要补充诊断',
          detectedAt: '2026-04-18T10:00:00.000Z'
        }
      ];

      const csv = exporter.exportGapList(gapItems);

      // CSV使用中文表头
      expect(csv).toContain('缺口ID');
      expect(csv).toContain('缺口类别');
      expect(csv).toContain('诊断缺失');
      expect(csv).toContain('李明');
    });
  });

  describe('exportShiftRecords', () => {
    test('应导出交班记录CSV', () => {
      const records: ShiftRecord[] = [
        {
          recordId: 'SHIFT-001',
          shiftType: '白班',
          shiftDate: '2026-04-18',
          department: '内科',
          entries: [
            { bedNumber: '3', patientName: '李明' }
          ],
          createdAt: '2026-04-18T10:00:00.000Z'
        }
      ];

      const csv = exporter.exportShiftRecords(records);

      // CSV使用中文表头
      expect(csv).toContain('记录ID');
      expect(csv).toContain('SHIFT-001');
    });
  });

  describe('exportSummary', () => {
    test('应导出汇总统计CSV', () => {
      const summary = {
        totalRecords: 10,
        totalEntries: 25,
        matchedRecords: 8,
        unmatchedRecords: 2,
        totalGaps: 5,
        highSeverityGaps: 1
      };

      const csv = exporter.exportSummary(summary);

      expect(csv).toContain('totalRecords');
      expect(csv).toContain('10');
    });
  });
});
