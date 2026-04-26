/**
 * 数据验证工具
 * 为各模块添加输入验证和边界情况处理
 */
import type { HandoverEntry, ShiftRecord, BedAssignment } from '../types/shift-record.js';
import type { EMREntry } from '../types/emr-entry.js';
import type { GapItem } from '../types/gap-item.js';

/**
 * 验证床位号格式
 * 支持格式：3、5-7、5到7
 */
export function validateBedNumberFormat(bed: string): { valid: boolean; error?: string } {
  if (!bed || typeof bed !== 'string') {
    return { valid: false, error: '床位号不能为空' };
  }

  const trimmed = bed.trim();

  if (trimmed === '') {
    return { valid: false, error: '床位号不能为空字符串' };
  }

  // 单一床位号：纯数字
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    if (num <= 0 || num > 999) {
      return { valid: false, error: '床位号必须在1-999之间' };
    }
    return { valid: true };
  }

  // 床位号范围：3-7 或 3到7
  const rangePattern = /^(\d+)[-到](\d+)$/;
  const match = trimmed.match(rangePattern);
  if (match) {
    const start = parseInt(match[1], 10);
    const end = parseInt(match[2], 10);
    if (start <= 0 || start > 999 || end <= 0 || end > 999) {
      return { valid: false, error: '床位号必须在1-999之间' };
    }
    if (start >= end) {
      return { valid: false, error: '床位号范围起始值必须小于结束值' };
    }
    return { valid: true };
  }

  return { valid: false, error: '床位号格式不正确，支持：3、3-7、3到7' };
}

/**
 * 验证患者姓名格式
 */
export function validatePatientName(name: string): { valid: boolean; error?: string } {
  if (!name || typeof name !== 'string') {
    return { valid: false, error: '患者姓名不能为空' };
  }

  const trimmed = name.trim();

  if (trimmed === '') {
    return { valid: false, error: '患者姓名不能为空字符串' };
  }

  // 中文姓名：2-4个汉字
  const chinesePattern = /^[\u4e00-\u9fa5]{2,4}$/;
  if (chinesePattern.test(trimmed)) {
    return { valid: true };
  }

  // 带称呼的姓名：王女士、张大爷等
  const withTitlePattern = /^[\u4e00-\u9fa5]{2,4}(女士|先生|大爷|大妈|叔|伯|姨|娘|爷|小朋友|小孩)$/;
  if (withTitlePattern.test(trimmed)) {
    return { valid: true };
  }

  // 英文名或特殊格式（允许但需验证长度）
  if (trimmed.length >= 2 && trimmed.length <= 50) {
    return { valid: true };
  }

  return { valid: false, error: '患者姓名格式不正确（2-4个汉字或2-50个字符）' };
}

/**
 * 验证床位分配信息
 */
export function validateBedAssignment(bed: BedAssignment): { valid: boolean; error?: string } {
  if (!bed) {
    return { valid: false, error: '床位分配信息不能为空' };
  }

  const bedResult = validateBedNumberFormat(bed.bedNumber);
  if (!bedResult.valid) {
    return { valid: false, error: `床位分配: ${bedResult.error}` };
  }

  return { valid: true };
}

/**
 * 验证交班条目
 */
export function validateHandoverEntry(entry: HandoverEntry): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // 床位号可选，但如果有就必须格式正确
  if (entry.bedNumber) {
    const bedResult = validateBedNumberFormat(entry.bedNumber);
    if (!bedResult.valid) {
      errors.push(`床位号: ${bedResult.error}`);
    }
  }

  // 患者姓名可选，但如果有就必须格式正确
  if (entry.patientName) {
    const nameResult = validatePatientName(entry.patientName);
    if (!nameResult.valid) {
      errors.push(`患者姓名: ${nameResult.error}`);
    }
  }

  // 数组字段不能包含空字符串
  if (entry.diagnosis) {
    const emptyDiag = entry.diagnosis.filter(d => !d || d.trim() === '');
    if (emptyDiag.length > 0) {
      errors.push('诊断列表包含空值');
    }
  }

  if (entry.concernItems) {
    const emptyConcern = entry.concernItems.filter(c => !c || c.trim() === '');
    if (emptyConcern.length > 0) {
      errors.push('关注事项列表包含空值');
    }
  }

  if (entry.todoItems) {
    const emptyTodo = entry.todoItems.filter(t => !t || t.trim() === '');
    if (emptyTodo.length > 0) {
      errors.push('待办事项列表包含空值');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 验证交班记录完整性
 */
export function validateShiftRecord(record: ShiftRecord): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!record) {
    return { valid: false, errors: ['交班记录不能为空'] };
  }

  // recordId 不能为空
  if (!record.recordId || record.recordId.trim() === '') {
    errors.push('记录ID不能为空');
  }

  // shiftType 必须是有效值
  const validShiftTypes = ['白班', '夜班', '通班'];
  if (!record.shiftType || !validShiftTypes.includes(record.shiftType)) {
    errors.push(`班次类型无效，必须是: ${validShiftTypes.join(', ')}`);
  }

  // shiftDate 必须是有效日期格式
  if (!record.shiftDate || !/^\d{4}-\d{2}-\d{2}$/.test(record.shiftDate)) {
    errors.push('日期格式无效，必须是 YYYY-MM-DD');
  } else {
    const date = new Date(record.shiftDate);
    if (isNaN(date.getTime())) {
      errors.push('日期格式无效');
    }
  }

  // department 不能为空
  if (!record.department || record.department.trim() === '') {
    errors.push('科室不能为空');
  }

  // entries 必须是数组且至少有一条记录
  if (!record.entries || !Array.isArray(record.entries)) {
    errors.push('交班条目列表无效或为空');
  } else if (record.entries.length === 0) {
    errors.push('交班条目列表不能为空');
  } else {
    // 验证每条条目
    for (let i = 0; i < record.entries.length; i++) {
      const entryResult = validateHandoverEntry(record.entries[i]);
      if (!entryResult.valid) {
        errors.push(`条目 ${i + 1}: ${entryResult.errors.join(', ')}`);
      }
    }
  }

  // createdAt 必须是有效时间戳
  if (!record.createdAt) {
    errors.push('创建时间不能为空');
  } else {
    const createdDate = new Date(record.createdAt);
    if (isNaN(createdDate.getTime())) {
      errors.push('创建时间格式无效');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 验证EMR记录
 */
export function validateEMREntry(entry: EMREntry): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!entry) {
    return { valid: false, errors: ['EMR记录不能为空'] };
  }

  if (!entry.patientId || entry.patientId.trim() === '') {
    errors.push('患者ID不能为空');
  }

  if (!entry.patientName || entry.patientName.trim() === '') {
    errors.push('患者姓名不能为空');
  }

  const bedResult = validateBedNumberFormat(entry.bedNumber);
  if (!bedResult.valid) {
    errors.push(`床位号: ${bedResult.error}`);
  }

  if (!entry.department || entry.department.trim() === '') {
    errors.push('科室不能为空');
  }

  if (!entry.admissionDate) {
    errors.push('入院日期不能为空');
  }

  // diagnoses 必须是数组
  if (entry.diagnoses && !Array.isArray(entry.diagnoses)) {
    errors.push('诊断列表格式无效');
  }

  // labResults 必须是数组
  if (entry.labResults && !Array.isArray(entry.labResults)) {
    errors.push('检验结果列表格式无效');
  }

  // medications 必须是数组
  if (entry.medications && !Array.isArray(entry.medications)) {
    errors.push('用药记录列表格式无效');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 验证缺口项
 */
export function validateGapItem(gap: GapItem): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!gap) {
    return { valid: false, errors: ['缺口项不能为空'] };
  }

  if (!gap.gapId || gap.gapId.trim() === '') {
    errors.push('缺口ID不能为空');
  }

  const validCategories = ['诊断缺失', '用药缺失', '检验异常未提', '用药不符', '关注项遗漏', '待办未记录', '数据不一致'];
  if (!gap.gapCategory || !validCategories.includes(gap.gapCategory)) {
    errors.push(`缺口类别无效，必须是: ${validCategories.join(', ')}`);
  }

  const validSeverities = ['高危', '中危', '低危'];
  if (!gap.gapSeverity || !validSeverities.includes(gap.gapSeverity)) {
    errors.push(`严重程度无效，必须是: ${validSeverities.join(', ')}`);
  }

  if (!gap.bedNumber || gap.bedNumber.trim() === '') {
    errors.push('床位号不能为空');
  }

  if (!gap.description || gap.description.trim() === '') {
    errors.push('缺口描述不能为空');
  }

  if (!gap.detectedAt) {
    errors.push('检测时间不能为空');
  } else {
    const detectedDate = new Date(gap.detectedAt);
    if (isNaN(detectedDate.getTime())) {
      errors.push('检测时间格式无效');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 验证字符串数组（用于处理空值或无效项）
 */
export function sanitizeStringArray(arr: string[] | undefined): string[] {
  if (!arr || !Array.isArray(arr)) {
    return [];
  }
  return arr.filter(item => item && typeof item === 'string' && item.trim() !== '');
}

/**
 * 验证数字范围
 */
export function validateNumberRange(value: number, min: number, max: number, fieldName: string): { valid: boolean; error?: string } {
  if (typeof value !== 'number' || isNaN(value)) {
    return { valid: false, error: `${fieldName}必须是有效数字` };
  }
  if (value < min || value > max) {
    return { valid: false, error: `${fieldName}必须在${min}-${max}之间` };
  }
  return { valid: true };
}

/**
 * 安全获取床位号（带默认值）
 */
export function safeGetBedNumber(entry: HandoverEntry): string {
  if (entry.bedNumber && validateBedNumberFormat(entry.bedNumber).valid) {
    return entry.bedNumber;
  }
  return '未知';
}

/**
 * 安全获取患者姓名（带默认值）
 */
export function safeGetPatientName(entry: HandoverEntry): string {
  if (entry.patientName && validatePatientName(entry.patientName).valid) {
    return entry.patientName;
  }
  return '未知';
}
