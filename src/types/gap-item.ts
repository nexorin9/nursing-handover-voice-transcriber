/**
 * 信息缺口相关类型定义
 */

/**
 * 缺口严重程度
 */
export type GapSeverity = '高危' | '中危' | '低危';

/**
 * 缺口类别
 */
export type GapCategory =
  | '诊断缺失'      // 口头提到但EMR无记录
  | '用药缺失'      // 口头用药但EMR无记录
  | '检验异常未提'  // EMR有异常检验但口头未提
  | '用药不符'      // 口头用药与EMR记录不符
  | '关注项遗漏'    // 异常情况未口头交班
  | '待办未记录'    // 口头待办但未记录
  | '数据不一致' ; // 口头与EMR数据存在不一致

/**
 * 单个缺口项
 */
export interface GapItem {
  gapId: string;                    // 缺口ID
  gapCategory: GapCategory;        // 缺口类别
  gapSeverity: GapSeverity;        // 严重程度
  bedNumber: string;                // 床位号
  patientName?: string;             // 患者姓名
  description: string;              // 缺口描述
  verbalMention?: string;           // 口头提到的内容
  emrRecord?: string;               // EMR记录的内容
  discrepancyDetail?: string;       // 差异详情
  suggestedAction?: string;         // 建议处理措施
  detectedAt: string;                // 检测时间 ISO8601
}

/**
 * 缺口检测结果
 */
export interface GapDetectionResult {
  recordId: string;                 // 对应的交班记录ID
  totalGaps: number;               // 总缺口数
  highSeverityGaps: number;         // 高危缺口数
  gaps: GapItem[];                  // 缺口列表
  summary: string;                  // 检测摘要
}
