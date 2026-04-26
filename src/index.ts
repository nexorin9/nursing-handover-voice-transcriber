/**
 * 护理交班语音转结构化记录与EMR联动系统
 * 主程序入口
 */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

import { EMRSimulator } from './data/emr-simulator.js';
import { ShiftRecordBuilder } from './modules/shift-record-builder.js';
import { HTMLReportGenerator } from './modules/report-generator.js';
import { CSVExporter } from './modules/csv-exporter.js';
import { VoiceTranscriber } from './modules/voice-transcriber.js';
import { NLPExtractor } from './modules/nlp-extractor.js';
import { EMRLinker } from './modules/emr-linker.js';
import { GapDetector } from './modules/gap-detector.js';
import type { ShiftRecordBuilderOptions, BuildResult } from './modules/shift-record-builder.js';
import type { RecordWithLinks } from './modules/report-generator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 获取项目根目录
const projectRoot = path.resolve(__dirname, '..');

/**
 * 配置项
 */
export interface AppConfig {
  /** 班次类型 */
  shiftType: '白班' | '夜班' | '通班';
  /** 科室 */
  department: string;
  /** 记录人 */
  recorder: string;
  /** 日期 */
  shiftDate: string;
  /** 输出格式 */
  outputFormat: 'json' | 'text' | 'html' | 'csv';
  /** 输出目录 */
  outputDir: string;
  /** 详细输出 */
  verbose: boolean;
  /** EMR数据路径 */
  emrDataPath: string;
}

/**
 * 默认配置
 */
const defaultConfig: AppConfig = {
  shiftType: '白班',
  department: '内科',
  recorder: '系统自动生成',
  shiftDate: new Date().toISOString().split('T')[0],
  outputFormat: 'json',
  outputDir: path.join(projectRoot, 'output'),
  verbose: false,
  emrDataPath: path.join(projectRoot, 'data', 'mock-emr.json')
};

/**
 * 应用状态
 */
export interface AppState {
  config: AppConfig;
  emrSimulator: EMRSimulator | null;
  builder: ShiftRecordBuilder | null;
  reportGenerator: HTMLReportGenerator | null;
  csvExporter: CSVExporter | null;
}

/**
 * 全局状态
 */
let globalState: AppState = {
  config: { ...defaultConfig },
  emrSimulator: null,
  builder: null,
  reportGenerator: null,
  csvExporter: null
};

/**
 * 加载配置文件
 */
function loadConfig(): AppConfig {
  const config = { ...defaultConfig };

  // 尝试读取 .env 文件
  const envPath = path.join(projectRoot, '.env');
  if (fs.existsSync(envPath)) {
    try {
      const envContent = fs.readFileSync(envPath, 'utf-8');
      const envLines = envContent.split('\n');

      for (const line of envLines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const eqIndex = trimmed.indexOf('=');
        if (eqIndex === -1) continue;

        const key = trimmed.substring(0, eqIndex).trim();
        const value = trimmed.substring(eqIndex + 1).trim();

        switch (key) {
          case 'SHIFT_TYPE':
            if (['白班', '夜班', '通班'].includes(value)) {
              config.shiftType = value as '白班' | '夜班' | '通班';
            }
            break;
          case 'DEPARTMENT':
            config.department = value;
            break;
          case 'RECORDER':
            config.recorder = value;
            break;
          case 'SHIFT_DATE':
            config.shiftDate = value;
            break;
          case 'OUTPUT_FORMAT':
            if (['json', 'text', 'html', 'csv'].includes(value)) {
              config.outputFormat = value as 'json' | 'text' | 'html' | 'csv';
            }
            break;
          case 'OUTPUT_DIR':
            config.outputDir = value;
            break;
          case 'VERBOSE':
            config.verbose = value.toLowerCase() === 'true';
            break;
          case 'EMR_DATA_PATH':
            config.emrDataPath = value;
            break;
        }
      }
    } catch (error) {
      console.warn('⚠️  读取 .env 文件失败:', error);
    }
  }

  // 环境变量覆盖
  if (process.env.SHIFT_TYPE && ['白班', '夜班', '通班'].includes(process.env.SHIFT_TYPE)) {
    config.shiftType = process.env.SHIFT_TYPE as '白班' | '夜班' | '通班';
  }
  if (process.env.DEPARTMENT) config.department = process.env.DEPARTMENT;
  if (process.env.RECORDER) config.recorder = process.env.RECORDER;
  if (process.env.SHIFT_DATE) config.shiftDate = process.env.SHIFT_DATE;
  if (process.env.OUTPUT_FORMAT && ['json', 'text', 'html', 'csv'].includes(process.env.OUTPUT_FORMAT)) {
    config.outputFormat = process.env.OUTPUT_FORMAT as 'json' | 'text' | 'html' | 'csv';
  }
  if (process.env.OUTPUT_DIR) config.outputDir = process.env.OUTPUT_DIR;
  if (process.env.VERBOSE) config.verbose = process.env.VERBOSE.toLowerCase() === 'true';
  if (process.env.EMR_DATA_PATH) config.emrDataPath = process.env.EMR_DATA_PATH;

  return config;
}

/**
 * 初始化各核心模块
 */
function initModules(config: AppConfig): void {
  if (config.verbose) {
    console.log('🔧 初始化模块...');
  }

  // 初始化EMR模拟器
  globalState.emrSimulator = new EMRSimulator();
  globalState.emrSimulator.generateMockPatients(10);

  // 初始化记录构建器
  const builderOptions: ShiftRecordBuilderOptions = {
    shiftType: config.shiftType,
    department: config.department,
    recorder: config.recorder,
    shiftDate: config.shiftDate
  };
  globalState.builder = new ShiftRecordBuilder(builderOptions);

  // 初始化报告生成器
  globalState.reportGenerator = new HTMLReportGenerator();

  // 初始化CSV导出器
  globalState.csvExporter = new CSVExporter();

  if (config.verbose) {
    console.log('✅ 模块初始化完成');
  }
}

/**
 * 执行完整处理管道
 */
async function runPipeline(input: string): Promise<BuildResult> {
  if (!globalState.builder || !globalState.emrSimulator) {
    throw new Error('模块未初始化，请先调用 initModules()');
  }

  if (globalState.config.verbose) {
    console.log('📝 开始处理交班记录...');
    console.log(`输入长度: ${input.length} 字符`);
  }

  // 执行处理管道
  const result = await globalState.builder.buildFromText(input, globalState.emrSimulator);

  if (globalState.config.verbose) {
    console.log(`✅ 处理完成`);
    console.log(`   - 提取条目: ${result.record.entries.length}`);
    console.log(`   - EMR匹配: ${result.linkResults.matched}/${result.linkResults.total}`);
    console.log(`   - 信息缺口: ${result.gapDetection.totalGaps}`);
  }

  return result;
}

/**
 * 处理错误
 */
function handleError(error: unknown): void {
  if (error instanceof Error) {
    console.error('❌ 执行出错:', error.message);
    if (globalState.config.verbose) {
      console.error('详细错误:', error.stack);
    }
  } else {
    console.error('❌ 执行出错:', String(error));
  }
}

/**
 * 优雅退出
 */
function gracefulShutdown(): void {
  if (globalState.config.verbose) {
    console.log('👋 正在优雅退出...');
  }

  // 清理状态
  globalState = {
    config: { ...defaultConfig },
    emrSimulator: null,
    builder: null,
    reportGenerator: null,
    csvExporter: null
  };

  if (globalState.config.verbose) {
    console.log('✅ 已退出');
  }
}

/**
 * 处理单条输入
 */
async function processSingleInput(input: string, outputPath?: string): Promise<void> {
  const result = await runPipeline(input);

  // 确保输出目录存在
  if (!fs.existsSync(globalState.config.outputDir)) {
    fs.mkdirSync(globalState.config.outputDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const defaultOutputName = `shift-record-${timestamp}`;

  switch (globalState.config.outputFormat) {
    case 'html': {
      const outputFile = outputPath || path.join(globalState.config.outputDir, `${defaultOutputName}.html`);
      const recordWithLinks: RecordWithLinks = {
        record: result.record,
        linkResults: result.linkResults
      };
      const html = globalState.reportGenerator!.generateFullReport([recordWithLinks], result.gapDetection.gaps);
      fs.writeFileSync(outputFile, html, 'utf-8');
      console.log(`📄 HTML报告已保存: ${outputFile}`);
      break;
    }
    case 'csv': {
      const outputFile = outputPath || path.join(globalState.config.outputDir, `${defaultOutputName}-gaps.csv`);
      globalState.csvExporter!.exportGapList(result.gapDetection.gaps, outputFile);
      console.log(`📊 CSV报告已保存: ${outputFile}`);
      break;
    }
    case 'text': {
      const outputFile = outputPath || path.join(globalState.config.outputDir, `${defaultOutputName}.txt`);
      const text = globalState.builder!.toStructuredText(result.record) + '\n\n';
      const gapText = ShiftRecordBuilder.gapDetectionToText(result.gapDetection);
      const linkText = ShiftRecordBuilder.linkResultsToText(result.linkResults);
      fs.writeFileSync(outputFile, text + gapText + '\n\n' + linkText, 'utf-8');
      console.log(`📝 文本报告已保存: ${outputFile}`);
      break;
    }
    case 'json':
    default: {
      const outputFile = outputPath || path.join(globalState.config.outputDir, `${defaultOutputName}.json`);
      const json = globalState.builder!.toJSON(result.record);
      fs.writeFileSync(outputFile, json, 'utf-8');
      console.log(`📋 JSON已保存: ${outputFile}`);
      break;
    }
  }

  // 输出缺口摘要
  if (result.gapDetection.totalGaps > 0) {
    console.log(`\n⚠️  检测到 ${result.gapDetection.totalGaps} 个信息缺口`);
    if (result.gapDetection.highSeverityGaps > 0) {
      console.log(`🚨 其中 ${result.gapDetection.highSeverityGaps} 个高危缺口`);
    }
  } else {
    console.log(`\n✅ 未检测到信息缺口`);
  }
}

/**
 * 处理文件输入
 */
async function processFileInput(filePath: string, outputPath?: string): Promise<void> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`输入文件不存在: ${filePath}`);
  }

  const text = fs.readFileSync(filePath, 'utf-8').trim();
  await processSingleInput(text, outputPath);
}

/**
 * 处理目录批量输入
 */
async function processDirectoryInput(dirPath: string, outputDir?: string): Promise<void> {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`输入目录不存在: ${dirPath}`);
  }

  const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.txt'));

  if (files.length === 0) {
    throw new Error(`目录中没有找到 .txt 文件: ${dirPath}`);
  }

  console.log(`📋 找到 ${files.length} 个文件待处理`);

  const results: RecordWithLinks[] = [];
  let totalGaps = 0;
  let highSeverityGaps = 0;

  const outDir = outputDir || globalState.config.outputDir;
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const filePath = path.join(dirPath, file);

    process.stdout.write(`\r处理进度: ${i + 1}/${files.length}`);

    const text = fs.readFileSync(filePath, 'utf-8').trim();
    const result = await runPipeline(text);

    results.push({
      record: result.record,
      linkResults: result.linkResults
    });
    totalGaps += result.gapDetection.totalGaps;
    highSeverityGaps += result.gapDetection.highSeverityGaps;
  }

  console.log(`\n✅ 批量处理完成!`);

  // 生成汇总报告
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportFile = path.join(outDir, `batch-report-${timestamp}.html`);
  const html = globalState.reportGenerator!.generateFullReport(results, []);
  fs.writeFileSync(reportFile, html, 'utf-8');

  console.log(`\n📊 统计:`);
  console.log(`   - 总记录数: ${results.length}`);
  console.log(`   - 信息缺口: ${totalGaps} 个`);
  console.log(`   - 高危缺口: ${highSeverityGaps} 个`);
  console.log(`\n📄 汇总报告已保存: ${reportFile}`);
}

/**
 * 显示帮助信息
 */
function showHelp(): void {
  console.log(`
护理交班语音转结构化记录与EMR联动系统

用法: node dist/index.js [选项]

选项:
  -i, --input <path>        输入文件路径或目录路径
  -o, --output <path>       输出文件路径
  -f, --format <format>    输出格式: json, text, html, csv (默认: json)
  -d, --dir <path>          输出目录 (默认: ./output)
  -t, --shift-type <type>   班次类型: 白班, 夜班, 通班 (默认: 白班)
  -D, --department <name>   科室名称 (默认: 内科)
  -r, --recorder <name>     记录人 (默认: 系统自动生成)
  -v, --verbose             详细输出模式
  -h, --help                显示帮助信息
  --version                 显示版本信息

示例:
  node dist/index.js -i data/sample-handover.txt -f html
  node dist/index.js -i ./handovers -d ./output -f csv -v
  node dist/index.js --input ./handovers --format json --verbose
`);
}

/**
 * 显示版本信息
 */
function showVersion(): void {
  console.log('nursing-handover-voice-transcriber v1.0.0');
}

/**
 * 解析命令行参数
 */
function parseArgs(): Partial<AppConfig> & { input?: string; output?: string; help?: boolean; version?: boolean } {
  const args: Partial<AppConfig> & { input?: string; output?: string; help?: boolean; version?: boolean } = {};

  const rawArgs = process.argv.slice(2);

  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];

    switch (arg) {
      case '-i':
      case '--input':
        args.input = rawArgs[++i];
        break;
      case '-o':
      case '--output':
        args.output = rawArgs[++i];
        break;
      case '-f':
      case '--format':
        args.outputFormat = rawArgs[++i] as AppConfig['outputFormat'];
        break;
      case '-d':
      case '--dir':
        args.outputDir = rawArgs[++i];
        break;
      case '-t':
      case '--shift-type':
        args.shiftType = rawArgs[++i] as AppConfig['shiftType'];
        break;
      case '-D':
      case '--department':
        args.department = rawArgs[++i];
        break;
      case '-r':
      case '--recorder':
        args.recorder = rawArgs[++i];
        break;
      case '-v':
      case '--verbose':
        args.verbose = true;
        break;
      case '-h':
      case '--help':
        args.help = true;
        break;
      case '--version':
        args.version = true;
        break;
    }
  }

  return args;
}

/**
 * 主函数
 */
async function main(): Promise<void> {
  const parsedArgs = parseArgs();

  // 显示帮助
  if (parsedArgs.help) {
    showHelp();
    return;
  }

  // 显示版本
  if (parsedArgs.version) {
    showVersion();
    return;
  }

  // 合并配置
  const config = { ...defaultConfig };
  Object.assign(config, parsedArgs);

  // 保存配置到全局状态
  globalState.config = config;

  // 初始化模块
  initModules(config);

  // 处理输入
  if (parsedArgs.input) {
    const inputPath = parsedArgs.input;
    const stats = fs.statSync(inputPath);

    try {
      if (stats.isDirectory()) {
        // 批量处理目录
        await processDirectoryInput(inputPath, parsedArgs.output);
      } else {
        // 处理单个文件
        await processFileInput(inputPath, parsedArgs.output);
      }
    } catch (error) {
      handleError(error);
      process.exit(1);
    }
  } else {
    // 从标准输入读取
    const readline = await import('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout
    });

    console.log('请输入交班内容（输入空行结束输入）:\n');

    const prompt = (): Promise<string> => new Promise(resolve => {
      rl.question('> ', answer => {
        resolve(answer);
      });
    });

    const lines: string[] = [];
    let inputFinished = false;

    while (!inputFinished) {
      const input = await prompt();
      if (input.trim() === '') {
        inputFinished = true;
      } else {
        lines.push(input);
      }
    }

    rl.close();

    if (lines.length === 0) {
      console.log('❌ 未输入任何内容');
      process.exit(1);
    }

    const text = lines.join('\n');
    console.log('\n🔄 处理中...\n');

    try {
      await processSingleInput(text, parsedArgs.output);
    } catch (error) {
      handleError(error);
      process.exit(1);
    }
  }

  // 优雅退出
  gracefulShutdown();
}

// 导出供测试和其他模块使用
export {
  loadConfig,
  initModules,
  runPipeline,
  handleError,
  gracefulShutdown,
  processSingleInput,
  processFileInput,
  processDirectoryInput,
  globalState
};

// 运行主函数
main().catch(error => {
  console.error('❌ 未捕获的错误:', error);
  gracefulShutdown();
  process.exit(1);
});