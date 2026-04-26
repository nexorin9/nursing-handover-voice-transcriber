/**
 * CLI - 护理交班语音转结构化记录与EMR联动系统命令行工具
 */
import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

import { EMRSimulator } from '../data/emr-simulator.js';
import { ShiftRecordBuilder } from '../modules/shift-record-builder.js';
import { HTMLReportGenerator } from '../modules/report-generator.js';
import { CSVExporter } from '../modules/csv-exporter.js';
import type { RecordWithLinks } from '../modules/report-generator.js';
import {
  logger,
  createLogger,
  logPipelineStage,
  logExtractionDetails,
  logLinkResults,
  generateDebugReport,
  debugReportToText,
  type PipelineStage,
  type StageLogEntry
} from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 获取项目根目录
const projectRoot = path.resolve(__dirname, '../..');

/**
 * 创建EMR模拟器（生成模拟数据）
 */
function createEMRSimulator(): EMRSimulator {
  const simulator = new EMRSimulator();
  // 生成10个模拟患者
  simulator.generateMockPatients(10);
  return simulator;
}

/**
 * 显示处理进度条
 */
function progressBar(current: number, total: number, label: string = '处理进度'): string {
  const barLength = 30;
  const percentage = Math.round((current / total) * 100);
  const filledLength = Math.round((barLength * current) / total);
  const filled = '█'.repeat(filledLength);
  const empty = '░'.repeat(barLength - filledLength);
  return `${label}: ${filled}${empty} ${current}/${total} (${percentage}%)`;
}

/**
 * 生成批量处理汇总报告
 */
interface BatchSummary {
  totalFiles: number;
  totalRecords: number;
  totalGaps: number;
  highSeverityGaps: number;
  processingTimeMs: number;
  successCount: number;
  failureCount: number;
  fileResults: Array<{
    fileName: string;
    recordCount: number;
    gapCount: number;
    highSeverityCount: number;
    success: boolean;
    error?: string;
  }>;
}

function generateBatchReport(
  results: Array<{
    record: import('../types/index.js').ShiftRecord;
    linkResults: import('../types/emr-linker.js').BatchLinkResult;
    gapDetection: import('../types/gap-item.js').GapDetectionResult;
  }>,
  startTime: number
): BatchSummary {
  let totalRecords = 0;
  let totalGaps = 0;
  let highSeverityGaps = 0;
  let successCount = 0;
  let failureCount = 0;

  const fileResults = results.map((r, idx) => {
    const recordCount = r.record.entries.length;
    const gapCount = r.gapDetection.totalGaps;
    const highSeverityCount = r.gapDetection.highSeverityGaps;

    totalRecords += recordCount;
    totalGaps += gapCount;
    highSeverityGaps += highSeverityGaps;
    successCount++;
    failureCount;

    return {
      fileName: `file-${idx + 1}.txt`,
      recordCount,
      gapCount,
      highSeverityCount,
      success: true
    };
  });

  return {
    totalFiles: results.length,
    totalRecords,
    totalGaps,
    highSeverityGaps,
    processingTimeMs: Date.now() - startTime,
    successCount,
    failureCount,
    fileResults
  };
}

/**
 * 处理单条文本输入
 */
async function handleSingleMode(
  text: string,
  outputPath: string | undefined,
  format: 'json' | 'text' | 'html' | 'csv',
  verbose: boolean,
  debug: boolean
): Promise<void> {
  const emrSimulator = createEMRSimulator();
  const builder = new ShiftRecordBuilder();
  const debugLog = createLogger('DEBUG');

  // 调试模式设置日志级别
  if (debug) {
    debugLog.info('🔧 调试模式已启用');
    logger.setLevel('debug');
  }

  if (verbose) {
    console.log('📝 处理单条交班记录...');
    console.log(`输入文本: ${text.substring(0, 50)}...`);
  }

  // 记录管道阶段
  if (debug) logPipelineStage('TRANSCRIBE', text, { text });

  const result = await builder.buildFromText(text, emrSimulator);

  if (debug) {
    logExtractionDetails(result.record.entries);
    logLinkResults(result.linkResults);
  }

  // 输出结果
  let output: string;
  switch (format) {
    case 'html': {
      const reportGen = new HTMLReportGenerator();
      const recordWithLinks: RecordWithLinks = {
        record: result.record,
        linkResults: result.linkResults
      };
      output = reportGen.generateFullReport([recordWithLinks], result.gapDetection.gaps);
      break;
    }
    case 'csv': {
      const csvExporter = new CSVExporter();
      output = csvExporter.exportGapList(result.gapDetection.gaps);
      break;
    }
    case 'text': {
      output = builder.toStructuredText(result.record) + '\n\n';
      output += ShiftRecordBuilder.gapDetectionToText(result.gapDetection);
      output += '\n\n';
      output += ShiftRecordBuilder.linkResultsToText(result.linkResults);
      break;
    }
    case 'json':
    default:
      output = builder.toJSON(result.record);
      break;
  }

  if (outputPath) {
    fs.writeFileSync(outputPath, output, 'utf-8');
    console.log(`✅ 结果已保存到: ${outputPath}`);
  } else {
    console.log(output);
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

  // 调试模式生成调试报告
  if (debug && outputPath) {
    const debugReport = generateDebugReport(
      [result.record],
      [result.linkResults],
      result.gapDetection.gaps,
      []
    );
    const debugPath = outputPath + '.debug.json';
    fs.writeFileSync(debugPath, JSON.stringify(debugReport, null, 2), 'utf-8');
    debugLog.info(`🔧 调试报告已保存到: ${debugPath}`);
  }
}

/**
 * 批量处理目录内所有.txt文件
 */
async function batchProcessFromDirectory(
  dirPath: string,
  format: 'json' | 'text' | 'html' | 'csv',
  verbose: boolean,
  debug: boolean
): Promise<Array<{
  record: import('../types/index.js').ShiftRecord;
  linkResults: import('../types/emr-linker.js').BatchLinkResult;
  gapDetection: import('../types/gap-item.js').GapDetectionResult;
}>> {
  const emrSimulator = createEMRSimulator();
  const builder = new ShiftRecordBuilder();
  const debugLog = createLogger('DEBUG');

  // 调试模式设置日志级别
  if (debug) {
    debugLog.info('🔧 调试模式已启用');
    logger.setLevel('debug');
  }

  if (verbose) {
    console.log(`📁 批量处理模式: ${dirPath}`);
  }

  // 读取输入目录下的所有txt文件
  const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.txt'));

  if (files.length === 0) {
    console.log('❌ 未找到任何 .txt 文件');
    return [];
  }

  console.log(`📋 找到 ${files.length} 个文件待处理`);

  const results: Array<{
    record: import('../types/index.js').ShiftRecord;
    linkResults: import('../types/emr-linker.js').BatchLinkResult;
    gapDetection: import('../types/gap-item.js').GapDetectionResult;
  }> = [];

  const startTime = Date.now();

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const filePath = path.join(dirPath, file);
    const text = fs.readFileSync(filePath, 'utf-8').trim();

    if (verbose) {
      console.log(`[${i + 1}/${files.length}] 处理: ${file}`);
    } else {
      // 显示进度条
      process.stdout.write(`\r${progressBar(i + 1, files.length)}`);
    }

    try {
      const result = await builder.buildFromText(text, emrSimulator);
      results.push(result);

      if (debug) {
        debugLog.debug(`处理完成: ${file}, 条目: ${result.record.entries.length}, 缺口: ${result.gapDetection.totalGaps}`);
      }
    } catch (error) {
      console.error(`\n❌ 处理文件失败: ${file}`);
      console.error(`   错误: ${error}`);
      // 即使失败也添加一个失败占位符
      results.push({
        record: {
          recordId: `FAILED-${file}`,
          shiftType: '白班',
          shiftDate: new Date().toISOString().split('T')[0],
          department: '未知',
          recorder: '系统',
          entries: [],
          createdAt: new Date().toISOString()
        },
        linkResults: {
          total: 0,
          matched: 0,
          unmatched: 0,
          results: []
        },
        gapDetection: {
          recordId: `FAILED-${file}`,
          totalGaps: 0,
          highSeverityGaps: 0,
          summary: '',
          gaps: []
        }
      });
    }

    // 每处理一个文件输出进度
    process.stdout.write(`\r${progressBar(i + 1, files.length)}`);
  }

  console.log(`\n✅ 处理完成! 共 ${files.length} 条记录`);

  return results;
}

/**
 * 生成批量处理汇总报告（JSON格式）
 */
function generateBatchReportJSON(summary: BatchSummary): string {
  const lines: string[] = [];
  lines.push('═'.repeat(60));
  lines.push('批量处理汇总报告');
  lines.push('═'.repeat(60));
  lines.push(`总文件数: ${summary.totalFiles}`);
  lines.push(`总记录数: ${summary.totalRecords}`);
  lines.push(`总缺口数: ${summary.totalGaps}`);
  lines.push(`高危缺口: ${summary.highSeverityGaps}`);
  lines.push(`处理耗时: ${(summary.processingTimeMs / 1000).toFixed(2)}秒`);
  lines.push(`成功率: ${((summary.successCount / summary.totalFiles) * 100).toFixed(1)}%`);
  lines.push('─'.repeat(60));

  lines.push('\n【各文件处理结果】');
  for (const fr of summary.fileResults) {
    const status = fr.success ? '✓' : '✗';
    lines.push(`  ${status} ${fr.fileName}: ${fr.recordCount}条记录, ${fr.gapCount}个缺口`);
    if (fr.error) {
      lines.push(`     错误: ${fr.error}`);
    }
  }

  lines.push('\n' + '═'.repeat(60));

  return lines.join('\n');
}

/**
 * 批量处理文件
 */
async function handleBatchMode(
  inputPath: string,
  outputDir: string,
  format: 'json' | 'text' | 'html' | 'csv',
  verbose: boolean,
  debug: boolean
): Promise<void> {
  const startTime = Date.now();
  const results = await batchProcessFromDirectory(inputPath, format, verbose, debug);

  if (results.length === 0) {
    console.log('⚠️  没有处理任何文件');
    return;
  }

  // 确保输出目录存在
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // 生成汇总
  let totalGaps = 0;
  let highSeverityGaps = 0;
  for (const r of results) {
    totalGaps += r.gapDetection.totalGaps;
    highSeverityGaps += r.gapDetection.highSeverityGaps;
  }

  // 根据格式导出
  let outputFilePath: string;
  switch (format) {
    case 'html': {
      outputFilePath = path.join(outputDir, `batch-report.html`);
      const reportGen = new HTMLReportGenerator();
      const recordsWithLinks = results.map(r => ({
        record: r.record,
        linkResults: r.linkResults
      }));
      const output = reportGen.generateFullReport(recordsWithLinks, []);
      fs.writeFileSync(outputFilePath, output, 'utf-8');
      break;
    }
    case 'text': {
      outputFilePath = path.join(outputDir, `batch-report.txt`);
      const lines: string[] = [];
      const builder = new ShiftRecordBuilder();
      for (const r of results) {
        lines.push(builder.toStructuredText(r.record));
        lines.push(ShiftRecordBuilder.linkResultsToText(r.linkResults));
        lines.push('\n' + '═'.repeat(50) + '\n');
      }
      fs.writeFileSync(outputFilePath, lines.join('\n'), 'utf-8');
      break;
    }
    case 'json':
    default: {
      outputFilePath = path.join(outputDir, `batch-report.json`);
      const jsonOutput = JSON.stringify(results.map(r => r.record), null, 2);
      fs.writeFileSync(outputFilePath, jsonOutput, 'utf-8');
      break;
    }
  }

  console.log(`📄 报告已保存到: ${outputFilePath}`);
  console.log(`\n📊 统计:`);
  console.log(`   - 总记录数: ${results.length}`);
  console.log(`   - 信息缺口: ${totalGaps} 个`);
  console.log(`   - 高危缺口: ${highSeverityGaps} 个`);

  // 生成汇总报告
  const summary: BatchSummary = {
    totalFiles: results.length,
    totalRecords: results.reduce((sum, r) => sum + r.record.entries.length, 0),
    totalGaps,
    highSeverityGaps,
    processingTimeMs: Date.now() - startTime,
    successCount: results.filter(r => !r.record.recordId.startsWith('FAILED-')).length,
    failureCount: results.filter(r => r.record.recordId.startsWith('FAILED-')).length,
    fileResults: results.map((r, idx) => ({
      fileName: `file-${idx + 1}.txt`,
      recordCount: r.record.entries.length,
      gapCount: r.gapDetection.totalGaps,
      highSeverityCount: r.gapDetection.highSeverityGaps,
      success: !r.record.recordId.startsWith('FAILED-'),
      error: r.record.recordId.startsWith('FAILED-') ? '处理失败' : undefined
    }))
  };

  // 保存汇总报告为文本
  const summaryPath = path.join(outputDir, `batch-summary.txt`);
  fs.writeFileSync(summaryPath, generateBatchReportJSON(summary), 'utf-8');
  console.log(`📋 汇总报告已保存到: ${summaryPath}`);

  if (verbose) {
    console.log(`\n⏱️  总处理耗时: ${(summary.processingTimeMs / 1000).toFixed(2)}秒`);
    console.log(`📈 平均每文件: ${(summary.processingTimeMs / results.length / 1000).toFixed(2)}秒`);
  }
}

/**
 * 监控目录新文件并自动处理
 */
async function watchDirectoryAndProcess(
  dirPath: string,
  format: 'json' | 'text' | 'html' | 'csv',
  verbose: boolean,
  debug: boolean
): Promise<void> {
  const emrSimulator = createEMRSimulator();
  const builder = new ShiftRecordBuilder();
  const debugLog = createLogger('DEBUG');

  // 已处理文件集合（用于去重）
  const processedFiles = new Set<string>();

  // 确保目录存在
  if (!fs.existsSync(dirPath)) {
    console.error(`❌ 目录不存在: ${dirPath}`);
    return;
  }

  console.log(`👀 实时监控模式已启用: ${dirPath}`);
  console.log('   按 Ctrl+C 退出\n');

  // 获取初始文件列表
  const initialFiles = fs.readdirSync(dirPath).filter(f => f.endsWith('.txt'));
  initialFiles.forEach(f => processedFiles.add(path.join(dirPath, f)));

  if (verbose) {
    console.log(`📋 初始已存在 ${initialFiles.length} 个文件（将跳过）`);
  }

  /**
   * 处理单个新文件
   */
  async function autoProcessNewFile(filePath: string): Promise<void> {
    // 简单去重：检查是否已处理
    if (processedFiles.has(filePath)) {
      return;
    }
    processedFiles.add(filePath);

    const fileName = path.basename(filePath);

    if (verbose) {
      console.log(`\n🆕 检测到新文件: ${fileName}`);
    } else {
      process.stdout.write(`\n🆕 新文件: ${fileName}`);
    }

    try {
      const text = fs.readFileSync(filePath, 'utf-8').trim();
      const result = await builder.buildFromText(text, emrSimulator);

      // 生成输出文件名
      const ext = format === 'html' ? '.html' : format === 'text' ? '.txt' : '.json';
      const baseName = path.basename(filePath, '.txt');
      const outputPath = path.join(dirPath, `${baseName}-report${ext}`);

      let output: string;
      switch (format) {
        case 'html': {
          const reportGen = new HTMLReportGenerator();
          const recordWithLinks: RecordWithLinks = {
            record: result.record,
            linkResults: result.linkResults
          };
          output = reportGen.generateFullReport([recordWithLinks], result.gapDetection.gaps);
          break;
        }
        case 'text': {
          output = builder.toStructuredText(result.record) + '\n\n';
          output += ShiftRecordBuilder.gapDetectionToText(result.gapDetection);
          output += '\n\n';
          output += ShiftRecordBuilder.linkResultsToText(result.linkResults);
          break;
        }
        default:
          output = builder.toJSON(result.record);
      }

      fs.writeFileSync(outputPath, output, 'utf-8');

      if (verbose) {
        console.log(`   ✅ 已生成报告: ${outputPath}`);
        console.log(`   📊 缺口检测: ${result.gapDetection.totalGaps} 个`);
      } else {
        process.stdout.write(' ✅');
      }
    } catch (error) {
      if (verbose) {
        console.error(`   ❌ 处理失败: ${error}`);
      } else {
        process.stdout.write(' ❌');
      }
    }
  }

  // 启动定时器，用于批量检测
  let pendingFiles: string[] = [];
  let timer: NodeJS.Timeout | null = null;

  const processPending = async () => {
    if (pendingFiles.length === 0) return;
    const files = [...pendingFiles];
    pendingFiles = [];
    for (const file of files) {
      await autoProcessNewFile(file);
    }
  };

  // 使用 fs.watch 监控目录变化
  let watcher: fs.FSWatcher | null = null;

  try {
    watcher = fs.watch(dirPath, { persistent: false }, (eventType, filename) => {
      if (!filename || !filename.endsWith('.txt')) {
        return;
      }

      const filePath = path.join(dirPath, filename);

      // 避免重复处理（300ms内的重复事件）
      if (processedFiles.has(filePath + '-pending')) {
        return;
      }

      // 标记为待处理
      processedFiles.add(filePath + '-pending');
      pendingFiles.push(filePath);

      // 防抖：300ms 后批量处理
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        processPending().then(() => {
          // 移除 pending 标记
          processedFiles.delete(filePath + '-pending');
        });
      }, 300);
    });

    watcher.on('error', (error) => {
      console.error(`\n❌ 监控出错: ${error.message}`);
    });

    // 保持进程运行
    await new Promise(() => {});

  } catch (error: any) {
    if (error.code === 'ENOENT') {
      console.error(`❌ 无法访问目录: ${dirPath}`);
    } else if (error.code === 'EACCES') {
      console.error(`❌ 没有目录访问权限: ${dirPath}`);
    } else {
      console.error(`❌ 启动监控失败: ${error.message}`);
    }
  } finally {
    if (watcher) {
      watcher.close();
    }
    if (timer) {
      clearTimeout(timer);
    }
  }
}

/**
 * 交互式输入模式
 */
async function handleInteractiveMode(): Promise<void> {
  const emrSimulator = createEMRSimulator();
  const builder = new ShiftRecordBuilder();

  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║     护理交班语音转结构化记录与EMR联动系统 - 交互模式       ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('请输入交班内容（输入空行结束输入）:\n');

  const readline = await import('readline');

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const prompt = (): Promise<string> => new Promise(resolve => {
    rl.question('> ', answer => {
      resolve(answer);
    });
  });

  // 读取多行输入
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
    return;
  }

  const text = lines.join('\n');
  console.log('\n🔄 处理中...\n');

  const result = await builder.buildFromText(text, emrSimulator);

  console.log('\n📋 交班记录:');
  console.log(builder.toStructuredText(result.record));

  console.log('\n📊 EMR联动结果:');
  console.log(ShiftRecordBuilder.linkResultsToText(result.linkResults));

  console.log('\n🔍 缺口检测:');
  console.log(ShiftRecordBuilder.gapDetectionToText(result.gapDetection));
}

/**
 * 主函数
 */
async function main(): Promise<void> {
  const program = new Command();

  program
    .name('nursing-handover')
    .description('护理交班语音转结构化记录与EMR联动系统')
    .version('1.0.0');

  program
    .option('-i, --input <path>', '输入文件路径或目录路径')
    .option('-o, --output <path>', '输出文件路径')
    .option('-f, --format <format>', '输出格式: json, text, html', 'json')
    .option('-b, --batch', '批量处理模式（强制，即使输入是单个文件）')
    .option('-v, --verbose', '详细输出模式')
    .option('-d, --debug', '调试模式（生成调试报告）')
    .option('-w, --watch', '实时监控目录新文件')
    .option('--interactive', '交互式输入模式')
    .action(async (options) => {
      try {
        if (options.interactive) {
          await handleInteractiveMode();
          return;
        }

        if (!options.input) {
          console.error('❌ 请指定输入路径 (--input)');
          console.log('使用 --help 查看更多选项');
          process.exit(1);
        }

        const inputPath = options.input;
        const outputPath = options.output;
        const format = options.format as 'json' | 'text' | 'html';
        const verbose = options.verbose || false;
        const debug = options.debug || false;
        const batchMode = options.batch || false;
        const watchMode = options.watch || false;

        // 实时监控模式
        if (watchMode) {
          if (!fs.existsSync(inputPath) || !fs.statSync(inputPath).isDirectory()) {
            console.error('❌ --watch 模式需要指定一个目录路径');
            process.exit(1);
          }
          await watchDirectoryAndProcess(inputPath, format, verbose, debug);
          return;
        }

        // 判断是文件还是目录，或者强制批量模式
        const stats = fs.statSync(inputPath);

        if (batchMode || stats.isDirectory()) {
          // 批量处理目录
          const outputDir = outputPath || path.join(inputPath, '../output');
          await handleBatchMode(inputPath, outputDir, format, verbose, debug);
        } else {
          // 单文件处理
          const text = fs.readFileSync(inputPath, 'utf-8').trim();
          await handleSingleMode(text, outputPath, format, verbose, debug);
        }
      } catch (error) {
        console.error('❌ 执行出错:', error);
        process.exit(1);
      }
    });

  await program.parseAsync(process.argv);
}

// 运行
main().catch(console.error);

export { main };