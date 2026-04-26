/**
 * NLP槽位提取引擎测试
 */
import { NLPExtractor } from '../src/modules/nlp-extractor.js';

describe('NLPExtractor', () => {
  let extractor: NLPExtractor;

  beforeEach(() => {
    extractor = new NLPExtractor();
  });

  describe('extractBedNumber', () => {
    test('应提取单个床位号', () => {
      const text = '3床张三，发热38.5度';
      const beds = extractor.extractBedNumber(text);

      expect(beds).toContain('3');
    });

    test('应提取床位号范围', () => {
      const text = '5-7床患者需要重点观察';
      const beds = extractor.extractBedNumber(text);

      expect(beds).toContain('5-7');
    });

    test('应提取多个床位号', () => {
      const text = '3床、5床、8床患者';
      const beds = extractor.extractBedNumber(text);

      expect(beds).toContain('3');
      expect(beds).toContain('5');
      expect(beds).toContain('8');
    });

    test('无床位时应返回空数组', () => {
      const text = '今天交班内容';
      const beds = extractor.extractBedNumber(text);

      expect(beds).toHaveLength(0);
    });
  });

  describe('extractPatientInfo', () => {
    test('应提取床位+患者格式', () => {
      const text = '3床张三，发热38.5度';
      const patients = extractor.extractPatientInfo(text);

      expect(patients.length).toBeGreaterThan(0);
      const patientWithBed = patients.find(p => p.bedNumber === '3' && p.name === '张三');
      expect(patientWithBed).toBeDefined();
    });

    test('应提取"患者在床位"格式', () => {
      const text = '王芳在5床，血压偏高';
      const patients = extractor.extractPatientInfo(text);

      expect(patients.length).toBeGreaterThan(0);
      const patientWithBed = patients.find(p => p.name === '王芳' && p.bedNumber === '5');
      expect(patientWithBed).toBeDefined();
    });

    test('应提取单独患者姓名', () => {
      const text = '张三，发热38.5度';
      const patients = extractor.extractPatientInfo(text);

      expect(patients.length).toBeGreaterThan(0);
      expect(patients.some(p => p.name === '张三')).toBe(true);
    });
  });

  describe('extractDiagnosis', () => {
    test('应提取诊断关键词', () => {
      const text = '患者诊断为肺炎，需要继续观察';
      const diagnoses = extractor.extractDiagnosis(text);

      expect(diagnoses).toContain('肺炎');
    });

    test('应提取多个诊断', () => {
      const text = '患者诊断为肺炎和心力衰竭';
      const diagnoses = extractor.extractDiagnosis(text);

      expect(diagnoses).toContain('肺炎');
      expect(diagnoses).toContain('心力衰竭');
    });

    test('无诊断时应返回空数组', () => {
      const text = '患者一般情况良好';
      const diagnoses = extractor.extractDiagnosis(text);

      expect(diagnoses).toHaveLength(0);
    });
  });

  describe('extractConcernItems', () => {
    test('应提取发热关注项', () => {
      const text = '3床张三，发热38.5度';
      const concerns = extractor.extractConcernItems(text);

      expect(concerns).toContain('发热');
    });

    test('应提取血压高关注项', () => {
      const text = '5床李四，血压高，需要注意';
      const concerns = extractor.extractConcernItems(text);

      expect(concerns).toContain('血压高');
    });

    test('应提取多个关注项', () => {
      const text = '患者发热、血压高、血糖异常';
      const concerns = extractor.extractConcernItems(text);

      expect(concerns).toContain('发热');
      expect(concerns).toContain('血压高');
      expect(concerns).toContain('血糖异常');
    });
  });

  describe('extractTodoItems', () => {
    test('应提取"记得"待办', () => {
      const text = '记得测血糖，观察引流量';
      const todos = extractor.extractTodoItems(text);

      expect(todos.some(t => t.includes('记得'))).toBe(true);
    });

    test('应提取"别忘了"待办', () => {
      const text = '别忘了给患者翻身';
      const todos = extractor.extractTodoItems(text);

      expect(todos.some(t => t.includes('别忘了'))).toBe(true);
    });

    test('无待办时应返回空数组', () => {
      const text = '患者情况稳定';
      const todos = extractor.extractTodoItems(text);

      expect(todos).toHaveLength(0);
    });
  });

  describe('extractAll', () => {
    test('应提取完整交班条目', () => {
      const text = '3床张三，发热38.5度，诊断为肺炎，记得测血糖';
      const entries = extractor.extractAll(text);

      expect(entries.length).toBeGreaterThan(0);
      expect(entries[0].bedNumber).toBe('3');
      expect(entries[0].patientName).toBe('张三');
      expect(entries[0].concernItems).toContain('发热');
    });

    test('无床位信息但有患者时应有 entries', () => {
      const text = '王芳在5床，血压偏高';
      const entries = extractor.extractAll(text);

      expect(entries.length).toBeGreaterThan(0);
      const entryWithBed = entries.find(e => e.bedNumber === '5');
      expect(entryWithBed).toBeDefined();
    });
  });
});
