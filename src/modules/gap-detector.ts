/**
 * 信息缺口检测引擎
 * 检测口头交班内容与EMR记录的差异，标记信息缺口
 */
import type { HandoverEntry, ShiftRecord } from '../types/shift-record.js';
import type { LinkResult, BatchLinkResult } from '../types/emr-linker.js';
import type { GapItem, GapSeverity, GapCategory, GapDetectionResult } from '../types/gap-item.js';

/**
 * 缺口检测规则
 */
interface GapDetectionRule {
  category: GapCategory;
  severity: GapSeverity;
  check: (entry: HandoverEntry, linkResult: LinkResult) => GapItem | null;
}

/**
 * 生成唯一ID
 */
function generateGapId(): string {
  return `GAP-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
}

/**
 * 获取当前时间ISO字符串
 */
function nowISO(): string {
  return new Date().toISOString();
}

/**
 * 诊断相似度计算（简单包含匹配）
 */
function diagnoseMatch(oralDiagnoses: string[], emrDiagnoses: string[]): { matched: string[]; unmatched: string[] } {
  const matched: string[] = [];
  const unmatched: string[] = [];

  for (const oralDx of oralDiagnoses) {
    const found = emrDiagnoses.some(emrDx =>
      emrDx.includes(oralDx) || oralDx.includes(emrDx)
    );
    if (found) {
      matched.push(oralDx);
    } else {
      unmatched.push(oralDx);
    }
  }

  return { matched, unmatched };
}

/**
 * 关注事项严重程度映射
 */
const CONCERN_SEVERITY_MAP: Record<string, GapSeverity> = {
  // 高危关注项
  '昏迷': '高危',
  '意识障碍': '高危',
  '呼吸困难': '高危',
  '心搏骤停': '高危',
  '过敏性休克': '高危',
  '心梗': '高危',
  '脑出血': '高危',
  '脑梗死': '高危',
  '大出血': '高危',
  '休克': '高危',
  '抽搐': '高危',
  '呕血': '高危',
  '便血': '高危',
  '心衰': '高危',

  // 中危关注项
  '发热': '中危',
  '高热': '中危',
  '超高热': '中危',
  '胸痛': '中危',
  '心悸': '中危',
  '气短': '中危',
  '胸闷': '中危',
  '血压高': '中危',
  '血压低': '中危',
  '血糖高': '中危',
  '血糖低': '中危',
  '血压异常': '中危',
  '血糖异常': '中危',
  '心率快': '中危',
  '心率慢': '中危',
  '心律不齐': '中危',
  '呼吸急促': '中危',
  '喘息': '中危',
  '咳嗽': '中危',
  '咳血': '中危',
  '呕吐': '中危',
  '腹痛': '中危',
  '腹胀': '中危',
  '腹泻': '中危',
  '便秘': '中危',
  '尿少': '中危',
  '血尿': '中危',
  '水肿': '中危',
  '浮肿': '中危',
  '意识模糊': '中危',
  '嗜睡': '中危',
  '躁动': '中危',
  '引流多': '中危',
  '引流液颜色异常': '中危',
  '伤口红肿': '中危',
  '伤口渗液': '中危',

  // 低危关注项（默认）
  '精神差': '低危',
  '食欲不振': '低危',
  '胃口差': '低危',
  '进食困难': '低危',
  '睡眠差': '低危',
  '失眠': '低危',
  '疼痛': '低危',
  '不适': '低危',
  '难受': '低危',
  '血压': '低危',
  '血糖': '低危',
  '体温': '低危',
  '脉搏': '低危',
  '呼吸': '低危'
};

/**
 * 判断关注项严重程度
 */
function getConcernSeverity(concern: string): GapSeverity {
  return CONCERN_SEVERITY_MAP[concern] || '低危';
}

/**
 * 判断是否有高危缺口
 */
function hasHighSeverityGap(gapItems: GapItem[]): boolean {
  return gapItems.some(gap => gap.gapSeverity === '高危');
}

/**
 * GapDetector 类
 */
export class GapDetector {
  private rules: GapDetectionRule[];

  constructor() {
    this.rules = this.initRules();
  }

  /**
   * 初始化检测规则
   */
  private initRules(): GapDetectionRule[] {
    return [
      // 规则1：口头提到诊断但EMR无记录
      {
        category: '诊断缺失',
        severity: '中危',
        check: (entry, linkResult) => {
          if (!linkResult.isMatched || !entry.diagnosis || entry.diagnosis.length === 0) {
            return null;
          }

          const emrDiagnoses = linkResult.matchedPatient?.diagnoses || [];
          const emrDxNames = emrDiagnoses.map(d => d.diagnosisName);

          const { matched, unmatched } = diagnoseMatch(entry.diagnosis, emrDxNames);

          if (unmatched.length > 0) {
            return {
              gapId: generateGapId(),
              gapCategory: '诊断缺失',
              gapSeverity: '中危',
              bedNumber: entry.bedNumber || linkResult.matchedPatient?.bedNumber || '',
              patientName: entry.patientName || linkResult.matchedPatient?.patientName,
              description: `口头交班提到诊断 [${unmatched.join(', ')}]，但EMR无相关记录`,
              verbalMention: unmatched.join(', '),
              emrRecord: emrDxNames.length > 0 ? emrDxNames.join(', ') : '无诊断记录',
              suggestedAction: '建议确认是否需要在EMR中补充诊断记录',
              detectedAt: nowISO()
            };
          }

          return null;
        }
      },

      // 规则2：EMR有异常检验但口头未提
      {
        category: '检验异常未提',
        severity: '中危',
        check: (entry, linkResult) => {
          if (!linkResult.isMatched) {
            return null;
          }

          const emrLabResults = linkResult.matchedPatient?.labResults || [];
          const abnormalLabs = emrLabResults.filter(lab => lab.isAbnormal);

          if (abnormalLabs.length === 0) {
            return null;
          }

          // 检查口头是否提到了相关异常
          const oralText = entry.rawText || '';
          const mentionedAbnormals = abnormalLabs.filter(lab =>
            oralText.includes(lab.testName) ||
            oralText.includes(lab.abnormalFlag || '')
          );

          const unmentionedAbnormals = abnormalLabs.filter(lab =>
            !mentionedAbnormals.includes(lab)
          );

          if (unmentionedAbnormals.length > 0) {
            const labDetails = unmentionedAbnormals.map(lab =>
              `${lab.testName}: ${lab.testValue}${lab.unit} (${lab.abnormalFlag || '异常'})`
            ).join('; ');

            return {
              gapId: generateGapId(),
              gapCategory: '检验异常未提',
              gapSeverity: '中危',
              bedNumber: entry.bedNumber || linkResult.matchedPatient?.bedNumber || '',
              patientName: entry.patientName || linkResult.matchedPatient?.patientName,
              description: `EMR记录有异常检验结果但口头交班未提及`,
              verbalMention: '未提及',
              emrRecord: labDetails,
              suggestedAction: '建议在交班时同步汇报异常检验结果',
              detectedAt: nowISO()
            };
          }

          return null;
        }
      },

      // 规则3：口头用药与EMR不符
      {
        category: '用药不符',
        severity: '高危',
        check: (entry, linkResult) => {
          if (!linkResult.isMatched) {
            return null;
          }

          const oralMedications = entry.concernItems || [];
          // 从关注项中提取药物关键词（简化处理）
          const emrMedications = linkResult.matchedPatient?.medications || [];
          const activeMeds = emrMedications.filter(m => m.status === '在用');
          const emrDrugNames = activeMeds.map(m => m.drugName);

          // 检查口头提到的药物是否在EMR中
          const discrepancies: string[] = [];
          for (const oralMed of oralMedications) {
            // 检查是否是不匹配的药物（简化逻辑）
            const found = emrDrugNames.some(emrMed =>
              emrMed.includes(oralMed) || oralMed.includes(emrMed)
            );
            if (!found && oralMed.length > 2) {
              // 可能是口头提到的新增药物
              discrepancies.push(oralMed);
            }
          }

          if (discrepancies.length > 0) {
            return {
              gapId: generateGapId(),
              gapCategory: '用药不符',
              gapSeverity: '高危',
              bedNumber: entry.bedNumber || linkResult.matchedPatient?.bedNumber || '',
              patientName: entry.patientName || linkResult.matchedPatient?.patientName,
              description: `口头提到用药 [${discrepancies.join(', ')}]，与EMR记录不符`,
              verbalMention: discrepancies.join(', '),
              emrRecord: emrDrugNames.length > 0 ? emrDrugNames.join(', ') : '无用药记录',
              suggestedAction: '需确认患者实际用药情况，更新EMR或修正交班记录',
              detectedAt: nowISO()
            };
          }

          return null;
        }
      },

      // 规则4：关注项遗漏（高危异常未提）
      {
        category: '关注项遗漏',
        severity: '高危',
        check: (entry, linkResult) => {
          if (!linkResult.isMatched || !entry.concernItems || entry.concernItems.length === 0) {
            return null;
          }

          // 检查是否有高危关注项
          const highSeverityConcerns = entry.concernItems.filter(c => getConcernSeverity(c) === '高危');

          if (highSeverityConcerns.length > 0) {
            return {
              gapId: generateGapId(),
              gapCategory: '关注项遗漏',
              gapSeverity: '高危',
              bedNumber: entry.bedNumber || linkResult.matchedPatient?.bedNumber || '',
              patientName: entry.patientName || linkResult.matchedPatient?.patientName,
              description: `口头交班提及高危关注项但需重点关注`,
              verbalMention: highSeverityConcerns.join(', '),
              suggestedAction: '需密切观察，必要时上报主管医师',
              detectedAt: nowISO()
            };
          }

          return null;
        }
      },

      // 规则5：待办未记录
      {
        category: '待办未记录',
        severity: '低危',
        check: (entry, linkResult) => {
          if (!entry.todoItems || entry.todoItems.length === 0) {
            return null;
          }

          // 如果有待办事项但没有匹配的EMR记录，标记为待跟进
          if (!linkResult.isMatched) {
            return {
              gapId: generateGapId(),
              gapCategory: '待办未记录',
              gapSeverity: '低危',
              bedNumber: entry.bedNumber || '',
              patientName: entry.patientName,
              description: `有待办事项但无法关联到具体患者记录`,
              verbalMention: entry.todoItems.join('; '),
              suggestedAction: '确认待办事项对应患者后补充完善记录',
              detectedAt: nowISO()
            };
          }

          return null;
        }
      }
    ];
  }

  /**
   * 检测口头提到诊断但EMR无记录
   */
  detectMissingDiagnosis(entry: HandoverEntry, linkResult: LinkResult): GapItem | null {
    const rule = this.rules.find(r => r.category === '诊断缺失');
    return rule ? rule.check(entry, linkResult) : null;
  }

  /**
   * 检测EMR有异常检验但口头未提
   */
  detectUnmentionedAbnormalLab(entry: HandoverEntry, linkResult: LinkResult): GapItem | null {
    const rule = this.rules.find(r => r.category === '检验异常未提');
    return rule ? rule.check(entry, linkResult) : null;
  }

  /**
   * 检测口头用药与EMR不符
   */
  detectMedicationDiscrepancy(entry: HandoverEntry, linkResult: LinkResult): GapItem | null {
    const rule = this.rules.find(r => r.category === '用药不符');
    return rule ? rule.check(entry, linkResult) : null;
  }

  /**
   * 判断是否为高风险缺口
   */
  detectCriticalGap(entry: HandoverEntry, gapItems: GapItem[]): boolean {
    return hasHighSeverityGap(gapItems);
  }

  /**
   * 批量检测所有缺口（带空值保护）
   */
  detectAllGaps(entries: HandoverEntry[], linkResults: BatchLinkResult | null): GapDetectionResult {
    if (!entries || !Array.isArray(entries)) {
      return {
        recordId: `DETECT-${Date.now()}`,
        totalGaps: 0,
        highSeverityGaps: 0,
        gaps: [],
        summary: '无交班条目可检测'
      };
    }

    if (!linkResults || !linkResults.results) {
      // 无匹配结果时，只检查单边规则
      const allGaps: GapItem[] = [];
      for (const entry of entries) {
        for (const rule of this.rules) {
          const fakeLinkResult = {
            entry,
            confidence: { score: 0, strategy: 'none' as const },
            matchStrategy: 'none' as const,
            isMatched: false
          };
          const gap = rule.check(entry, fakeLinkResult);
          if (gap) {
            allGaps.push(gap);
          }
        }
      }
      return {
        recordId: `DETECT-${Date.now()}`,
        totalGaps: allGaps.length,
        highSeverityGaps: allGaps.filter(g => g.gapSeverity === '高危').length,
        gaps: allGaps,
        summary: this.generateSummary(allGaps, allGaps.filter(g => g.gapSeverity === '高危').length)
      };
    }

    const allGaps: GapItem[] = [];
    const gapResultMap = new Map<string, LinkResult>();

    // 构建linkResult映射
    for (const lr of linkResults.results) {
      const key = `${lr.entry.bedNumber || ''}-${lr.entry.patientName || ''}`;
      gapResultMap.set(key, lr);
    }

    for (const entry of entries) {
      const key = `${entry.bedNumber || ''}-${entry.patientName || ''}`;
      const linkResult = gapResultMap.get(key) ||
        linkResults.results.find(r =>
          r.entry.bedNumber === entry.bedNumber ||
          r.entry.patientName === entry.patientName
        ) || {
          entry,
          confidence: { score: 0, strategy: 'fuzzy' as const },
          matchStrategy: 'fuzzy' as const,
          isMatched: false
        };

      // 应用所有规则
      for (const rule of this.rules) {
        const gap = rule.check(entry, linkResult);
        if (gap) {
          allGaps.push(gap);
        }
      }
    }

    const highSeverityGaps = allGaps.filter(g => g.gapSeverity === '高危').length;

    return {
      recordId: `DETECT-${Date.now()}`,
      totalGaps: allGaps.length,
      highSeverityGaps,
      gaps: allGaps,
      summary: this.generateSummary(allGaps, highSeverityGaps)
    };
  }

  /**
   * 生成检测摘要
   */
  private generateSummary(gaps: GapItem[], highSeverityGaps: number): string {
    if (gaps.length === 0) {
      return '未检测到信息缺口，交班记录与EMR基本吻合。';
    }

    const categoryCount = new Map<GapCategory, number>();
    for (const gap of gaps) {
      categoryCount.set(gap.gapCategory, (categoryCount.get(gap.gapCategory) || 0) + 1);
    }

    const categorySummary = Array.from(categoryCount.entries())
      .map(([cat, count]) => `${cat} ${count}项`)
      .join('、');

    if (highSeverityGaps > 0) {
      return `检测到 ${gaps.length} 个缺口，其中高危 ${highSeverityGaps} 个（${categorySummary}），需重点关注。`;
    }

    return `检测到 ${gaps.length} 个缺口（${categorySummary}），无高危缺口。`;
  }

  /**
   * 按严重程度分类缺口
   */
  classifyBySeverity(gaps: GapItem[]): Record<GapSeverity, GapItem[]> {
    return {
      '高危': gaps.filter(g => g.gapSeverity === '高危'),
      '中危': gaps.filter(g => g.gapSeverity === '中危'),
      '低危': gaps.filter(g => g.gapSeverity === '低危')
    };
  }

  /**
   * 按类别分类缺口
   */
  classifyByCategory(gaps: GapItem[]): Record<GapCategory, GapItem[]> {
    const result: Partial<Record<GapCategory, GapItem[]>> = {};

    for (const gap of gaps) {
      const list = result[gap.gapCategory] || [];
      list.push(gap);
      result[gap.gapCategory] = list;
    }

    return result as Record<GapCategory, GapItem[]>;
  }
}

export default GapDetector;