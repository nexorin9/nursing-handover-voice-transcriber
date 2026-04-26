/**
 * 结构化记录构建器测试
 */
import { ShiftRecordBuilder } from '../src/modules/shift-record-builder.js';
import { EMRSimulator } from '../src/data/emr-simulator.js';

describe('ShiftRecordBuilder', () => {
  let builder: ShiftRecordBuilder;
  let emrSimulator: EMRSimulator;

  beforeEach(() => {
    builder = new ShiftRecordBuilder();
    emrSimulator = new EMRSimulator();
  });

  describe('buildFromText', () => {
    test('应从文本构建完整交班记录', async () => {
      const text = '3床李明，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator);

      expect(result).toBeDefined();
      expect(result.record).toBeDefined();
      expect(result.record.recordId).toBeDefined();
      expect(result.record.entries.length).toBeGreaterThan(0);
      const entry = result.record.entries.find(e => e.bedNumber === '3');
      expect(entry).toBeDefined();
      expect(entry?.patientName).toBe('李明');
    });

    test('应包含EMR联动结果', async () => {
      const text = '3床张三，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator);

      expect(result.linkResults).toBeDefined();
      expect(result.linkResults.total).toBeGreaterThanOrEqual(0);
      expect(result.linkResults.results).toBeInstanceOf(Array);
    });

    test('应包含缺口检测结果', async () => {
      const text = '3床张三，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator);

      expect(result.gapDetection).toBeDefined();
      expect(result.gapDetection.recordId).toBeDefined();
      expect(result.gapDetection.totalGaps).toBeGreaterThanOrEqual(0);
    });

    test('应使用配置的班次类型', async () => {
      const text = '3床张三，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator, {
        shiftType: '夜班'
      });

      expect(result.record.shiftType).toBe('夜班');
    });
  });

  describe('buildBatch', () => {
    test('应批量构建多条交班记录', async () => {
      const texts = [
        '3床张三，发热38.5度',
        '5床李四，血压偏高'
      ];

      const result = await builder.buildBatch(texts, emrSimulator);

      expect(result.totalRecords).toBe(2);
      expect(result.totalEntries).toBeGreaterThanOrEqual(2);
      expect(result.results).toHaveLength(2);
    });
  });

  describe('toJSON', () => {
    test('应输出JSON格式字符串', async () => {
      const text = '3床张三，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator);
      const json = builder.toJSON(result.record);

      expect(typeof json).toBe('string');
      expect(json).toContain('recordId');
      expect(json).toContain('3');
    });
  });

  describe('toStructuredText', () => {
    test('应输出结构化文本', async () => {
      const text = '3床张三，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator);
      const textOutput = builder.toStructuredText(result.record);

      expect(textOutput).toContain('护理交班记录');
      expect(textOutput).toContain('3');
      expect(textOutput).toContain('张三');
    });
  });

  describe('gapDetectionToText', () => {
    test('应输出缺口检测报告文本', async () => {
      const text = '3床张三，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator);
      const report = ShiftRecordBuilder.gapDetectionToText(result.gapDetection);

      expect(report).toContain('信息缺口检测报告');
      expect(report).toContain('总缺口数');
    });
  });

  describe('linkResultsToText', () => {
    test('应输出匹配置信度报告', async () => {
      const text = '3床张三，发热38.5度';
      const result = await builder.buildFromText(text, emrSimulator);
      const report = ShiftRecordBuilder.linkResultsToText(result.linkResults);

      expect(report).toContain('EMR联动匹配报告');
      expect(report).toContain('总条目数');
    });
  });
});
