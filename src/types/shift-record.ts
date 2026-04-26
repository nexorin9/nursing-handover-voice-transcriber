/**
 * 交班记录相关类型定义
 */

/**
 * 床位分配信息
 */
export interface BedAssignment {
  bedNumber: string;        // 床位号，如 "3"、"5-7"
  wardName?: string;        // 病区名称
  roomNumber?: string;     // 病房号
}

/**
 * 患者基本信息
 */
export interface PatientInfo {
  patientId?: string;      // 患者ID（可选，模拟数据可能没有）
  name: string;            // 姓名
  age?: number;            // 年龄
  gender?: '男' | '女';   // 性别
  bedAssignment: BedAssignment;  // 床位分配
}

/**
 * 口头交班条目（单一条目）
 */
export interface HandoverEntry {
  bedNumber?: string;                    // 床位号
  patientName?: string;                 // 患者姓名（口头提到）
  diagnosis?: string[];                // 提到的诊断
  concernItems?: string[];             // 关注事项（发热/血压高/血糖异常等）
  todoItems?: string[];                 // 待办事项
  rawText?: string;                     // 原始文本
  transcribeTime?: string;              // 转写时间
}

/**
 * 完整交班记录
 */
export interface ShiftRecord {
  recordId: string;                    // 记录唯一ID
  shiftType: '白班' | '夜班' | '通班';  // 班次类型
  shiftDate: string;                    // 日期 YYYY-MM-DD
  department: string;                   // 科室
  recorder?: string;                   // 记录人
  entries: HandoverEntry[];            // 交班条目列表
  summary?: string;                     // 交班总结
  createdAt: string;                    // 创建时间 ISO8601
}

/**
 * 语音转写结果
 */
export interface TranscriptionResult {
  text: string;                        // 转写文本
  confidence: number;                  // 置信度 0-1
  duration?: number;                   // 音频时长（秒）
  timestamp: string;                   // 时间戳
}
