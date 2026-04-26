/**
 * 结构化记录构建器
 * 将语音转写+NLP提取+EMR联动+缺口检测串联成完整流程
 */
import type { ShiftRecord, HandoverEntry, TranscriptionResult } from '../types/index.js';
import type { GapDetectionResult } from '../types/gap-item.js';
import type { BatchLinkResult } from '../types/emr-linker.js';
import type { EMRSimulator } from '../data/emr-simulator.js';

import { VoiceTranscriber } from './voice-transcriber.js';
import { NLPExtractor } from './nlp-extractor.js';
import { EMRLinker } from './emr-linker.js';
import { GapDetector } from './gap-detector.js';

/**
 * 构建器配置选项
 */
export interface ShiftRecordBuilderOptions {
  /** 班次类型 */
  shiftType?: '白班' | '夜班' | '通班';
  /** 科室 */
  department?: string;
  /** 记录人 */
  recorder?: string;
  /** 日期（默认今天） */
  shiftDate?: string;
}

/**
 * 构建结果
 */
export interface BuildResult {
  record: ShiftRecord;
  linkResults: BatchLinkResult;
  gapDetection: GapDetectionResult;
}

/**
 * 性能监控器
 */
export interface PerformanceMetrics {
  totalRecords: number;
  totalEntries: number;
  totalGaps: number;
  highSeverityGaps: number;
  processingTimeMs: number;
  averageTimeMs: number;
  throughput: number; // records per second
}

/**
 * 处理选项
 */
export interface ProcessOptions {
  /** 超时毫秒（默认30000ms） */
  timeoutMs?: number;
  /** 最大并发数（默认5） */
  concurrency?: number;
  /** 是否启用性能监控 */
  enableMetrics?: boolean;
}

/**
 * 批量构建结果
 */
export interface BatchBuildResult {
  totalRecords: number;
  totalEntries: number;
  results: BuildResult[];
}

/**
 * ShiftRecordBuilder 类
 * 串联语音转写、NLP提取、EMR联动、缺口检测的完整流程
 */
export class ShiftRecordBuilder {
  private voiceTranscriber: VoiceTranscriber;
  private nlpExtractor: NLPExtractor;
  private emrLinker: EMRLinker;
  private gapDetector: GapDetector;
  private defaultShiftType: '白班' | '夜班' | '通班';
  private defaultDepartment: string;
  private defaultRecorder: string;

  constructor(options?: ShiftRecordBuilderOptions) {
    this.voiceTranscriber = new VoiceTranscriber();
    this.nlpExtractor = new NLPExtractor();
    this.emrLinker = new EMRLinker();
    this.gapDetector = new GapDetector();

    this.defaultShiftType = options?.shiftType || '白班';
    this.defaultDepartment = options?.department || '内科';
    this.defaultRecorder = options?.recorder || '系统自动生成';
  }

  /**
   * 生成唯一记录ID
   */
  private generateRecordId(): string {
    return `SHIFT-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
  }

  /**
   * 获取当前日期字符串
   */
  private getCurrentDate(): string {
    return new Date().toISOString().split('T')[0];
  }

  /**
   * 从文本构建完整交班记录
   * @param text 交班文本
   * @param emrSimulator EMR模拟器实例
   * @param options 可选配置
   */
  async buildFromText(
    text: string,
    emrSimulator: EMRSimulator,
    options?: ShiftRecordBuilderOptions
  ): Promise<BuildResult> {
    // 1. 语音转写（文本直接转写，Mock模式）
    const transcription = await this.voiceTranscriber.transcribeFromText(text);

    // 2. NLP槽位提取
    const entries = this.nlpExtractor.extractAll(text);

    // 3. EMR联动匹配
    const linkResults = this.emrLinker.linkAll(entries, emrSimulator);

    // 4. 缺口检测
    const gapDetection = this.gapDetector.detectAllGaps(entries, linkResults);

    // 5. 构建完整交班记录
    const record: ShiftRecord = {
      recordId: this.generateRecordId(),
      shiftType: options?.shiftType || this.defaultShiftType,
      shiftDate: options?.shiftDate || this.getCurrentDate(),
      department: options?.department || this.defaultDepartment,
      recorder: options?.recorder || this.defaultRecorder,
      entries: entries,
      createdAt: new Date().toISOString()
    };

    return {
      record,
      linkResults,
      gapDetection
    };
  }

  /**
   * 从音频文件构建交班记录
   * @param audioPath 音频文件路径
   * @param emrSimulator EMR模拟器实例
   * @param options 可选配置
   */
  async buildFromAudio(
    audioPath: string,
    emrSimulator: EMRSimulator,
    options?: ShiftRecordBuilderOptions
  ): Promise<BuildResult> {
    // 1. 从音频文件转写
    const transcription = await this.voiceTranscriber.loadAudioFile(audioPath);

    // 2. NLP槽位提取（使用转写结果）
    const entries = this.nlpExtractor.extractAll(transcription.text);

    // 3. EMR联动匹配
    const linkResults = this.emrLinker.linkAll(entries, emrSimulator);

    // 4. 缺口检测
    const gapDetection = this.gapDetector.detectAllGaps(entries, linkResults);

    // 5. 构建完整交班记录
    const record: ShiftRecord = {
      recordId: this.generateRecordId(),
      shiftType: options?.shiftType || this.defaultShiftType,
      shiftDate: options?.shiftDate || this.getCurrentDate(),
      department: options?.department || this.defaultDepartment,
      recorder: options?.recorder || this.defaultRecorder,
      entries: entries,
      createdAt: new Date().toISOString()
    };

    return {
      record,
      linkResults,
      gapDetection
    };
  }

  /**
   * 批量构建多条交班记录
   * @param inputs 文本或音频路径数组
   * @param emrSimulator EMR模拟器实例
   * @param options 可选配置
   */
  async buildBatch(
    inputs: string[],
    emrSimulator: EMRSimulator,
    options?: ShiftRecordBuilderOptions
  ): Promise<BatchBuildResult> {
    const results: BuildResult[] = [];
    let totalEntries = 0;

    for (const input of inputs) {
      // 判断是音频文件还是文本
      const isAudio = /\.(wav|mp3|m4a|flac|ogg)$/i.test(input);

      let result: BuildResult;
      if (isAudio) {
        result = await this.buildFromAudio(input, emrSimulator, options);
      } else {
        result = await this.buildFromText(input, emrSimulator, options);
      }

      results.push(result);
      totalEntries += result.record.entries.length;
    }

    return {
      totalRecords: results.length,
      totalEntries,
      results
    };
  }

  /**
   * 带超时的单条记录构建
   * @param text 交班文本
   * @param emrSimulator EMR模拟器实例
   * @param options 可选配置
   * @param timeoutMs 超时毫秒（默认30000ms）
   */
  async buildFromTextWithTimeout(
    text: string,
    emrSimulator: EMRSimulator,
    options?: ShiftRecordBuilderOptions,
    timeoutMs: number = 30000
  ): Promise<BuildResult> {
    return new Promise(async (resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`处理超时（${timeoutMs}ms），可能是输入文本过大`));
      }, timeoutMs);

      try {
        const result = await this.buildFromText(text, emrSimulator, options);
        clearTimeout(timeoutId);
        resolve(result);
      } catch (error) {
        clearTimeout(timeoutId);
        reject(error);
      }
    });
  }

  /**
   * 带性能监控的批量处理
   * @param inputs 输入数组
   * @param emrSimulator EMR模拟器实例
   * @param options 可选配置
   * @param processOptions 处理选项
   */
  async buildBatchWithMetrics(
    inputs: string[],
    emrSimulator: EMRSimulator,
    options?: ShiftRecordBuilderOptions,
    processOptions: ProcessOptions = {}
  ): Promise<{ results: BatchBuildResult; metrics: PerformanceMetrics }> {
    const {
      timeoutMs = 30000,
      concurrency = 5,
      enableMetrics = true
    } = processOptions;

    const startTime = Date.now();
    const results: BuildResult[] = [];
    let totalEntries = 0;
    let totalGaps = 0;
    let highSeverityGaps = 0;

    // 分批处理，控制并发
    for (let i = 0; i < inputs.length; i += concurrency) {
      const batch = inputs.slice(i, i + concurrency);
      const batchPromises = batch.map(input => {
        const isAudio = /\.(wav|mp3|m4a|flac|ogg)$/i.test(input);
        return isAudio
          ? this.buildFromAudio(input, emrSimulator, options)
          : this.buildFromTextWithTimeout(input, emrSimulator, options, timeoutMs);
      });

      try {
        const batchResults = await Promise.allSettled(batchPromises);
        for (const batchResult of batchResults) {
          if (batchResult.status === 'fulfilled') {
            const result = batchResult.value;
            results.push(result);
            totalEntries += result.record.entries.length;
            totalGaps += result.gapDetection.totalGaps;
            highSeverityGaps += result.gapDetection.highSeverityGaps;
          } else {
            // 处理失败，记录错误但继续
            console.warn(`⚠️  单条处理失败: ${batchResult.reason?.message || batchResult.reason}`);
          }
        }
      } catch (error) {
        console.warn(`⚠️  批次处理异常: ${error}`);
      }
    }

    const endTime = Date.now();
    const processingTimeMs = endTime - startTime;
    const totalRecords = results.length;
    const averageTimeMs = totalRecords > 0 ? processingTimeMs / totalRecords : 0;
    const throughput = processingTimeMs > 0 ? (totalRecords / processingTimeMs) * 1000 : 0;

    return {
      results: {
        totalRecords,
        totalEntries,
        results
      },
      metrics: {
        totalRecords,
        totalEntries,
        totalGaps,
        highSeverityGaps,
        processingTimeMs,
        averageTimeMs,
        throughput
      }
    };
  }

  /**
   * 输出JSON格式
   * @param record 交班记录
   */
  toJSON(record: ShiftRecord): string {
    return JSON.stringify(record, null, 2);
  }

  /**
   * 输出结构化文本格式（人类可读）
   * @param record 交班记录
   */
  toStructuredText(record: ShiftRecord): string {
    const lines: string[] = [];

    lines.push('═'.repeat(50));
    lines.push(`护理交班记录`);
    lines.push('═'.repeat(50));
    lines.push(`记录ID: ${record.recordId}`);
    lines.push(`班次: ${record.shiftType}`);
    lines.push(`日期: ${record.shiftDate}`);
    lines.push(`科室: ${record.department}`);
    lines.push(`记录人: ${record.recorder}`);
    lines.push(`生成时间: ${record.createdAt}`);
    lines.push('─'.repeat(50));
    lines.push(`交班条目数: ${record.entries.length}`);
    lines.push('');

    for (let i = 0; i < record.entries.length; i++) {
      const entry = record.entries[i];
      lines.push(`【条目 ${i + 1}】`);

      if (entry.bedNumber) {
        lines.push(`  床位: ${entry.bedNumber}`);
      }
      if (entry.patientName) {
        lines.push(`  患者: ${entry.patientName}`);
      }
      if (entry.diagnosis && entry.diagnosis.length > 0) {
        lines.push(`  诊断: ${entry.diagnosis.join('、')}`);
      }
      if (entry.concernItems && entry.concernItems.length > 0) {
        lines.push(`  关注: ${entry.concernItems.join('、')}`);
      }
      if (entry.todoItems && entry.todoItems.length > 0) {
        lines.push(`  待办: ${entry.todoItems.join('、')}`);
      }
      lines.push('');
    }

    lines.push('═'.repeat(50));

    return lines.join('\n');
  }

  /**
   * 输出缺口检测报告文本
   * @param gapDetection 缺口检测结果
   */
  static gapDetectionToText(gapDetection: GapDetectionResult): string {
    const lines: string[] = [];

    lines.push('═'.repeat(50));
    lines.push(`信息缺口检测报告`);
    lines.push('═'.repeat(50));
    lines.push(`记录ID: ${gapDetection.recordId}`);
    lines.push(`总缺口数: ${gapDetection.totalGaps}`);
    lines.push(`高危缺口: ${gapDetection.highSeverityGaps}`);
    lines.push(`摘要: ${gapDetection.summary}`);
    lines.push('─'.repeat(50));

    if (gapDetection.gaps.length === 0) {
      lines.push('未检测到信息缺口');
    } else {
      for (let i = 0; i < gapDetection.gaps.length; i++) {
        const gap = gapDetection.gaps[i];
        lines.push(`\n【缺口 ${i + 1}】`);
        lines.push(`  类别: ${gap.gapCategory}`);
        lines.push(`  严重程度: ${gap.gapSeverity}`);
        lines.push(`  床位: ${gap.bedNumber || '未指定'}`);
        if (gap.patientName) {
          lines.push(`  患者: ${gap.patientName}`);
        }
        lines.push(`  描述: ${gap.description}`);
        if (gap.verbalMention) {
          lines.push(`  口头提到: ${gap.verbalMention}`);
        }
        if (gap.emrRecord) {
          lines.push(`  EMR记录: ${gap.emrRecord}`);
        }
        if (gap.suggestedAction) {
          lines.push(`  建议: ${gap.suggestedAction}`);
        }
      }
    }

    lines.push('\n' + '═'.repeat(50));

    return lines.join('\n');
  }

  /**
   * 输出匹配置信度报告
   * @param linkResults EMR联动结果
   */
  static linkResultsToText(linkResults: BatchLinkResult): string {
    const lines: string[] = [];

    lines.push('═'.repeat(50));
    lines.push(`EMR联动匹配报告`);
    lines.push('═'.repeat(50));
    lines.push(`总条目数: ${linkResults.total}`);
    lines.push(`匹配成功: ${linkResults.matched}`);
    lines.push(`未匹配: ${linkResults.unmatched}`);
    lines.push('─'.repeat(50));

    for (const result of linkResults.results) {
      const status = result.isMatched ? '✓ 已匹配' : '✗ 未匹配';
      lines.push(`\n床位 ${result.entry.bedNumber || '-'} / 患者 ${result.entry.patientName || '-'}:`);
      lines.push(`  状态: ${status}`);
      lines.push(`  策略: ${result.matchStrategy}`);
      lines.push(`  置信度: ${result.confidence.score}%`);

      if (result.isMatched && result.matchedPatient) {
        lines.push(`  匹配患者: ${result.matchedPatient.patientName} (${result.matchedPatient.bedNumber})`);
      }
    }

    lines.push('\n' + '═'.repeat(50));

    return lines.join('\n');
  }
}

export default ShiftRecordBuilder;