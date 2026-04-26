/**
 * 统一导出所有类型
 */

// 交班记录相关类型
export type {
  BedAssignment,
  PatientInfo,
  HandoverEntry,
  ShiftRecord,
  TranscriptionResult
} from './shift-record.js';

// EMR相关类型
export type {
  Diagnosis,
  LabResult,
  MedicationRecord,
  EMREntry,
  MockEMRData
} from './emr-entry.js';

// 缺口检测相关类型
export type {
  GapSeverity,
  GapCategory,
  GapItem,
  GapDetectionResult
} from './gap-item.js';

// EMR联动相关类型
export type {
  LinkResult,
  MatchConfidence,
  MatchStrategy,
  BatchLinkResult
} from './emr-linker.js';

// 模块间共用类型
export type { Logger, LogLevel } from './common.js';
