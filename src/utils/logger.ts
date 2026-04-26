/**
 * 基础日志工具
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface Logger {
  debug(message: string, ...meta: unknown[]): void;
  info(message: string, ...meta: unknown[]): void;
  warn(message: string, ...meta: unknown[]): void;
  error(message: string, ...meta: unknown[]): void;
}

class ConsoleLogger implements Logger {
  private level: LogLevel = 'info';
  private readonly levelPriority: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3
  };

  constructor(defaultLevel: LogLevel = 'info') {
    this.level = defaultLevel;
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  private shouldLog(level: LogLevel): boolean {
    return this.levelPriority[level] >= this.levelPriority[this.level];
  }

  private formatMessage(level: LogLevel, message: string): string {
    const timestamp = new Date().toISOString();
    return `[${timestamp}] [${level.toUpperCase()}] ${message}`;
  }

  debug(message: string, ...meta: unknown[]): void {
    if (this.shouldLog('debug')) {
      console.debug(this.formatMessage('debug', message), ...meta);
    }
  }

  info(message: string, ...meta: unknown[]): void {
    if (this.shouldLog('info')) {
      console.info(this.formatMessage('info', message), ...meta);
    }
  }

  warn(message: string, ...meta: unknown[]): void {
    if (this.shouldLog('warn')) {
      console.warn(this.formatMessage('warn', message), ...meta);
    }
  }

  error(message: string, ...meta: unknown[]): void {
    if (this.shouldLog('error')) {
      console.error(this.formatMessage('error', message), ...meta);
    }
  }
}

// 创建默认导出实例
export const logger = new ConsoleLogger(process.env.LOG_LEVEL as LogLevel || 'info');

export function createLogger(name: string, level?: LogLevel): Logger {
  const log = new ConsoleLogger(level);
  return {
    debug: (msg: string, ...meta: unknown[]) => log.debug(`[${name}] ${msg}`, ...meta),
    info: (msg: string, ...meta: unknown[]) => log.info(`[${name}] ${msg}`, ...meta),
    warn: (msg: string, ...meta: unknown[]) => log.warn(`[${name}] ${msg}`, ...meta),
    error: (msg: string, ...meta: unknown[]) => log.error(`[${name}] ${msg}`, ...meta)
  };
}

// ==================== 调试工具扩展 ====================

import type { ShiftRecord, HandoverEntry } from '../types/shift-record.js';
import type { GapItem } from '../types/gap-item.js';
import type { BatchLinkResult, LinkResult } from '../types/emr-linker.js';

/**
 * 处理阶段枚举
 */
export type PipelineStage =
  | 'TRANSCRIBE'
  | 'NLP_EXTRACT'
  | 'EMR_LINK'
  | 'GAP_DETECT'
  | 'BUILD_RECORD';

/**
 * 阶段日志记录
 */
export interface StageLogEntry {
  stage: PipelineStage;
  input: string;
  output: unknown;
  duration: number; // 毫秒
  timestamp: string;
}

/**
 * 调试报告结构
 */
export interface DebugReport {
  generatedAt: string;
  totalStages: number;
  totalDuration: number;
  stages: StageLogEntry[];
  extractionDetails: ExtractionDebugDetail[];
  linkResults: LinkResult[];
  gaps: GapItem[];
}

/**
 * 提取详情调试信息
 */
export interface ExtractionDebugDetail {
  entry: HandoverEntry;
  bedFound: boolean;
  patientFound: boolean;
  diagnosisFound: string[];
  concernsFound: string[];
  todosFound: string[];
}

/**
 * 记录当前正在处理的阶段（用于嵌套调用追踪）
 */
const currentStages: PipelineStage[] = [];

/**
 * 获取当前时间ISO字符串
 */
function getTimestamp(): string {
  return new Date().toISOString();
}

/**
 * 日志记录管道阶段
 */
export function logPipelineStage(
  stage: PipelineStage,
  input: string,
  output: unknown
): void {
  currentStages.push(stage);
  const log = createLogger('PIPELINE');
  log.debug(`[${stage}] 输入长度: ${input.length} 字符, 输出类型: ${typeof output}`);
}

/**
 * 记录NLP提取详情
 */
export function logExtractionDetails(entries: HandoverEntry[]): ExtractionDebugDetail[] {
  const log = createLogger('DEBUG');
  const details: ExtractionDebugDetail[] = [];

  for (const entry of entries) {
    const detail: ExtractionDebugDetail = {
      entry,
      bedFound: !!entry.bedNumber,
      patientFound: !!entry.patientName,
      diagnosisFound: entry.diagnosis || [],
      concernsFound: entry.concernItems || [],
      todosFound: entry.todoItems || []
    };
    details.push(detail);

    log.debug(`床位: ${entry.bedNumber || '-'}, 患者: ${entry.patientName || '-'}`);
    log.debug(`  诊断: [${(entry.diagnosis || []).join(', ')}]`);
    log.debug(`  关注: [${(entry.concernItems || []).join(', ')}]`);
    log.debug(`  待办: [${(entry.todoItems || []).join(', ')}]`);
  }

  return details;
}

/**
 * 记录EMR联动结果
 */
export function logLinkResults(results: BatchLinkResult): void {
  const log = createLogger('DEBUG');

  log.debug(`EMR联动匹配: ${results.matched}/${results.total} 成功`);
  for (const result of results.results) {
    const status = result.isMatched ? '✓' : '✗';
    log.debug(
      `${status} 床位 ${result.entry.bedNumber || '-'} / 患者 ${result.entry.patientName || '-'}: ` +
      `策略=${result.matchStrategy}, 置信度=${result.confidence.score}%`
    );
  }
}

/**
 * 生成调试报告
 */
export function generateDebugReport(
  records: ShiftRecord[],
  linkResults: BatchLinkResult[],
  gaps: GapItem[],
  stageLogs: StageLogEntry[]
): DebugReport {
  return {
    generatedAt: getTimestamp(),
    totalStages: stageLogs.length,
    totalDuration: stageLogs.reduce((sum, s) => sum + s.duration, 0),
    stages: stageLogs,
    extractionDetails: [],  // 会在下方填充
    linkResults: linkResults.flatMap(r => r.results),
    gaps
  };
}

/**
 * 导出调试报告为文本
 */
export function debugReportToText(report: DebugReport): string {
  const lines: string[] = [];

  lines.push('═'.repeat(60));
  lines.push('调试报告');
  lines.push('═'.repeat(60));
  lines.push(`生成时间: ${report.generatedAt}`);
  lines.push(`总阶段数: ${report.totalStages}`);
  lines.push(`总耗时: ${report.totalDuration}ms`);
  lines.push('─'.repeat(60));

  lines.push('\n【处理阶段】');
  for (const stage of report.stages) {
    lines.push(`  ${stage.stage}: ${stage.duration}ms`);
  }

  lines.push('\n【EMR联动结果】');
  for (const result of report.linkResults) {
    lines.push(
      `  ${result.isMatched ? '✓' : '✗'} 床位 ${result.entry.bedNumber || '-'}: ` +
      `${result.matchStrategy} (${result.confidence.score}%)`
    );
  }

  lines.push('\n【缺口检测】');
  if (report.gaps.length === 0) {
    lines.push('  未检测到缺口');
  } else {
    for (const gap of report.gaps) {
      lines.push(
      `  [${gap.gapSeverity}] 床位 ${gap.bedNumber || '-'}: ${gap.description}`
      );
    }
  }

  lines.push('\n' + '═'.repeat(60));

  return lines.join('\n');
}

/**
 * 将调试报告保存到文件
 */
export function saveDebugReport(
  report: DebugReport,
  outputPath: string,
  format: 'json' | 'text' = 'text'
): void {
  const fs = require('fs');
  const content = format === 'json'
    ? JSON.stringify(report, null, 2)
    : debugReportToText(report);
  fs.writeFileSync(outputPath, content, 'utf-8');
}
