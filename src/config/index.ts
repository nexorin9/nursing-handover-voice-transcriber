/**
 * 配置加载器
 * 支持从 .env 文件、环境变量和默认值加载配置
 */
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 获取项目根目录
const projectRoot = path.resolve(__dirname, '..');

/**
 * 配置项类型
 */
export interface Config {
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
  /** Whisper API 密钥（用于真实语音转文字） */
  whisperApiKey: string;
  /** Whisper API 地址 */
  whisperApiUrl: string;
  /** 调试模式 */
  debug: boolean;
  /** 批量处理线程数 */
  batchConcurrency: number;
  /** 监控目录轮询间隔（毫秒） */
  watchInterval: number;
}

/**
 * 默认配置值
 */
export const defaultConfig: Config = {
  shiftType: '白班',
  department: '内科',
  recorder: '系统自动生成',
  shiftDate: new Date().toISOString().split('T')[0],
  outputFormat: 'json',
  outputDir: path.join(projectRoot, 'output'),
  verbose: false,
  emrDataPath: path.join(projectRoot, 'data', 'mock-emr.json'),
  whisperApiKey: '',
  whisperApiUrl: 'https://api.openai.com/v1/audio/transcriptions',
  debug: false,
  batchConcurrency: 4,
  watchInterval: 300
};

/**
 * 配置管理器类
 */
export class ConfigManager {
  private config: Config;
  private loaded: boolean = false;

  constructor() {
    this.config = { ...defaultConfig };
  }

  /**
   * 从 .env 文件加载配置
   */
  private loadEnvFile(): void {
    const envPath = path.join(projectRoot, '.env');
    if (!fs.existsSync(envPath)) {
      return;
    }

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

        this.applyEnvValue(key, value);
      }
    } catch (error) {
      console.warn('⚠️  读取 .env 文件失败:', error);
    }
  }

  /**
   * 应用环境变量到配置
   */
  private applyEnvValue(key: string, value: string): void {
    switch (key) {
      case 'SHIFT_TYPE':
        if (['白班', '夜班', '通班'].includes(value)) {
          this.config.shiftType = value as '白班' | '夜班' | '通班';
        }
        break;
      case 'DEPARTMENT':
        this.config.department = value;
        break;
      case 'RECORDER':
        this.config.recorder = value;
        break;
      case 'SHIFT_DATE':
        this.config.shiftDate = value;
        break;
      case 'OUTPUT_FORMAT':
        if (['json', 'text', 'html', 'csv'].includes(value)) {
          this.config.outputFormat = value as 'json' | 'text' | 'html' | 'csv';
        }
        break;
      case 'OUTPUT_DIR':
        this.config.outputDir = value;
        break;
      case 'VERBOSE':
        this.config.verbose = value.toLowerCase() === 'true';
        break;
      case 'EMR_DATA_PATH':
        this.config.emrDataPath = value;
        break;
      case 'WHISPER_API_KEY':
        this.config.whisperApiKey = value;
        break;
      case 'WHISPER_API_URL':
        this.config.whisperApiUrl = value;
        break;
      case 'DEBUG':
        this.config.debug = value.toLowerCase() === 'true';
        break;
      case 'BATCH_CONCURRENCY':
        const concurrency = parseInt(value, 10);
        if (!isNaN(concurrency) && concurrency > 0) {
          this.config.batchConcurrency = concurrency;
        }
        break;
      case 'WATCH_INTERVAL':
        const interval = parseInt(value, 10);
        if (!isNaN(interval) && interval > 0) {
          this.config.watchInterval = interval;
        }
        break;
    }
  }

  /**
   * 从环境变量加载配置
   */
  private loadEnvVars(): void {
    // 环境变量覆盖 .env 文件
    if (process.env.SHIFT_TYPE && ['白班', '夜班', '通班'].includes(process.env.SHIFT_TYPE)) {
      this.config.shiftType = process.env.SHIFT_TYPE as '白班' | '夜班' | '通班';
    }
    if (process.env.DEPARTMENT) this.config.department = process.env.DEPARTMENT;
    if (process.env.RECORDER) this.config.recorder = process.env.RECORDER;
    if (process.env.SHIFT_DATE) this.config.shiftDate = process.env.SHIFT_DATE;
    if (process.env.OUTPUT_FORMAT && ['json', 'text', 'html', 'csv'].includes(process.env.OUTPUT_FORMAT)) {
      this.config.outputFormat = process.env.OUTPUT_FORMAT as 'json' | 'text' | 'html' | 'csv';
    }
    if (process.env.OUTPUT_DIR) this.config.outputDir = process.env.OUTPUT_DIR;
    if (process.env.VERBOSE) this.config.verbose = process.env.VERBOSE.toLowerCase() === 'true';
    if (process.env.EMR_DATA_PATH) this.config.emrDataPath = process.env.EMR_DATA_PATH;
    if (process.env.WHISPER_API_KEY) this.config.whisperApiKey = process.env.WHISPER_API_KEY;
    if (process.env.WHISPER_API_URL) this.config.whisperApiUrl = process.env.WHISPER_API_URL;
    if (process.env.DEBUG) this.config.debug = process.env.DEBUG.toLowerCase() === 'true';
    if (process.env.BATCH_CONCURRENCY) {
      const concurrency = parseInt(process.env.BATCH_CONCURRENCY, 10);
      if (!isNaN(concurrency) && concurrency > 0) {
        this.config.batchConcurrency = concurrency;
      }
    }
    if (process.env.WATCH_INTERVAL) {
      const interval = parseInt(process.env.WATCH_INTERVAL, 10);
      if (!isNaN(interval) && interval > 0) {
        this.config.watchInterval = interval;
      }
    }
  }

  /**
   * 加载完整配置
   * 优先级：命令行参数 > 环境变量 > .env 文件 > 默认值
   */
  public load(): Config {
    if (this.loaded) {
      return this.config;
    }

    // 1. 从 .env 文件加载
    this.loadEnvFile();

    // 2. 环境变量覆盖
    this.loadEnvVars();

    this.loaded = true;
    return this.config;
  }

  /**
   * 获取配置项
   */
  public getConfig(): Config {
    if (!this.loaded) {
      this.load();
    }
    return this.config;
  }

  /**
   * 获取单个配置项
   */
  public get<K extends keyof Config>(key: K): Config[K] {
    if (!this.loaded) {
      this.load();
    }
    return this.config[key];
  }

  /**
   * 设置配置项（运行时覆盖）
   */
  public set<K extends keyof Config>(key: K, value: Config[K]): void {
    this.config[key] = value;
  }

  /**
   * 重置配置到默认值
   */
  public reset(): void {
    this.config = { ...defaultConfig };
    this.loaded = false;
  }

  /**
   * 获取所有配置项（用于调试）
   */
  public getAll(): Config {
    if (!this.loaded) {
      this.load();
    }
    return { ...this.config };
  }
}

// 创建全局配置管理器实例
const globalConfigManager = new ConfigManager();

/**
 * 加载配置（便捷函数）
 */
export function loadConfig(): Config {
  return globalConfigManager.load();
}

/**
 * 获取配置项（便捷函数）
 */
export function getConfig<K extends keyof Config>(key?: K): Config | Config[K] {
  if (!key) {
    return globalConfigManager.getConfig();
  }
  return globalConfigManager.get(key);
}

/**
 * 设置配置项（便捷函数）
 */
export function setConfig<K extends keyof Config>(key: K, value: Config[K]): void {
  globalConfigManager.set(key, value);
}

/**
 * 重置配置（便捷函数）
 */
export function resetConfig(): void {
  globalConfigManager.reset();
}