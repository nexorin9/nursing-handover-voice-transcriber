/**
 * 语音转文字模块（Mock实现）
 * 支持直接文本输入和模拟语音转写
 */

import { TranscriptionResult } from '../types/index.js';

/**
 * 语音转文字转录器类（Mock实现）
 */
export class VoiceTranscriber {
  private mockMode: boolean;

  constructor(mockMode: boolean = true) {
    this.mockMode = mockMode;
  }

  /**
   * Mock Whisper API - 直接返回输入文本
   * 在真实环境中，这里会调用 Whisper API 进行语音转文字
   */
  async mockWhisperAPI(text: string): Promise<{ text: string; confidence: number }> {
    // 模拟API延迟
    await new Promise(resolve => setTimeout(resolve, 100));
    return {
      text: text,
      confidence: 0.95 // Mock模式假设高置信度
    };
  }

  /**
   * 从文本直接转写（Mock模式）
   * 适用于：已有文本内容、或语音无法获取时直接输入
   */
  async transcribeFromText(input: string): Promise<TranscriptionResult> {
    const result = await this.mockWhisperAPI(input);
    return {
      text: result.text,
      confidence: result.confidence,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * 从音频文件加载并转写
   * 在Mock模式下，读取本地音频文件路径并记录（实际不会真正转写音频）
   */
  async loadAudioFile(path: string): Promise<TranscriptionResult> {
    // 检查文件是否存在（Mock阶段只做路径记录）
    if (!path || path.trim() === '') {
      throw new Error('音频文件路径不能为空');
    }

    // Mock实现：记录文件路径，返回提示信息
    // 真实环境会调用 Whisper API 进行音频转文字
    const mockText = `[音频文件]: ${path}\n[Mock模式提示]: 真实环境需接入 Whisper API 进行语音转文字`;

    return {
      text: mockText,
      confidence: 0.9,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * 批量处理多个文本输入
   */
  async transcribeBatch(inputs: string[]): Promise<TranscriptionResult[]> {
    const results: TranscriptionResult[] = [];
    for (const input of inputs) {
      const result = await this.transcribeFromText(input);
      results.push(result);
    }
    return results;
  }

  /**
   * 获取Mock模式状态
   */
  isMockMode(): boolean {
    return this.mockMode;
  }
}

export default VoiceTranscriber;