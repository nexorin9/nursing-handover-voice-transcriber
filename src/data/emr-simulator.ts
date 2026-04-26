/**
 * EMR模拟数据生成器
 * 用于生成测试用模拟电子病历数据
 */

import type { EMREntry, Diagnosis, LabResult, MedicationRecord, MockEMRData } from '../types/index.js';

// 常见床位号
const BED_NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

// 科室列表
const DEPARTMENTS = ['心内科', '呼吸内科', '消化内科', '神经内科', '内分泌科', '肾内科', '血液科', '普外科', '骨科', '泌尿外科'];

// 常见诊断（精简版）
const COMMON_DIAGNOSES = [
  { name: '高血压', code: 'I10' },
  { name: '冠心病', code: 'I25.1' },
  { name: '心律失常', code: 'I49.9' },
  { name: '心力衰竭', code: 'I50.9' },
  { name: '肺炎', code: 'J18.9' },
  { name: '支气管炎', code: 'J40' },
  { name: '慢阻肺', code: 'J44.9' },
  { name: '胃炎', code: 'K29.5' },
  { name: '胃溃疡', code: 'K25.9' },
  { name: '肝硬化', code: 'K74.6' },
  { name: '糖尿病', code: 'E11.9' },
  { name: '甲亢', code: 'E05.9' },
  { name: '脑梗死', code: 'I63.9' },
  { name: '脑出血', code: 'I61.9' },
  { name: '肾炎', code: 'N03.9' },
  { name: '贫血', code: 'D64.9' },
  { name: '阑尾炎', code: 'K35.9' },
  { name: '胆结石', code: 'K80.2' },
  { name: '骨折', code: 'S82.0' },
  { name: '腰椎间盘突出', code: 'M51.2' }
];

// 常见检验项目
const LAB_ITEMS = [
  { name: '血常规', unit: '' },
  { name: '血红蛋白', unit: 'g/L' },
  { name: '白细胞计数', unit: '×10⁹/L' },
  { name: '血小板计数', unit: '×10⁹/L' },
  { name: '血糖', unit: 'mmol/L' },
  { name: '肌酐', unit: 'μmol/L' },
  { name: '尿素氮', unit: 'mmol/L' },
  { name: 'ALT', unit: 'U/L' },
  { name: 'AST', unit: 'U/L' },
  { name: '钾', unit: 'mmol/L' },
  { name: '钠', unit: 'mmol/L' },
  { name: '氯', unit: 'mmol/L' },
  { name: '总胆红素', unit: 'μmol/L' },
  { name: '直接胆红素', unit: 'μmol/L' },
  { name: '凝血酶原时间', unit: '秒' }
];

// 常用药物
const COMMON_DRUGS = [
  { name: '硝苯地平控释片', dosage: '30mg', frequency: 'qd' },
  { name: '阿司匹林肠溶片', dosage: '100mg', frequency: 'qd' },
  { name: '阿托伐他汀钙片', dosage: '20mg', frequency: 'qn' },
  { name: '酒石酸美托洛尔片', dosage: '25mg', frequency: 'bid' },
  { name: '奥美拉唑肠溶胶囊', dosage: '20mg', frequency: 'qd' },
  { name: '盐酸二甲双胍片', dosage: '0.5g', frequency: 'bid' },
  { name: '甘精胰岛素注射液', dosage: '10IU', frequency: 'qn' },
  { name: '头孢呋辛酯片', dosage: '0.25g', frequency: 'bid' },
  { name: '左氧氟沙星片', dosage: '0.5g', frequency: 'qd' },
  { name: '氨溴索注射液', dosage: '30mg', frequency: 'bid' },
  { name: '呋塞米注射液', dosage: '20mg', frequency: 'qd' },
  { name: '螺内酯片', dosage: '20mg', frequency: 'qd' },
  { name: '地西泮片', dosage: '2.5mg', frequency: 'qn' },
  { name: '氯化钾缓释片', dosage: '1g', frequency: 'tid' },
  { name: '柴胡注射液', dosage: '4ml', frequency: 'qd' }
];

/**
 * 生成随机ID
 */
function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * 生成随机日期（最近30天内）
 */
function randomDate(daysBack: number = 30): string {
  const date = new Date();
  date.setDate(date.getDate() - Math.floor(Math.random() * daysBack));
  return date.toISOString().split('T')[0];
}

/**
 * 随机选择数组元素
 */
function randomPick<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

/**
 * 判断值是否异常
 */
function isAbnormalValue(testName: string, value: number): boolean {
  const abnormalRanges: Record<string, { min: number; max: number }> = {
    '血红蛋白': { min: 110, max: 180 },
    '白细胞计数': { min: 4, max: 10 },
    '血小板计数': { min: 100, max: 300 },
    '血糖': { min: 3.9, max: 6.1 },
    '肌酐': { min: 44, max: 133 },
    '尿素氮': { min: 2.6, max: 7.5 },
    'ALT': { min: 9, max: 50 },
    'AST': { min: 15, max: 40 },
    '钾': { min: 3.5, max: 5.3 },
    '钠': { min: 137, max: 147 },
    '氯': { min: 96, max: 106 }
  };

  const range = abnormalRanges[testName];
  if (!range) return Math.random() < 0.1; // 默认10%概率异常

  return value < range.min || value > range.max;
}

/**
 * 生成随机检验值
 */
function generateLabValue(testName: string): { value: number; unit: string; isAbnormal: boolean } {
  const labItem = LAB_ITEMS.find(item => item.name === testName);
  const unit = labItem?.unit || '';

  // 根据检验项目生成合理范围内的值
  const ranges: Record<string, { min: number; max: number }> = {
    '血常规': { min: 4.5, max: 5.5 },
    '血红蛋白': { min: 100, max: 180 },
    '白细胞计数': { min: 3.5, max: 12 },
    '血小板计数': { min: 100, max: 400 },
    '血糖': { min: 3.5, max: 10 },
    '肌酐': { min: 45, max: 150 },
    '尿素氮': { min: 2.5, max: 8 },
    'ALT': { min: 10, max: 60 },
    'AST': { min: 15, max: 50 },
    '钾': { min: 3.2, max: 5.8 },
    '钠': { min: 135, max: 150 },
    '氯': { min: 95, max: 110 },
    '总胆红素': { min: 5, max: 25 },
    '直接胆红素': { min: 0, max: 8 },
    '凝血酶原时间': { min: 11, max: 15 }
  };

  const range = ranges[testName] || { min: 0, max: 100 };
  const value = range.min + Math.random() * (range.max - range.min);

  return {
    value: Math.round(value * 100) / 100,
    unit,
    isAbnormal: isAbnormalValue(testName, value)
  };
}

/**
 * EMR模拟器类
 */
export class EMRSimulator {
  private patients: EMREntry[] = [];
  // 索引缓存，加速查找
  private bedIndex: Map<string, EMREntry> = new Map();
  private nameIndex: Map<string, EMREntry[]> = new Map();

  constructor() {
    this.patients = [];
  }

  /**
   * 重建索引（每次患者数据变更后调用）
   */
  private rebuildIndices(): void {
    this.bedIndex.clear();
    this.nameIndex.clear();

    for (const patient of this.patients) {
      // 床位索引（一床一患者）
      this.bedIndex.set(patient.bedNumber, patient);

      // 姓名索引（支持同名患者）
      const existing = this.nameIndex.get(patient.patientName) || [];
      existing.push(patient);
      this.nameIndex.set(patient.patientName, existing);
    }
  }

  /**
   * 生成模拟患者数据
   * @param count 患者数量
   * @returns 患者列表
   */
  generateMockPatients(count: number): EMREntry[] {
    const patients: EMREntry[] = [];
    const usedBeds = new Set<string>();

    // 中文姓名常用字
    const surnames = ['张', '王', '李', '赵', '刘', '陈', '杨', '黄', '周', '吴', '徐', '孙', '马', '朱', '胡', '郭', '何', '高', '林', '罗'];
    const givenNames = ['伟', '芳', '娜', '敏', '静', '丽', '强', '磊', '军', '洋', '艳', '勇', '秀英', '杰', '娟', '涛', '明', '超', '秀兰', '霞', '平', '刚', '桂英'];

    for (let i = 0; i < count; i++) {
      // 生成唯一床位号
      let bedNumber: string;
      do {
        bedNumber = BED_NUMBERS[Math.floor(Math.random() * BED_NUMBERS.length)];
      } while (usedBeds.has(bedNumber));
      usedBeds.add(bedNumber);

      // 生成姓名
      const surname = surnames[Math.floor(Math.random() * surnames.length)];
      const givenName = givenNames[Math.floor(Math.random() * givenNames.length)];
      const name = surname + givenName;

      // 性别和年龄
      const gender = Math.random() > 0.5 ? '男' : '女';
      const age = Math.floor(Math.random() * 60) + 18; // 18-78岁

      // 诊断（随机1-3个）
      const diagnoseCount = Math.floor(Math.random() * 3) + 1;
      const selectedDiagnoses = randomPick(COMMON_DIAGNOSES, diagnoseCount);
      const diagnoses: Diagnosis[] = selectedDiagnoses.map((d, idx) => ({
        diagnosisId: generateId('DX'),
        diagnosisName: d.name,
        diagnosisCode: d.code,
        diagnosisDate: randomDate(60),
        diagnosisType: idx === 0 ? '主诊断' : '副诊断',
        severity: ['轻', '中', '重'][Math.floor(Math.random() * 3)] as '轻' | '中' | '重'
      }));

      // 检验结果（随机3-8个）
      const labCount = Math.floor(Math.random() * 5) + 3;
      const selectedLabs = randomPick(LAB_ITEMS, labCount);
      const labResults: LabResult[] = selectedLabs.map(item => {
        const labData = generateLabValue(item.name);
        return {
          testId: generateId('LAB'),
          testName: item.name,
          testValue: labData.value,
          unit: labData.unit,
          referenceRange: `${labData.value * 0.8}-${labData.value * 1.2}`,
          isAbnormal: labData.isAbnormal,
          abnormalFlag: labData.isAbnormal ? (Math.random() > 0.5 ? '↑' : '↓') : undefined,
          testDate: randomDate(7)
        };
      });

      // 用药记录（随机2-5个）
      const medCount = Math.floor(Math.random() * 4) + 2;
      const selectedDrugs = randomPick(COMMON_DRUGS, medCount);
      const medications: MedicationRecord[] = selectedDrugs.map(drug => ({
        medicationId: generateId('MED'),
        drugName: drug.name,
        dosage: drug.dosage,
        frequency: drug.frequency,
        route: '口服',
        startDate: randomDate(14),
        status: Math.random() > 0.2 ? '在用' : (Math.random() > 0.5 ? '已停' : '暂停')
      }));

      // 创建患者记录
      const patient: EMREntry = {
        patientId: generateId('PT'),
        patientName: name,
        gender,
        age,
        bedNumber,
        department: DEPARTMENTS[Math.floor(Math.random() * DEPARTMENTS.length)],
        admissionDate: randomDate(30),
        diagnoses,
        labResults,
        medications,
        allergies: Math.random() > 0.7 ? ['青霉素', '头孢类'] : undefined
      };

      patients.push(patient);
    }

    this.patients = patients;
    this.rebuildIndices(); // 重建索引
    return patients;
  }

  /**
   * 按姓名搜索患者（使用索引）
   */
  findPatientByName(name: string): EMREntry | undefined {
    const patients = this.nameIndex.get(name);
    return patients ? patients[0] : undefined;
  }

  /**
   * 按床位号搜索患者（使用索引）
   */
  findPatientByBed(bedNumber: string): EMREntry | undefined {
    return this.bedIndex.get(bedNumber);
  }

  /**
   * 获取患者诊断列表
   */
  getPatientDiagnoses(patientId: string): Diagnosis[] {
    const patient = this.patients.find(p => p.patientId === patientId);
    return patient?.diagnoses || [];
  }

  /**
   * 获取患者检验结果
   */
  getPatientLabResults(patientId: string): LabResult[] {
    const patient = this.patients.find(p => p.patientId === patientId);
    return patient?.labResults || [];
  }

  /**
   * 获取患者用药记录
   */
  getPatientMedications(patientId: string): MedicationRecord[] {
    const patient = this.patients.find(p => p.patientId === patientId);
    return patient?.medications || [];
  }

  /**
   * 获取所有患者
   */
  getAllPatients(): EMREntry[] {
    return [...this.patients];
  }

  /**
   * 获取异常检验结果
   */
  getAbnormalLabResults(patientId: string): LabResult[] {
    const patient = this.patients.find(p => p.patientId === patientId);
    return patient?.labResults.filter(lab => lab.isAbnormal) || [];
  }

  /**
   * 获取当前在用药物
   */
  getActiveMedications(patientId: string): MedicationRecord[] {
    const patient = this.patients.find(p => p.patientId === patientId);
    return patient?.medications.filter(med => med.status === '在用') || [];
  }

  /**
   * 性能基准测试：批量查询100条记录
   * @returns 耗时（毫秒）
   */
  benchmarkQuery(count: number = 100): number {
    const start = Date.now();
    for (let i = 0; i < count; i++) {
      // 模拟随机查询
      const bed = String((i % 10) + 1);
      const patients = this.nameIndex.get(this.patients[i % this.patients.length]?.patientName || '');
      this.bedIndex.get(bed);
      if (patients) patients[0];
    }
    return Date.now() - start;
  }
}

/**
 * 创建模拟EMR数据
 */
export function createMockEMRData(patientCount: number = 10): MockEMRData {
  const simulator = new EMRSimulator();
  const patients = simulator.generateMockPatients(patientCount);

  return {
    patients,
    generatedAt: new Date().toISOString(),
    version: '1.0.0'
  };
}

/**
 * 保存模拟EMR数据到JSON文件
 */
export function saveMockEMRData(outputPath: string, patientCount: number = 10): void {
  const data = createMockEMRData(patientCount);
  const fs = require('fs');
  fs.writeFileSync(outputPath, JSON.stringify(data, null, 2), 'utf-8');
}

// 导出类
export default EMRSimulator;
