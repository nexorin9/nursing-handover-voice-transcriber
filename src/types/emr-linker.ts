/**
 * EMR联动匹配相关类型定义
 */

import type { EMREntry } from './emr-entry.js';
import type { HandoverEntry } from './shift-record.js';

/**
 * 匹配策略
 */
export type MatchStrategy = 'bedNumber' | 'patientName' | 'fuzzy' | 'exact' | 'none';

/**
 * 匹配置信度
 */
export interface MatchConfidence {
  score: number;                    // 0-100
  strategy: MatchStrategy;           // 使用的匹配策略
  matchedFields?: string[];           // 匹配的字段
  unmatchedFields?: string[];         // 未匹配的字段
}

/**
 * 单个匹配结果
 */
export interface LinkResult {
  entry: HandoverEntry;              // 原始口头交班条目
  matchedPatient?: EMREntry;         // 匹配的EMR患者记录
  confidence: MatchConfidence;       // 匹配置信度
  matchStrategy: MatchStrategy;      // 使用的匹配策略
  isMatched: boolean;               // 是否匹配成功
}

/**
 * 批量匹配结果
 */
export interface BatchLinkResult {
  total: number;                    // 总条目数
  matched: number;                   // 成功匹配数
  unmatched: number;                // 未匹配数
  results: LinkResult[];             // 匹配结果列表
}
