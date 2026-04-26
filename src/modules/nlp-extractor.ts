/**
 * 护理交班NLP槽位提取引擎
 * 用正则+词典从交班文本中提取床位-患者-诊断-关注-待办槽位
 */
import type { HandoverEntry, ShiftRecord } from '../types/shift-record.js';
import { DIAGNOSE_DICTIONARY, MEDICATION_DICTIONARY, CONCERN_DICTIONARY } from '../dictionaries/index.js';

/**
 * 床位号正则：匹配 "3床"、"5-7床"、"8床张大妈" 等
 */
const BED_NUMBER_PATTERN = /(\d+)[-到]?(\d+)?床|(\d+)床/g;

/**
 * 患者姓名正则：匹配 "张三"、"李四"、"王女士" 等
 */
const PATIENT_NAME_PATTERN = /([\u4e00-\u9fa5]{2,4})(女士|先生|大爷|大妈|叔|伯|姨|娘|爷|小朋友|小孩)?/g;

/**
 * 待办事项正则：匹配 "记得XXX"、"要XXX"、"别忘了XXX"、"通知XXX" 等
 */
const TODO_PATTERN = /(记得|要|别忘了|不要忘记|通知|找|问|联系|安排|准备)([\u4e00-\u9fa5]{2,20})/g;

/**
 * 关注事项关键词
 */
const CONCERN_KEYWORDS = [
  '发热', '发烧', '高温', '高烧', '低热', '体温高',
  '血压高', '血压低', '血糖高', '血糖低', '血糖异常',
  '心率快', '心率慢', '心律不齐', '心慌', '胸闷',
  '呼吸困难', '喘息', '咳嗽', '痰多', '咳血',
  '呕吐', '恶心', '腹痛', '腹胀', '腹泻', '便秘',
  '尿少', '尿频', '尿痛', '血尿', '水肿', '浮肿',
  '意识模糊', '嗜睡', '昏迷', '躁动', '抽搐',
  '伤口出血', '伤口红肿', '伤口渗液', '引流多', '引流量少',
  '精神差', '食欲不振', '胃口差', '进食困难',
  '睡眠差', '失眠', '疼痛', '不适', '难受',
  '血压', '血糖', '体温', '脉搏', '呼吸'
];

/**
 * NLPExtractor 类
 * 使用单例模式确保词典只加载一次
 */
export class NLPExtractor {
  // 类级别缓存（单例模式）
  private static diagnoseDict: Set<string> | null = null;
  private static medicationDict: Set<string> | null = null;
  private static concernDict: Set<string> | null = null;

  private diagnoseDict: Set<string>;
  private medicationDict: Set<string>;
  private concernDict: Set<string>;

  constructor() {
    // 使用类级别缓存，确保词典只加载一次
    if (!NLPExtractor.diagnoseDict) {
      NLPExtractor.diagnoseDict = new Set(DIAGNOSE_DICTIONARY);
      NLPExtractor.medicationDict = new Set(MEDICATION_DICTIONARY);
      NLPExtractor.concernDict = new Set(CONCERN_DICTIONARY);
    }
    this.diagnoseDict = NLPExtractor.diagnoseDict!;
    this.medicationDict = NLPExtractor.medicationDict!;
    this.concernDict = NLPExtractor.concernDict!;
  }

  /**
   * 从文本中提床位号
   * @param text 交班文本
   * @returns 床位号数组，如 ["3", "5-7", "8"]
   */
  extractBedNumber(text: string): string[] {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return [];
    }

    const beds: string[] = [];
    let match;

    // 重置正则状态
    const pattern = /(\d+)[-到]?(\d+)?床/g;
    while ((match = pattern.exec(text)) !== null) {
      if (match[2]) {
        // 范围，如 5-7床
        beds.push(`${match[1]}-${match[2]}`);
      } else {
        beds.push(match[1]);
      }
    }

    return [...new Set(beds)]; // 去重
  }

  /**
   * 从文本中提患者信息
   * @param text 交班文本
   * @returns 患者信息列表
   */
  extractPatientInfo(text: string): { name: string; bedNumber?: string }[] {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return [];
    }

    const patients: { name: string; bedNumber?: string }[] = [];

    // 匹配 "3床李四" 格式（床位号在前）
    const bedNamePattern = /(\d+)床([\u4e00-\u9fa5]{2,4})(女士|先生|大爷|大妈|叔|伯|姨|娘|爷|小朋友|小孩)?/g;
    let match;
    while ((match = bedNamePattern.exec(text)) !== null) {
      patients.push({
        bedNumber: match[1],
        name: match[2]
      });
    }

    // 匹配 "李四在3床" 格式（姓名在前）
    const nameBedPattern = /([\u4e00-\u9fa5]{2,4})(女士|先生|大爷|大妈|叔|伯|姨|娘|爷|小朋友|小孩)?在(\d+)床/g;
    while ((match = nameBedPattern.exec(text)) !== null) {
      patients.push({
        name: match[1],
        bedNumber: match[3]
      });
    }

    // 匹配单独的患者姓名（在句首或逗号后）
    const standalonePattern = /(?:^|[，、])([\u4e00-\u9fa5]{2,4})(女士|先生|大爷|大妈|叔|伯|姨|娘|爷|小朋友|小孩)?/g;
    while ((match = standalonePattern.exec(text)) !== null) {
      const name = match[1];
      // 避免重复添加
      if (!patients.some(p => p.name === name)) {
        patients.push({ name });
      }
    }

    return patients;
  }

  /**
   * 从文本中提取诊断关键词（结合词典）
   * @param text 交班文本
   * @returns 诊断关键词列表
   */
  extractDiagnosis(text: string): string[] {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return [];
    }

    const diagnoses: string[] = [];

    // 先用词典匹配
    for (const dictItem of this.diagnoseDict) {
      if (text.includes(dictItem)) {
        diagnoses.push(dictItem);
      }
    }

    // 额外正则匹配常见诊断模式
    const diagnosePattern = /(?:诊断|确诊|患有|得了|是|为)([\u4e00-\u9fa5]{2,10})/g;
    let match;
    while ((match = diagnosePattern.exec(text)) !== null) {
      if (!diagnoses.includes(match[1])) {
        diagnoses.push(match[1]);
      }
    }

    return diagnoses;
  }

  /**
   * 从文本中提取护理关注事项
   * @param text 交班文本
   * @returns 关注事项列表
   */
  extractConcernItems(text: string): string[] {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return [];
    }

    const concerns: string[] = [];

    for (const keyword of CONCERN_KEYWORDS) {
      if (text.includes(keyword)) {
        concerns.push(keyword);
      }
    }

    // 用词典补充
    for (const dictItem of this.concernDict) {
      if (text.includes(dictItem) && !concerns.includes(dictItem)) {
        concerns.push(dictItem);
      }
    }

    return concerns;
  }

  /**
   * 从文本中提取待办事项
   * @param text 交班文本
   * @returns 待办事项列表
   */
  extractTodoItems(text: string): string[] {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return [];
    }

    const todos: string[] = [];
    let match;

    while ((match = TODO_PATTERN.exec(text)) !== null) {
      todos.push(`${match[1]}${match[2]}`);
    }

    return [...new Set(todos)];
  }

  /**
   * 从文本中提取用药信息
   * @param text 交班文本
   * @returns 用药关键词列表
   */
  extractMedicationItems(text: string): string[] {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return [];
    }

    const medications: string[] = [];

    for (const medItem of this.medicationDict) {
      if (text.includes(medItem)) {
        medications.push(medItem);
      }
    }

    return medications;
  }

  /**
   * 提取全部槽位信息
   * @param text 交班文本
   * @returns 完整的 HandoverEntry 结构
   */
  extractAll(text: string): HandoverEntry[] {
    if (!text || typeof text !== 'string' || text.trim() === '') {
      return [];
    }

    const bedNumbers = this.extractBedNumber(text);
    const patients = this.extractPatientInfo(text);

    // 为每个床位创建一条交班记录
    const entries: HandoverEntry[] = [];

    if (bedNumbers.length === 0 && patients.length === 0) {
      // 无床位信息时，创建一条通用记录
      entries.push({
        diagnosis: this.extractDiagnosis(text),
        concernItems: this.extractConcernItems(text),
        todoItems: this.extractTodoItems(text),
        rawText: text
      });
      return entries;
    }

    // 按床位号聚合
    for (const bed of bedNumbers) {
      // 查找该床位的患者
      const patientForBed = patients.find(p => p.bedNumber === bed);

      entries.push({
        bedNumber: bed,
        patientName: patientForBed?.name,
        diagnosis: this.extractDiagnosis(text),
        concernItems: this.extractConcernItems(text),
        todoItems: this.extractTodoItems(text),
        rawText: text
      });
    }

    // 如果有患者但没有床位号
    for (const patient of patients) {
      if (!patient.bedNumber && !entries.some(e => e.patientName === patient.name)) {
        entries.push({
          patientName: patient.name,
          diagnosis: this.extractDiagnosis(text),
          concernItems: this.extractConcernItems(text),
          todoItems: this.extractTodoItems(text),
          rawText: text
        });
      }
    }

    return entries;
  }

  /**
   * 从多条交班文本中提取槽位
   * @param texts 交班文本数组
   * @returns HandoverEntry 数组
   */
  extractBatch(texts: string[]): HandoverEntry[] {
    if (!texts || !Array.isArray(texts)) {
      return [];
    }

    const allEntries: HandoverEntry[] = [];
    for (const text of texts) {
      allEntries.push(...this.extractAll(text));
    }
    return allEntries;
  }
}

export default NLPExtractor;