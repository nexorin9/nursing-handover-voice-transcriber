/**
 * EMR联动匹配器测试
 */
import { EMRLinker } from '../src/modules/emr-linker.js';
import { EMRSimulator } from '../src/data/emr-simulator.js';

describe('EMRLinker', () => {
  let linker: EMRLinker;
  let emrSimulator: EMRSimulator;

  beforeEach(() => {
    linker = new EMRLinker();
    emrSimulator = new EMRSimulator();
    // 生成模拟患者数据
    emrSimulator.generateMockPatients(10);
  });

  describe('linkByBedNumber', () => {
    test('应有患者数据用于测试', () => {
      const patients = emrSimulator.getAllPatients();
      expect(patients.length).toBeGreaterThan(0);
    });

    test('床位号不存在时应返回未匹配', () => {
      const entry = { bedNumber: '99' };
      const result = linker.linkByBedNumber(entry, emrSimulator);

      expect(result.isMatched).toBe(false);
    });

    test('无床位号时应返回未匹配', () => {
      const entry = { patientName: '李明' };
      const result = linker.linkByBedNumber(entry, emrSimulator);

      expect(result.isMatched).toBe(false);
    });
  });

  describe('linkByPatientName', () => {
    test('应匹配患者', () => {
      const patients = emrSimulator.getAllPatients();
      const firstPatient = patients[0];
      const entry = { patientName: firstPatient.patientName };
      const result = linker.linkByPatientName(entry, emrSimulator);

      expect(result.isMatched).toBe(true);
      expect(result.matchedPatient?.patientName).toBe(firstPatient.patientName);
    });

    test('患者不存在时应返回未匹配', () => {
      const entry = { patientName: '不存在的患者' };
      const result = linker.linkByPatientName(entry, emrSimulator);

      expect(result.isMatched).toBe(false);
    });
  });

  describe('linkFuzzy', () => {
    test('床位+姓名精确匹配时应成功', () => {
      const patients = emrSimulator.getAllPatients();
      const firstPatient = patients[0];
      const entry = { bedNumber: firstPatient.bedNumber, patientName: firstPatient.patientName };
      const result = linker.linkFuzzy(entry, emrSimulator);

      expect(result.isMatched).toBe(true);
      expect(result.confidence.score).toBeGreaterThanOrEqual(50);
    });

    test('无床位和姓名时应返回未匹配', () => {
      const entry = {};
      const result = linker.linkFuzzy(entry, emrSimulator);

      expect(result.isMatched).toBe(false);
    });
  });

  describe('linkAll', () => {
    test('应批量匹配多条记录', () => {
      const patients = emrSimulator.getAllPatients();
      const entries = patients.slice(0, 3).map(p => ({
        bedNumber: p.bedNumber,
        patientName: p.patientName
      }));

      const result = linker.linkAll(entries, emrSimulator);

      expect(result.total).toBe(3);
      expect(result.results).toHaveLength(3);
    });

    test('应返回正确的匹配统计', () => {
      const patients = emrSimulator.getAllPatients();
      const entries = [
        { bedNumber: patients[0].bedNumber },
        { bedNumber: '99' }
      ];

      const result = linker.linkAll(entries, emrSimulator);

      expect(result.total).toBe(2);
      expect(result.results[0].isMatched).toBe(true);
      expect(result.results[1].isMatched).toBe(false);
    });
  });

  describe('calculateMatchConfidence', () => {
    test('应返回置信度对象', () => {
      const patients = emrSimulator.getAllPatients();
      const entry = { bedNumber: patients[0].bedNumber };
      const linkResult = linker.linkByBedNumber(entry, emrSimulator);
      const confidence = linker.calculateMatchConfidence(linkResult);

      expect(confidence).toBeDefined();
      expect(confidence.score).toBeDefined();
      expect(confidence.strategy).toBeDefined();
    });
  });
});
