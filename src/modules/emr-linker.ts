/**
 * EMR联动匹配器
 * 将口头交班记录与EMR患者记录智能匹配
 */
import type { HandoverEntry, ShiftRecord } from '../types/shift-record.js';
import type { LinkResult, MatchConfidence, MatchStrategy, BatchLinkResult } from '../types/emr-linker.js';
import type { EMREntry } from '../types/emr-entry.js';
import { EMRSimulator } from '../data/emr-simulator.js';

/**
 * 计算字符串相似度（简单版）
 */
function stringSimilarity(str1: string, str2: string): number {
  if (str1 === str2) return 100;
  if (!str1 || !str2) return 0;

  const s1 = str1.toLowerCase();
  const s2 = str2.toLowerCase();

  // 包含关系
  if (s1.includes(s2) || s2.includes(s1)) {
    return 80;
  }

  // 简单编辑距离
  const len1 = s1.length;
  const len2 = s2.length;
  const maxLen = Math.max(len1, len2);

  if (maxLen === 0) return 100;

  const matrix: number[][] = [];

  for (let i = 0; i <= len1; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= len2; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  const distance = matrix[len1][len2];
  return Math.round((1 - distance / maxLen) * 100);
}

/**
 * EMRLinker 类
 */
export class EMRLinker {
  /**
   * 按床位号匹配EMR记录
   */
  linkByBedNumber(entry: HandoverEntry, emrSimulator: EMRSimulator | null): LinkResult {
    if (!emrSimulator) {
      return {
        entry,
        confidence: { score: 0, strategy: 'bedNumber' },
        matchStrategy: 'bedNumber',
        isMatched: false
      };
    }

    const bedNumber = entry.bedNumber;

    if (!bedNumber) {
      return {
        entry,
        confidence: { score: 0, strategy: 'bedNumber' },
        matchStrategy: 'bedNumber',
        isMatched: false
      };
    }

    // 处理床位号范围，如 "5-7"
    const beds = bedNumber.split('-').map(b => b.trim());
    const matchedPatient = emrSimulator.findPatientByBed(beds[0]);

    if (matchedPatient) {
      return {
        entry,
        matchedPatient,
        confidence: {
          score: 100,
          strategy: 'bedNumber',
          matchedFields: ['bedNumber']
        },
        matchStrategy: 'bedNumber',
        isMatched: true
      };
    }

    // 尝试范围匹配
    for (const bed of beds) {
      const patient = emrSimulator.findPatientByBed(bed);
      if (patient) {
        return {
          entry,
          matchedPatient: patient,
          confidence: {
            score: 100,
            strategy: 'bedNumber',
            matchedFields: ['bedNumber']
          },
          matchStrategy: 'bedNumber',
          isMatched: true
        };
      }
    }

    return {
      entry,
      confidence: {
        score: 0,
        strategy: 'bedNumber',
        unmatchedFields: ['bedNumber']
      },
      matchStrategy: 'bedNumber',
      isMatched: false
    };
  }

  /**
   * 按患者姓名匹配EMR记录
   */
  linkByPatientName(entry: HandoverEntry, emrSimulator: EMRSimulator | null): LinkResult {
    if (!emrSimulator) {
      return {
        entry,
        confidence: { score: 0, strategy: 'patientName' },
        matchStrategy: 'patientName',
        isMatched: false
      };
    }

    const patientName = entry.patientName;

    if (!patientName) {
      return {
        entry,
        confidence: { score: 0, strategy: 'patientName' },
        matchStrategy: 'patientName',
        isMatched: false
      };
    }

    const matchedPatient = emrSimulator.findPatientByName(patientName);

    if (matchedPatient) {
      return {
        entry,
        matchedPatient,
        confidence: {
          score: 100,
          strategy: 'patientName',
          matchedFields: ['patientName']
        },
        matchStrategy: 'patientName',
        isMatched: true
      };
    }

    return {
      entry,
      confidence: {
        score: 0,
        strategy: 'patientName',
        unmatchedFields: ['patientName']
      },
      matchStrategy: 'patientName',
      isMatched: false
    };
  }

  /**
   * 模糊匹配（姓名相似度+床位范围）
   */
  linkFuzzy(entry: HandoverEntry, emrSimulator: EMRSimulator | null): LinkResult {
    if (!emrSimulator) {
      return {
        entry,
        confidence: { score: 0, strategy: 'fuzzy' },
        matchStrategy: 'fuzzy',
        isMatched: false
      };
    }

    const bedNumber = entry.bedNumber;
    const patientName = entry.patientName;

    if (!bedNumber && !patientName) {
      return {
        entry,
        confidence: { score: 0, strategy: 'fuzzy' },
        matchStrategy: 'fuzzy',
        isMatched: false
      };
    }

    // 优先床位匹配
    if (bedNumber) {
      const beds = bedNumber.split('-').map(b => b.trim());
      const patients = emrSimulator.getAllPatients();

      for (const bed of beds) {
        const patient = patients.find(p => p.bedNumber === bed);
        if (patient) {
          // 如果也指定了姓名，检查相似度
          if (patientName) {
            const nameSimilarity = stringSimilarity(patient.patientName, patientName);
            if (nameSimilarity >= 50) {
              return {
                entry,
                matchedPatient: patient,
                confidence: {
                  score: nameSimilarity,
                  strategy: 'fuzzy',
                  matchedFields: ['bedNumber', 'patientName']
                },
                matchStrategy: 'fuzzy',
                isMatched: true
              };
            }
          } else {
            return {
              entry,
              matchedPatient: patient,
              confidence: {
                score: 100,
                strategy: 'fuzzy',
                matchedFields: ['bedNumber']
              },
              matchStrategy: 'fuzzy',
              isMatched: true
            };
          }
        }
      }
    }

    // 姓名模糊匹配
    if (patientName) {
      const patients = emrSimulator.getAllPatients();
      let bestMatch: { patient: EMREntry; similarity: number } | null = null;

      for (const patient of patients) {
        const similarity = stringSimilarity(patient.patientName, patientName);
        if (similarity >= 50 && (!bestMatch || similarity > bestMatch.similarity)) {
          bestMatch = { patient, similarity };
        }
      }

      if (bestMatch) {
        return {
          entry,
          matchedPatient: bestMatch.patient,
          confidence: {
            score: bestMatch.similarity,
            strategy: 'fuzzy',
            matchedFields: ['patientName']
          },
          matchStrategy: 'fuzzy',
          isMatched: true
        };
      }
    }

    return {
      entry,
      confidence: {
        score: 0,
        strategy: 'fuzzy',
        unmatchedFields: bedNumber ? ['bedNumber'] : ['patientName']
      },
      matchStrategy: 'fuzzy',
      isMatched: false
    };
  }

  /**
   * 批量匹配并返回匹配结果
   */
  linkAll(entries: HandoverEntry[], emrSimulator: EMRSimulator | null): BatchLinkResult {
    const results: LinkResult[] = [];
    let matched = 0;
    let unmatched = 0;

    // 无EMR模拟器时，所有记录都无法匹配
    if (!emrSimulator) {
      for (const entry of entries) {
        results.push({
          entry,
          confidence: { score: 0, strategy: 'none' },
          matchStrategy: 'none',
          isMatched: false
        });
        unmatched++;
      }
      return {
        total: entries.length,
        matched,
        unmatched,
        results
      };
    }

    for (const entry of entries) {
      let result: LinkResult;

      // 1. 优先精确床位号匹配
      if (entry.bedNumber) {
        result = this.linkByBedNumber(entry, emrSimulator);
        if (result.isMatched) {
          results.push(result);
          matched++;
          continue;
        }
      }

      // 2. 精确姓名匹配
      if (entry.patientName) {
        result = this.linkByPatientName(entry, emrSimulator);
        if (result.isMatched) {
          results.push(result);
          matched++;
          continue;
        }
      }

      // 3. 模糊匹配
      result = this.linkFuzzy(entry, emrSimulator);
      if (result.isMatched) {
        results.push(result);
        matched++;
      } else {
        results.push(result);
        unmatched++;
      }
    }

    return {
      total: entries.length,
      matched,
      unmatched,
      results
    };
  }

  /**
   * 计算匹配置信度
   */
  calculateMatchConfidence(linkResult: LinkResult): MatchConfidence {
    return linkResult.confidence;
  }
}

export default EMRLinker;