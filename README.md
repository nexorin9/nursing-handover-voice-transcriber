# 护理交班语音转结构化记录与EMR联动系统

## 项目背景与痛点

护士交班是病房日常运营的核心环节，传统交班依赖口头叙述或手写记录，存在以下痛点：

- **信息断层**：口头交班提及的异常情况，事后难以在EMR中追溯核实
- **风险盲区**：护士长难以快速掌握「口头提到但EMR无记录」的高风险信息缺口
- **效率低下**：交班内容缺乏结构化，后续统计和分析困难
- **核查困难**：EMR记录与口头交班内容的一致性核查依赖人工比对

## 30秒Demo故事线

> 周五夜班，值班护士李姐对着系统说：「3床王阿姨体温38.5℃，刚口服了布洛芬，观察到夜里10点。5床刘叔咳嗽加剧，CT显示肺部感染，已请呼吸科会诊。7床今天手术取消了，患者情绪不稳定，得多安抚。」系统自动转写为结构化记录，并智能匹配到每位患者的EMR档案，自动标记：「王阿姨-体温：口头提到38.5℃，EMR无记录」「刘叔-肺部感染诊断：口头提到，EMR入院诊断未更新」等高风险缺口，辅助护士长掌握病区动态。

## 核心功能

- **语音转结构化**：将护士交班语音/文本自动转换为结构化JSON记录（床位-患者状态-关注事项-待办）
- **EMR智能联动**：自动将口头交班记录与电子病历患者档案交叉核验
- **风险缺口检测**：自动标记「口头提到但EMR无记录」的高风险信息缺口
- **多格式导出**：支持HTML报告、CSV清单、JSON格式导出

## 技术栈

- **语言**：TypeScript
- **运行时**：Node.js
- **核心模块**：NLP槽位提取（正则+词典）、EMR联动匹配、信息缺口检测引擎

## 项目结构

```
nursing-handover-voice-transcriber/
├── src/
│   ├── bin/
│   │   └── cli.ts           # CLI入口
│   ├── modules/            # 核心业务模块
│   ├── types/               # TypeScript类型定义
│   ├── utils/               # 工具函数
│   ├── config/              # 配置管理
│   └── data/                # EMR模拟器
├── data/                    # 示例数据
├── templates/               # HTML模板
├── tests/                   # 单元测试
└── README.md
```

## 安装和运行

```bash
# 安装依赖
npm install

# 编译TypeScript
npm run build

# 运行CLI
npm run cli -- --input data/sample-handover.txt --output ./output

# 交互式模式
npm run cli -- --interactive
```

## CLI参数说明

| 参数 | 说明 |
|------|------|
| `--input, -i` | 输入文件路径（文本或音频） |
| `--output, -o` | 输出目录路径 |
| `--format, -f` | 输出格式：json, html, csv |
| `--verbose, -v` | 显示详细日志 |
| `--watch, -w` | 监控目录新文件并自动处理 |
| `--batch, -b` | 批量处理模式 |
| `--interactive` | 交互式输入模式 |
| `--help` | 显示帮助信息 |
| `--version` | 显示版本号 |

## 输出格式说明

### JSON输出结构

```json
{
  "shiftDate": "2024-01-15",
  "shiftType": "night",
  "handoverEntries": [
    {
      "bedNumber": "3",
      "patientName": "王阿姨",
      "vitalSigns": { "temperature": 38.5 },
      "concernItems": ["体温升高"],
      "diagnosis": "肺部感染待排除",
      "todoItems": ["观察至夜里10点"]
    }
  ],
  "gapItems": [
    {
      "bedNumber": "3",
      "patientName": "王阿姨",
      "gapType": "missing_diagnosis",
      "gapSeverity": "high",
      "description": "口头提到体温38.5℃，EMR无记录"
    }
  ]
}
```

### HTML报告

生成可视化的交班报告页面，包含：
- 床位总览卡片
- 患者详情列表
- 高风险缺口清单
- 可搜索/过滤功能

## 技术实现

1. **语音转文字**：Mock模式（可直接输入文本），支持后续接入Whisper API
2. **NLP槽位提取**：基于正则表达式+医学词典提取床位、患者、诊断、关注事项、待办
3. **EMR联动匹配**：支持按床位号、姓名、模糊匹配三种模式
4. **缺口检测**：检测诊断缺失、检验异常未提及、用药不符等风险项

## 使用场景

- 护士长日常查房：快速掌握病区动态和风险点
- 护理部质控：核查交班记录与EMR一致性
- 值班交接：结构化交班记录便于追溯
- 教学演示：模拟交班场景训练

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
