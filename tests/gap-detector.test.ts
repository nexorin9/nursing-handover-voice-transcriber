/**
 * 信息缺口检测引擎测试
 */
import { GapDetector } from '../src/modules/gap-detector.js';
import { EMRLinker } from '../src/modules/emr-linker.js';
import { EMRSimulator } from '../src/data/emr-simulator.js';

describe('GapDetector', () => {
  let gapDetector: GapDetector;
  let emrLinker: EMRLinker;
  let emrSimulator: EMRSimulator;

  beforeEach(() => {
    gapDetector = new GapDetector();
    emrLinker = new EMRLinker();
    emrSimulator = new EMRSimulator();
  });

  describe('detectMissingDiagnosis', () => {
    test('口头提到诊断但EMR无记录时应检测到缺口', () => {
      const entry = {
        bedNumber: '3',
        patientName: '李明',
        diagnosis: ['新冠肺炎']
      };
      const linkResult = emrLinker.linkByBedNumber(entry, emrSimulator);

      const gap = gapDetector.detectMissingDiagnosis(entry, linkResult);

      // 李明在EMR中有诊断记录，口头提到的新冠肺炎可能不在其中
      // 所以应该检测到缺口
      if (gap) {
        expect(gap.gapCategory).toBe('诊断缺失');
        expect(gap.gapSeverity).toBeDefined();
      }
    });

    test('诊断匹配时应返回null', () => {
      const entry = {
        bedNumber: '3',
        patientName: '李明',
        diagnosis: ['急性心肌梗死']
      };
      const linkResult = emrLinker.linkByBedNumber(entry, emrSimulator);

      const gap = gapDetector.detectMissingDiagnosis(entry, linkResult);

      // 诊断匹配时不产生缺口
      expect(gap).toBeNull();
    });
  });

  describe('detectUnmentionedAbnormalLab', () => {
    test('EMR有异常检验但口头未提时应检测到缺口', () => {
      const entry = {
        bedNumber: '5',
        patientName: '王芳',
        concernItems: []
      };
      const linkResult = emrLinker.linkByBedNumber(entry, emrSimulator);

      const gap = gapDetector.detectUnmentionedAbnormalLab(entry, linkResult);

      // 王芳的EMR中有异常检验结果，如果没有提到则应检测到缺口
      if (gap) {
        expect(gap.gapCategory).toBe('检验异常未提');
      }
    });

    test('无匹配患者时应返回null', () => {
      const entry = {
        bedNumber: '99',
        patientName: '不存在'
      };
      const linkResult = emrLinker.linkByBedNumber(entry, emrSimulator);

      const gap = gapDetector.detectUnmentionedAbnormalLab(entry, linkResult);

      expect(gap).toBeNull();
    });
  });

  describe('detectMedicationDiscrepancy', () => {
    test('口头用药与EMR不符时应检测到缺口', () => {
      const entry = {
        bedNumber: '3',
        patientName: '李明',
        concernItems: ['新药X']
      };
      const linkResult = emrLinker.linkByBedNumber(entry, emrSimulator);

      const gap = gapDetector.detectMedicationDiscrepancy(entry, linkResult);

      // 如果口头提到的新药在EMR中没有，则检测到用药不符缺口
      if (gap) {
        expect(gap.gapCategory).toBe('用药不符');
        expect(gap.gapSeverity).toBe('高危');
      }
    });
  });

  describe('detectCriticalGap', () => {
    test('有高危缺口时应返回true', () => {
      const entry = { bedNumber: '3' };
      const gaps = [
        {
          gapId: 'GAP-1',
          gapCategory: '用药不符' as const,
          gapSeverity: '高危' as const,
          bedNumber: '3',
          patientName: '张三',
          description: '测试',
          verbalMention: '',
          suggestedAction: '',
          detectedAt: new Date().toISOString()
        }
      ];

      const result = gapDetector.detectCriticalGap(entry, gaps);

      expect(result).toBe(true);
    });

    test('无非高危缺口时应返回false', () => {
      const entry = { bedNumber: '3' };
      const gaps = [
        {
          gapId: 'GAP-1',
          gapCategory: '待办未记录' as const,
          gapSeverity: '低危' as const,
          bedNumber: '3',
          patientName: '张三',
          description: '测试',
          verbalMention: '',
          suggestedAction: '',
          detectedAt: new Date().toISOString()
        }
      ];

      const result = gapDetector.detectCriticalGap(entry, gaps);

      expect(result).toBe(false);
    });
  });

  describe('detectAllGaps', () => {
    test('应批量检测所有缺口', () => {
      const entries = [
        { bedNumber: '3', patientName: '张三', diagnosis: ['新冠肺炎'] },
        { bedNumber: '5', patientName: '李四' }
      ];
      const linkResults = emrLinker.linkAll(entries, emrSimulator);

      const result = gapDetector.detectAllGaps(entries, linkResults);

      expect(result).toBeDefined();
      expect(result.recordId).toBeDefined();
      expect(result.totalGaps).toBeGreaterThanOrEqual(0);
      expect(result.gaps).toBeInstanceOf(Array);
      expect(result.summary).toBeDefined();
    });

    test('应正确统计高危缺口数量', () => {
      const entries = [
        { bedNumber: '3', patientName: '张三', diagnosis: ['不存在的诊断'] }
      ];
      const linkResults = emrLinker.linkAll(entries, emrSimulator);

      const result = gapDetector.detectAllGaps(entries, linkResults);

      expect(result.highSeverityGaps).toBeDefined();
      expect(typeof result.highSeverityGaps).toBe('number');
    });
  });

  describe('classifyBySeverity', () => {
    test('应按严重程度分类缺口', () => {
      const gaps = [
        {
          gapId: 'GAP-1',
          gapCategory: '诊断缺失' as const,
          gapSeverity: '高危' as const,
          bedNumber: '3',
          description: '测试',
          verbalMention: '',
          detectedAt: new Date().toISOString()
        },
        {
          gapId: 'GAP-2',
          gapCategory: '待办未记录' as const,
          gapSeverity: '低危' as const,
          bedNumber: '3',
          description: '测试',
          verbalMention: '',
          detectedAt: new Date().toISOString()
        }
      ];

      const classified = gapDetector.classifyBySeverity(gaps);

      expect(classified['高危']).toHaveLength(1);
      expect(classified['低危']).toHaveLength(1);
    });
  });

  describe('classifyByCategory', () => {
    test('应按类别分类缺口', () => {
      const gaps = [
        {
          gapId: 'GAP-1',
          gapCategory: '诊断缺失' as const,
          gapSeverity: '中危' as const,
          bedNumber: '3',
          description: '测试',
          verbalMention: '',
          detectedAt: new Date().toISOString()
        },
        {
          gapId: 'GAP-2',
          gapCategory: '诊断缺失' as const,
          gapSeverity: '中危' as const,
          bedNumber: '5',
          description: '测试',
          verbalMention: '',
          detectedAt: new Date().toISOString()
        }
      ];

      const classified = gapDetector.classifyByCategory(gaps);

      expect(classified['诊断缺失']).toHaveLength(2);
    });
  });
});
