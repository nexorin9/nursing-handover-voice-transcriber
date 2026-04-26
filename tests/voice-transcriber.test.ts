/**
 * 语音转文字模块测试
 */
import { VoiceTranscriber } from '../src/modules/voice-transcriber.js';

describe('VoiceTranscriber', () => {
  let transcriber: VoiceTranscriber;

  beforeEach(() => {
    transcriber = new VoiceTranscriber(true);
  });

  test('mockWhisperAPI 应返回输入文本', async () => {
    const input = '3床张三，发热38.5度';
    const result = await transcriber.mockWhisperAPI(input);

    expect(result.text).toBe(input);
    expect(result.confidence).toBe(0.95);
  });

  test('transcribeFromText 应返回转写结果', async () => {
    const input = '5床李四，血压偏高';
    const result = await transcriber.transcribeFromText(input);

    expect(result.text).toBe(input);
    expect(result.confidence).toBe(0.95);
    expect(result.timestamp).toBeDefined();
  });

  test('loadAudioFile 对空路径应抛出错误', async () => {
    await expect(transcriber.loadAudioFile('')).rejects.toThrow('音频文件路径不能为空');
  });

  test('loadAudioFile 对有效路径应返回结果', async () => {
    const result = await transcriber.loadAudioFile('/path/to/audio.wav');

    expect(result.text).toContain('/path/to/audio.wav');
    expect(result.confidence).toBe(0.9);
  });

  test('transcribeBatch 应批量处理多个文本', async () => {
    const inputs = ['床位1患者A', '床位2患者B', '床位3患者C'];
    const results = await transcriber.transcribeBatch(inputs);

    expect(results).toHaveLength(3);
    expect(results[0].text).toBe('床位1患者A');
    expect(results[1].text).toBe('床位2患者B');
    expect(results[2].text).toBe('床位3患者C');
  });

  test('isMockMode 应返回 true', () => {
    expect(transcriber.isMockMode()).toBe(true);
  });
});
