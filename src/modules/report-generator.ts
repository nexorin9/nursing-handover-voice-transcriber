/**
 * HTML报告生成器
 * 生成可视化HTML报告页面
 */
import type { ShiftRecord, HandoverEntry } from '../types/index.js';
import type { GapItem } from '../types/gap-item.js';
import type { LinkResult } from '../types/emr-linker.js';
import type { BatchLinkResult } from '../types/emr-linker.js';

/**
 * 报告生成器配置
 */
export interface ReportGeneratorOptions {
  /** 报告标题 */
  title?: string;
  /** 医院/科室名称 */
  hospitalName?: string;
  /** 主题色（CSS颜色值） */
  themeColor?: string;
}

/**
 * ShiftRecord + LinkResult 的组合数据
 */
export interface RecordWithLinks {
  record: ShiftRecord;
  linkResults: BatchLinkResult;
}

/**
 * HTMLReportGenerator 类
 * 生成可视化HTML报告页面
 */
export class HTMLReportGenerator {
  private defaultTitle: string;
  private defaultHospitalName: string;
  private defaultThemeColor: string;

  constructor(options?: ReportGeneratorOptions) {
    this.defaultTitle = options?.title || '护理交班报告';
    this.defaultHospitalName = options?.hospitalName || '某医院内科病区';
    this.defaultThemeColor = options?.themeColor || '#2563eb';
  }

  /**
   * 生成完整报告HTML
   * @param recordsWithLinks 交班记录与匹配置信度列表
   * @param gapItems 缺口列表
   * @param outputPath 输出文件路径（可选）
   */
  generateFullReport(
    recordsWithLinks: RecordWithLinks[],
    gapItems: GapItem[],
    outputPath?: string
  ): string {
    const html = this.generateReportHTML(recordsWithLinks, gapItems);

    if (outputPath) {
      const fs = require('fs');
      fs.writeFileSync(outputPath, html, 'utf-8');
    }

    return html;
  }

  /**
   * 生成报告HTML（内部使用）
   */
  generateReportHTML(
    recordsWithLinks: RecordWithLinks[],
    gapItems: GapItem[]
  ): string {
    const overviewHTML = this.generateOverviewHTML(recordsWithLinks);
    const gapListHTML = this.generateGapListHTML(gapItems);
    const navigationHTML = this.generateNavigationHTML();
    const css = this.injectCSS();
    const js = this.injectJS();

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.defaultTitle}</title>
  <link rel="stylesheet" href="templates/styles.css">
  <style>${css}</style>
</head>
<body>
  <div class="report-container">
    <header class="report-header">
      ${navigationHTML}
      <h1>${this.defaultTitle}</h1>
      <p class="subtitle">${this.defaultHospitalName} | ${new Date().toLocaleDateString('zh-CN')}</p>
    </header>

    <nav class="tab-nav">
      <button class="tab-btn active" data-tab="overview">总览</button>
      <button class="tab-btn" data-tab="gaps">缺口清单</button>
      <button class="tab-btn" data-tab="details">床位详情</button>
    </nav>

    <main class="report-content">
      <section id="overview-section" class="tab-content active">
        ${overviewHTML}
      </section>

      <section id="gaps-section" class="tab-content">
        ${gapListHTML}
      </section>

      <section id="details-section" class="tab-content">
        ${this.generateAllBedDetailsHTML(recordsWithLinks)}
      </section>
    </main>

    <footer class="report-footer">
      <p>生成时间: ${new Date().toLocaleString('zh-CN')}</p>
      <p>护理交班语音转结构化记录与EMR联动系统</p>
    </footer>
  </div>

  <script>${js}</script>
</body>
</html>`;
  }

  /**
   * 生成总览页面
   */
  generateOverviewHTML(recordsWithLinks: RecordWithLinks[]): string {
    let totalEntries = 0;
    let totalGaps = 0;
    let highSeverityGaps = 0;
    const bedSummary: Record<string, { entries: number; matched: number }> = {};

    for (const { record, linkResults } of recordsWithLinks) {
      for (const entry of record.entries) {
        totalEntries++;
        const bed = entry.bedNumber || '未知';
        if (!bedSummary[bed]) {
          bedSummary[bed] = { entries: 0, matched: 0 };
        }
        bedSummary[bed].entries++;
      }

      for (const result of linkResults.results) {
        if (result.isMatched) {
          const bed = result.entry.bedNumber || '未知';
          if (bedSummary[bed]) {
            bedSummary[bed].matched++;
          }
        }
      }
    }

    // 统计数据
    const statsHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <h3>交班记录</h3>
          <p class="stat-value">${recordsWithLinks.length}</p>
          <p class="stat-label">条</p>
        </div>
        <div class="stat-card">
          <h3>交班条目</h3>
          <p class="stat-value">${totalEntries}</p>
          <p class="stat-label">条</p>
        </div>
        <div class="stat-card">
          <h3>信息缺口</h3>
          <p class="stat-value">${totalGaps}</p>
          <p class="stat-label">个</p>
        </div>
        <div class="stat-card ${highSeverityGaps > 0 ? 'high-risk' : ''}">
          <h3>高危缺口</h3>
          <p class="stat-value">${highSeverityGaps}</p>
          <p class="stat-label">个</p>
        </div>
      </div>
    `;

    // 床位汇总表格
    const bedRows = Object.entries(bedSummary).map(([bed, data]) => `
      <tr>
        <td>${bed}</td>
        <td>${data.entries}</td>
        <td>${data.matched}</td>
        <td>${data.entries > 0 ? Math.round((data.matched / data.entries) * 100) : 0}%</td>
      </tr>
    `).join('');

    const bedTableHTML = `
      <div class="section-card">
        <h2>床位汇总</h2>
        <table class="data-table">
          <thead>
            <tr>
              <th>床位</th>
              <th>交班条目</th>
              <th>已匹配</th>
              <th>匹配率</th>
            </tr>
          </thead>
          <tbody>${bedRows}</tbody>
        </table>
      </div>
    `;

    // 记录列表
    const recordCards = recordsWithLinks.map(({ record }) => `
      <div class="record-card">
        <h3>${record.shiftType} | ${record.department}</h3>
        <p class="record-meta">日期: ${record.shiftDate} | 记录人: ${record.recorder}</p>
        <p class="record-entries">${record.entries.length} 条交班条目</p>
      </div>
    `).join('');

    const recordsHTML = `
      <div class="section-card">
        <h2>交班记录列表</h2>
        <div class="record-list">${recordCards}</div>
      </div>
    `;

    return statsHTML + bedTableHTML + recordsHTML;
  }

  /**
   * 生成单个床位详情页面
   */
  generateBedDetailHTML(bedNumber: string, record: ShiftRecord, linkResults: BatchLinkResult): string {
    const entry = record.entries.find(e => e.bedNumber === bedNumber);
    const linkResult = linkResults.results.find(r => r.entry.bedNumber === bedNumber);

    const entryHTML = entry ? `
      <div class="detail-section">
        <h3>交班内容</h3>
        <ul class="detail-list">
          ${entry.patientName ? `<li><strong>患者:</strong> ${entry.patientName}</li>` : ''}
          ${entry.diagnosis && entry.diagnosis.length > 0 ? `<li><strong>诊断:</strong> ${entry.diagnosis.join('、')}</li>` : ''}
          ${entry.concernItems && entry.concernItems.length > 0 ? `<li><strong>关注:</strong> ${entry.concernItems.join('、')}</li>` : ''}
          ${entry.todoItems && entry.todoItems.length > 0 ? `<li><strong>待办:</strong> ${entry.todoItems.join('、')}</li>` : ''}
        </ul>
      </div>
    ` : '<p class="no-data">无交班记录</p>';

    const matchHTML = linkResult ? `
      <div class="detail-section">
        <h3>EMR匹配</h3>
        <p><strong>状态:</strong> ${linkResult.isMatched ? '✓ 已匹配' : '✗ 未匹配'}</p>
        <p><strong>策略:</strong> ${linkResult.matchStrategy}</p>
        <p><strong>置信度:</strong> ${linkResult.confidence.score}%</p>
        ${linkResult.isMatched && linkResult.matchedPatient ? `
          <p><strong>匹配患者:</strong> ${linkResult.matchedPatient.patientName}</p>
          <p><strong>科室:</strong> ${linkResult.matchedPatient.department}</p>
        ` : ''}
      </div>
    ` : '';

    return `
      <div class="bed-detail-card">
        <h2>床位 ${bedNumber}</h2>
        ${entryHTML}
        ${matchHTML}
      </div>
    `;
  }

  /**
   * 生成所有床位详情的HTML
   */
  generateAllBedDetailsHTML(recordsWithLinks: RecordWithLinks[]): string {
    const bedDetails: string[] = [];

    for (const { record, linkResults } of recordsWithLinks) {
      const beds = [...new Set(record.entries.map(e => e.bedNumber).filter(Boolean))];
      for (const bed of beds) {
        if (bed) {
          bedDetails.push(this.generateBedDetailHTML(bed, record, linkResults));
        }
      }
    }

    return bedDetails.length > 0
      ? bedDetails.join('\n')
      : '<p class="no-data">无床位详情数据</p>';
  }

  /**
   * 生成缺口清单页面
   */
  generateGapListHTML(gapItems: GapItem[]): string {
    if (gapItems.length === 0) {
      return `
        <div class="no-gaps">
          <h2>信息缺口检测结果</h2>
          <div class="success-message">
            <p>✓ 未检测到信息缺口</p>
            <p>口头交班内容与EMR记录一致</p>
          </div>
        </div>
      `;
    }

    // 按严重程度分组
    const highSeverity = gapItems.filter(g => g.gapSeverity === '高危');
    const mediumSeverity = gapItems.filter(g => g.gapSeverity === '中危');
    const lowSeverity = gapItems.filter(g => g.gapSeverity === '低危');

    const gapRows = gapItems.map(gap => `
      <tr class="severity-${gap.gapSeverity === '高危' ? 'high' : gap.gapSeverity === '中危' ? 'medium' : 'low'}">
        <td>${gap.bedNumber || '-'}</td>
        <td>${gap.patientName || '-'}</td>
        <td><span class="category-badge">${gap.gapCategory}</span></td>
        <td><span class="severity-badge severity-${gap.gapSeverity === '高危' ? 'high' : gap.gapSeverity === '中危' ? 'medium' : 'low'}">${gap.gapSeverity}</span></td>
        <td>${gap.description}</td>
        <td><button class="detail-btn" data-gap-id="${gap.gapId}">查看</button></td>
      </tr>
    `).join('');

    return `
      <div class="gaps-summary">
        <h2>信息缺口检测结果</h2>
        <div class="stats-row">
          <div class="stat-item ${highSeverity.length > 0 ? 'high-risk' : ''}">
            <span class="stat-num">${highSeverity.length}</span>
            <span class="stat-lbl">高危</span>
          </div>
          <div class="stat-item ${mediumSeverity.length > 0 ? 'medium-risk' : ''}">
            <span class="stat-num">${mediumSeverity.length}</span>
            <span class="stat-lbl">中危</span>
          </div>
          <div class="stat-item">
            <span class="stat-num">${lowSeverity.length}</span>
            <span class="stat-lbl">低危</span>
          </div>
          <div class="stat-item total">
            <span class="stat-num">${gapItems.length}</span>
            <span class="stat-lbl">总计</span>
          </div>
        </div>
      </div>

      <div class="section-card">
        <h3>缺口清单</h3>
        <table class="data-table" id="gaps-table">
          <thead>
            <tr>
              <th>床位</th>
              <th>患者</th>
              <th>类别</th>
              <th>严重程度</th>
              <th>描述</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>${gapRows}</tbody>
        </table>
      </div>

      <div class="gap-details-modal" id="gap-modal" style="display: none;">
        <div class="modal-content">
          <span class="close-btn">&times;</span>
          <div id="gap-detail-content"></div>
        </div>
      </div>
    `;
  }

  /**
   * 生成单个缺口详情
   */
  generateGapDetailHTML(gapItem: GapItem): string {
    return `
      <div class="gap-detail">
        <h2>缺口详情</h2>
        <table class="detail-table">
          <tr>
            <th>缺口ID</th>
            <td>${gapItem.gapId}</td>
          </tr>
          <tr>
            <th>床位</th>
            <td>${gapItem.bedNumber || '-'}</td>
          </tr>
          <tr>
            <th>患者</th>
            <td>${gapItem.patientName || '-'}</td>
          </tr>
          <tr>
            <th>类别</th>
            <td><span class="category-badge">${gapItem.gapCategory}</span></td>
          </tr>
          <tr>
            <th>严重程度</th>
            <td><span class="severity-badge severity-${gapItem.gapSeverity === '高危' ? 'high' : gapItem.gapSeverity === '中危' ? 'medium' : 'low'}">${gapItem.gapSeverity}</span></td>
          </tr>
          <tr>
            <th>描述</th>
            <td>${gapItem.description}</td>
          </tr>
          ${gapItem.verbalMention ? `
          <tr>
            <th>口头提到</th>
            <td>${gapItem.verbalMention}</td>
          </tr>
          ` : ''}
          ${gapItem.emrRecord ? `
          <tr>
            <th>EMR记录</th>
            <td>${gapItem.emrRecord}</td>
          </tr>
          ` : ''}
          ${gapItem.discrepancyDetail ? `
          <tr>
            <th>差异详情</th>
            <td>${gapItem.discrepancyDetail}</td>
          </tr>
          ` : ''}
          ${gapItem.suggestedAction ? `
          <tr>
            <th>建议措施</th>
            <td>${gapItem.suggestedAction}</td>
          </tr>
          ` : ''}
          <tr>
            <th>检测时间</th>
            <td>${new Date(gapItem.detectedAt).toLocaleString('zh-CN')}</td>
          </tr>
        </table>
      </div>
    `;
  }

  /**
   * 生成导航栏
   */
  generateNavigationHTML(): string {
    return `
      <div class="nav-brand">
        <span class="brand-icon">🏥</span>
        <span class="brand-text">护理交班报告</span>
      </div>
    `;
  }

  /**
   * 注入CSS样式
   * 优先读取外部 styles.css，追加内联覆盖样式
   */
  injectCSS(): string {
    // 尝试读取外部样式文件
    let externalCSS = '';
    try {
      const fs = require('fs');
      const path = require('path');
      const stylesPath = path.join(process.cwd(), 'templates', 'styles.css');
      if (fs.existsSync(stylesPath)) {
        externalCSS = fs.readFileSync(stylesPath, 'utf-8');
      }
    } catch (e) {
      // 降级到内联样式
    }

    const inlineCSS = `
      :root {
        --primary-color: ${this.defaultThemeColor};
        --high-risk-color: #dc2626;
        --medium-risk-color: #f59e0b;
        --low-risk-color: #22c55e;
        --bg-color: #f8fafc;
        --card-bg: #ffffff;
        --text-primary: #1e293b;
        --text-secondary: #64748b;
        --border-color: #e2e8f0;
      }

      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }

      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
        background-color: var(--bg-color);
        color: var(--text-primary);
        line-height: 1.6;
      }

      .report-container {
        max-width: 1200px;
        margin: 0 auto;
        padding: 20px;
      }

      .report-header {
        background: linear-gradient(135deg, var(--primary-color), #1e40af);
        color: white;
        padding: 30px;
        border-radius: 12px;
        margin-bottom: 20px;
      }

      .nav-brand {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 15px;
      }

      .brand-icon {
        font-size: 24px;
      }

      .brand-text {
        font-size: 18px;
        font-weight: 600;
      }

      .report-header h1 {
        font-size: 28px;
        margin-bottom: 8px;
      }

      .subtitle {
        font-size: 14px;
        opacity: 0.9;
      }

      .tab-nav {
        display: flex;
        gap: 10px;
        margin-bottom: 20px;
        background: var(--card-bg);
        padding: 10px;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
      }

      .tab-btn {
        flex: 1;
        padding: 12px 20px;
        border: none;
        background: transparent;
        color: var(--text-secondary);
        font-size: 15px;
        font-weight: 500;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.2s;
      }

      .tab-btn:hover {
        background: var(--bg-color);
      }

      .tab-btn.active {
        background: var(--primary-color);
        color: white;
      }

      .tab-content {
        display: none;
      }

      .tab-content.active {
        display: block;
      }

      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 15px;
        margin-bottom: 20px;
      }

      .stat-card {
        background: var(--card-bg);
        padding: 20px;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        text-align: center;
      }

      .stat-card h3 {
        font-size: 14px;
        color: var(--text-secondary);
        margin-bottom: 8px;
      }

      .stat-value {
        font-size: 36px;
        font-weight: 700;
        color: var(--primary-color);
      }

      .stat-label {
        font-size: 12px;
        color: var(--text-secondary);
      }

      .stat-card.high-risk .stat-value {
        color: var(--high-risk-color);
      }

      .section-card {
        background: var(--card-bg);
        padding: 20px;
        border-radius: 8px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        margin-bottom: 20px;
      }

      .section-card h2, .section-card h3 {
        font-size: 18px;
        margin-bottom: 15px;
        color: var(--text-primary);
      }

      .data-table {
        width: 100%;
        border-collapse: collapse;
      }

      .data-table th, .data-table td {
        padding: 12px;
        text-align: left;
        border-bottom: 1px solid var(--border-color);
      }

      .data-table th {
        background: var(--bg-color);
        font-weight: 600;
        font-size: 13px;
        color: var(--text-secondary);
      }

      .data-table tr:hover {
        background: var(--bg-color);
      }

      .severity-high {
        background-color: #fef2f2;
      }

      .severity-medium {
        background-color: #fffbeb;
      }

      .severity-low {
        background-color: #f0fdf4;
      }

      .category-badge, .severity-badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 500;
      }

      .category-badge {
        background: #e0f2fe;
        color: #0369a1;
      }

      .severity-badge.severity-high {
        background: #fee2e2;
        color: var(--high-risk-color);
      }

      .severity-badge.severity-medium {
        background: #fef3c7;
        color: var(--medium-risk-color);
      }

      .severity-badge.severity-low {
        background: #dcfce7;
        color: var(--low-risk-color);
      }

      .detail-btn {
        padding: 6px 12px;
        border: none;
        background: var(--primary-color);
        color: white;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
      }

      .detail-btn:hover {
        opacity: 0.9;
      }

      .record-list {
        display: grid;
        gap: 15px;
      }

      .record-card {
        background: var(--bg-color);
        padding: 15px;
        border-radius: 6px;
        border-left: 4px solid var(--primary-color);
      }

      .record-card h3 {
        font-size: 16px;
        margin-bottom: 5px;
      }

      .record-meta {
        font-size: 13px;
        color: var(--text-secondary);
      }

      .record-entries {
        font-size: 14px;
        margin-top: 5px;
      }

      .gaps-summary h2 {
        margin-bottom: 20px;
      }

      .stats-row {
        display: flex;
        gap: 15px;
        margin-bottom: 20px;
      }

      .stat-item {
        flex: 1;
        background: var(--card-bg);
        padding: 15px;
        border-radius: 8px;
        text-align: center;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
      }

      .stat-item.high-risk {
        background: #fee2e2;
      }

      .stat-item.medium-risk {
        background: #fef3c7;
      }

      .stat-num {
        display: block;
        font-size: 28px;
        font-weight: 700;
      }

      .stat-lbl {
        font-size: 12px;
        color: var(--text-secondary);
      }

      .no-gaps {
        text-align: center;
        padding: 40px;
      }

      .success-message {
        background: #dcfce7;
        padding: 30px;
        border-radius: 8px;
        color: #166534;
      }

      .success-message p {
        font-size: 18px;
        margin: 5px 0;
      }

      .bed-detail-card {
        background: var(--card-bg);
        padding: 20px;
        border-radius: 8px;
        margin-bottom: 15px;
        box-shadow: 0 1px 3px rgba(0,0,0,0.1);
      }

      .bed-detail-card h2 {
        font-size: 20px;
        margin-bottom: 15px;
        padding-bottom: 10px;
        border-bottom: 2px solid var(--primary-color);
      }

      .detail-section {
        margin-bottom: 15px;
      }

      .detail-section h3 {
        font-size: 14px;
        color: var(--text-secondary);
        margin-bottom: 10px;
      }

      .detail-list {
        list-style: none;
      }

      .detail-list li {
        padding: 8px 0;
        border-bottom: 1px solid var(--border-color);
      }

      .detail-list li:last-child {
        border-bottom: none;
      }

      .detail-table {
        width: 100%;
      }

      .detail-table th, .detail-table td {
        padding: 10px;
        text-align: left;
        border-bottom: 1px solid var(--border-color);
      }

      .detail-table th {
        width: 120px;
        color: var(--text-secondary);
        font-weight: 500;
      }

      .gap-details-modal {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.5);
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .modal-content {
        background: white;
        padding: 30px;
        border-radius: 12px;
        max-width: 600px;
        width: 90%;
        max-height: 80vh;
        overflow-y: auto;
        position: relative;
      }

      .close-btn {
        position: absolute;
        top: 15px;
        right: 20px;
        font-size: 24px;
        cursor: pointer;
        color: var(--text-secondary);
      }

      .close-btn:hover {
        color: var(--text-primary);
      }

      .report-footer {
        text-align: center;
        padding: 20px;
        color: var(--text-secondary);
        font-size: 13px;
      }

      .report-footer p {
        margin: 5px 0;
      }

      .no-data {
        color: var(--text-secondary);
        font-style: italic;
      }

      /* Search and filter styles (from styles.css) */
      .filter-bar {
        display: flex;
        gap: 12px;
        margin-bottom: 15px;
        flex-wrap: wrap;
        align-items: center;
      }

      .search-input {
        flex: 1;
        min-width: 200px;
        padding: 10px 15px;
        border: 1px solid var(--border-color);
        border-radius: 4px;
        font-size: 14px;
      }

      .search-input:focus {
        outline: none;
        border-color: var(--primary-color);
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
      }

      .filter-select {
        padding: 10px 15px;
        border: 1px solid var(--border-color);
        border-radius: 4px;
        font-size: 14px;
        background: white;
        cursor: pointer;
        min-width: 120px;
      }

      .filter-select:focus {
        outline: none;
        border-color: var(--primary-color);
      }

      .filter-count {
        font-size: 12px;
        color: var(--text-secondary);
        margin-left: auto;
      }

      .btn-group {
        display: flex;
        gap: 8px;
        margin-bottom: 15px;
      }

      .action-btn {
        padding: 8px 16px;
        border: none;
        background: var(--primary-color);
        color: white;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
        font-weight: 500;
      }

      .action-btn:hover {
        opacity: 0.9;
      }

      /* Print styles */
      @media print {
        body {
          background: white;
        }

        .report-container {
          max-width: 100%;
          padding: 0;
        }

        .tab-nav, .filter-bar, .detail-btn, .action-btn {
          display: none !important;
        }

        .tab-content {
          display: block !important;
        }

        .report-header {
          background: none !important;
          color: var(--text-primary);
          border: 1px solid var(--border-color);
        }
      }

      /* Responsive */
      @media (max-width: 768px) {
        .report-container {
          padding: 10px;
        }

        .stats-grid {
          grid-template-columns: repeat(2, 1fr);
        }

        .stats-row {
          flex-direction: column;
        }

        .filter-bar {
          flex-direction: column;
        }

        .search-input, .filter-select {
          width: 100%;
        }
      }
    `;

    return externalCSS + inlineCSS;
  }

  /**
   * 注入JavaScript交互
   */
  injectJS(): string {
    return `
      document.addEventListener('DOMContentLoaded', function() {
        // Tab navigation
        const tabBtns = document.querySelectorAll('.tab-btn');
        const tabContents = document.querySelectorAll('.tab-content');

        tabBtns.forEach(function(btn) {
          btn.addEventListener('click', function() {
            const tabName = this.getAttribute('data-tab');

            tabBtns.forEach(function(b) { b.classList.remove('active'); });
            tabContents.forEach(function(c) { c.classList.remove('active'); });

            this.classList.add('active');
            document.getElementById(tabName + '-section').classList.add('active');
          });
        });

        // Gap detail modal
        const detailBtns = document.querySelectorAll('.detail-btn');
        const modal = document.getElementById('gap-modal');
        const modalContent = document.getElementById('gap-detail-content');
        const closeBtn = document.querySelector('.close-btn');

        detailBtns.forEach(function(btn) {
          btn.addEventListener('click', function() {
            const gapId = this.getAttribute('data-gap-id');
            // In real implementation, fetch gap detail here
            modalContent.innerHTML = '<p>缺口 ' + gapId + ' 详情加载中...</p>';
            modal.style.display = 'flex';
          });
        });

        if (closeBtn) {
          closeBtn.addEventListener('click', function() {
            modal.style.display = 'none';
          });
        }

        if (modal) {
          modal.addEventListener('click', function(e) {
            if (e.target === modal) {
              modal.style.display = 'none';
            }
          });
        }
      });
    `;
  }
}

export default HTMLReportGenerator;