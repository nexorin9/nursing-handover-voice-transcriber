/**
 * 电子病历(EMR)相关类型定义
 */

/**
 * 诊断记录
 */
export interface Diagnosis {
  diagnosisId: string;
  diagnosisName: string;           // 诊断名称
  diagnosisCode?: string;          // 诊断编码（如ICD-10）
  diagnosisDate: string;           // 诊断日期 YYYY-MM-DD
  diagnosisType: '主诊断' | '副诊断' | '疑诊' | '待排';
  severity?: '轻' | '中' | '重';  // 严重程度
}

/**
 * 检验结果
 */
export interface LabResult {
  testId: string;
  testName: string;               // 检验项目名称
  testValue: string | number;      // 检验值
  unit?: string;                   // 单位
  referenceRange?: string;        // 参考范围
  isAbnormal?: boolean;           // 是否异常
  abnormalFlag?: '↑' | '↓' | '↑↑' | '↓↓' | '↑*';  // 异常标志
  testDate: string;                // 检验日期 YYYY-MM-DD
}

/**
 * 用药记录
 */
export interface MedicationRecord {
  medicationId: string;
  drugName: string;               // 药品名称
  dosage?: string;                // 剂量
  frequency?: string;             // 频次（如 q8h、bid）
  route?: string;                  // 给药途径
  startDate: string;               // 开始日期
  endDate?: string;                // 结束日期
  status: '在用' | '已停' | '暂停';
}

/**
 * EMR患者记录
 */
export interface EMREntry {
  patientId: string;               // 患者ID
  patientName: string;             // 姓名
  gender?: '男' | '女';            // 性别
  age?: number;                    // 年龄
  bedNumber: string;               // 床位号
  department: string;              // 科室
  admissionDate: string;           // 入院日期
  diagnoses: Diagnosis[];          // 诊断列表
  labResults: LabResult[];         // 检验结果
  medications: MedicationRecord[]; // 用药记录
  allergies?: string[];            // 过敏史
  notes?: string;                  // 备注
}

/**
 * 模拟EMR数据接口
 */
export interface MockEMRData {
  patients: EMREntry[];
  generatedAt: string;
  version: string;
}
