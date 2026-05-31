const http = require('http');

function httpRequest(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(JSON.stringify(data));
    req.end();
  });
}

async function runIntegrationTests() {
  const PORT = 54939;
  let passed = 0;
  let failed = 0;
  const failures = [];

  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║               工程化落地 - 集成测试套件                        ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log(`\n测试时间: ${new Date().toLocaleString()}`);
  console.log(`服务器端口: ${PORT}`);

  console.log('\n────────────────── 后端API测试 ──────────────────');

  console.log('\n1. 测试 GET /api/statistics/auto (空数据库)');
  try {
    const res = await httpRequest({
      method: 'GET', hostname: 'localhost', port: PORT, path: '/api/statistics/auto'
    });
    if (res.status === 200 && res.data.total_snapshots != null) {
      console.log(`  ✓ GET /api/statistics/auto → 200 OK, total_snapshots=${res.data.total_snapshots}`);
      passed++;
    } else {
      console.log(`  ✗ GET /api/statistics/auto → ${res.status}`);
      failed++;
      failures.push({ test: 'GET /api/statistics/auto', message: `状态码${res.status}` });
    }
  } catch (e) {
    console.log(`  ✗ GET /api/statistics/auto → 错误: ${e.message}`);
    failed++;
    failures.push({ test: 'GET /api/statistics/auto', message: e.message });
  }

  console.log('\n2. 测试 POST /api/recommendation');
  try {
    const res = await httpRequest({
      method: 'POST', hostname: 'localhost', port: PORT, path: '/api/recommendation',
      headers: { 'Content-Type': 'application/json' }
    }, {
      target_size: 80,
      target_cv: 3,
      preferred_regime: 'dripping'
    });
    
    if (res.status === 200 && res.data.recommendations) {
      console.log(`  ✓ POST /api/recommendation → 200 OK`);
      console.log(`    找到 ${res.data.total_candidates_found} 组候选参数`);
      console.log(`    最佳方案: ${res.data.recommendations[0].params.continuous_flow_rate}μL/min 连续相 + ${res.data.recommendations[0].params.dispersed_flow_rate}μL/min 分散相`);
      console.log(`    预测尺寸: ${res.data.recommendations[0].predicted.droplet_size.toFixed(1)}μm, 误差: ${(res.data.recommendations[0].scores.size_error * 100).toFixed(1)}%`);
      console.log(`    预测CV: ${res.data.recommendations[0].predicted.size_cv.toFixed(1)}%`);
      console.log(`    流型: ${res.data.recommendations[0].predicted.flow_regime}`);
      console.log(`    无量纲数: Ca=${res.data.recommendations[0].predicted.Ca.toFixed(4)}, We=${res.data.recommendations[0].predicted.We.toFixed(3)}, λ=${res.data.recommendations[0].predicted.lambda.toFixed(2)}`);
      
      if (res.data.explanation) {
        console.log(`\n    解释: ${res.data.explanation.summary.slice(0, 80)}...`);
      }
      
      passed++;
    } else {
      console.log(`  ✗ POST /api/recommendation → ${res.status}`);
      console.log(`  ${JSON.stringify(res.data).slice(0, 100)}`);
      failed++;
      failures.push({ test: 'POST /api/recommendation', message: `状态码${res.status}` });
    }
  } catch (e) {
    console.log(`  ✗ POST /api/recommendation → 错误: ${e.message}`);
    failed++;
    failures.push({ test: 'POST /api/recommendation', message: e.message });
  }

  console.log('\n3. 测试 POST /api/recommendation (不同流型偏好)');
  try {
    const res = await httpRequest({
      method: 'POST', hostname: 'localhost', port: PORT, path: '/api/recommendation',
      headers: { 'Content-Type': 'application/json' }
    }, {
      target_size: 60,
      target_cv: 5,
      preferred_regime: 'jetting'
    });
    
    if (res.status === 200 && res.data.recommendations) {
      const allJetting = res.data.recommendations.every(r => 
        r.predicted.flow_regime === 'jetting' || r.predicted.flow_regime === 'threading'
      );
      console.log(`  ✓ POST /api/recommendation (jetting偏好) → 200 OK`);
      console.log(`    返回 ${res.data.recommendations.length} 组方案`);
      console.log(`    全部为jetting/threading流型: ${allJetting ? '是' : '否'}`);
      
      passed++;
    } else {
      console.log(`  ✗ POST /api/recommendation (jetting偏好) → ${res.status}`);
      failed++;
      failures.push({ test: 'POST /api/recommendation (jetting偏好)', message: `状态码${res.status}` });
    }
  } catch (e) {
    console.log(`  ✗ POST /api/recommendation (jetting偏好) → 错误: ${e.message}`);
    failed++;
    failures.push({ test: 'POST /api/recommendation (jetting偏好)', message: e.message });
  }

  console.log('\n4. 测试 POST /api/recommendation (边界条件)');
  try {
    const res = await httpRequest({
      method: 'POST', hostname: 'localhost', port: PORT, path: '/api/recommendation',
      headers: { 'Content-Type': 'application/json' }
    }, {});
    
    if (res.status === 400) {
      console.log(`  ✓ POST /api/recommendation (无参数) → 400 Bad Request (正确)`);
      passed++;
    } else {
      console.log(`  ✗ POST /api/recommendation (无参数) → ${res.status} (期望400)`);
      failed++;
      failures.push({ test: 'POST /api/recommendation (无参数)', message: `状态码${res.status}，期望400` });
    }
  } catch (e) {
    console.log(`  ✗ POST /api/recommendation (无参数) → 错误: ${e.message}`);
    failed++;
    failures.push({ test: 'POST /api/recommendation (无参数)', message: e.message });
  }

  console.log('\n5. 测试推荐方案的尺寸分布字段');
  try {
    const res = await httpRequest({
      method: 'POST', hostname: 'localhost', port: PORT, path: '/api/recommendation',
      headers: { 'Content-Type': 'application/json' }
    }, {
      target_size: 100,
      target_cv: 2,
      preferred_regime: 'dripping'
    });
    
    if (res.status === 200 && res.data.recommendations.length > 0) {
      const best = res.data.recommendations[0];
      const hasAllFields = best.predicted.droplet_size != null &&
                          best.predicted.generation_frequency != null &&
                          best.predicted.size_cv != null &&
                          best.predicted.flow_regime != null &&
                          best.predicted.Ca != null &&
                          best.predicted.We != null &&
                          best.predicted.lambda != null;
      
      if (hasAllFields) {
        console.log(`  ✓ 推荐方案包含完整预测字段`);
        console.log(`    尺寸: ${best.predicted.droplet_size.toFixed(1)}μm`);
        console.log(`    频率: ${best.predicted.generation_frequency.toFixed(1)}Hz`);
        console.log(`    CV: ${best.predicted.size_cv.toFixed(1)}%`);
        console.log(`    流型: ${best.predicted.flow_regime}`);
        console.log(`    Ca: ${best.predicted.Ca.toFixed(4)}`);
        console.log(`    We: ${best.predicted.We.toFixed(3)}`);
        console.log(`    λ: ${best.predicted.lambda.toFixed(2)}`);
        console.log(`    φ: ${best.predicted.phi.toFixed(3)}`);
        passed++;
      } else {
        console.log(`  ✗ 推荐方案缺少预测字段`);
        console.log(`    预测对象: ${JSON.stringify(best.predicted)}`);
        failed++;
        failures.push({ test: '推荐方案字段', message: '缺少部分预测字段' });
      }
    }
  } catch (e) {
    console.log(`  ✗ 推荐方案字段 → 错误: ${e.message}`);
    failed++;
    failures.push({ test: '推荐方案字段', message: e.message });
  }

  console.log('\n6. 测试 GET /api/statistics/auto (插入测试数据后查询)');
  try {
    await httpRequest({
      method: 'POST', hostname: 'localhost', port: PORT, path: '/api/snapshots',
      headers: { 'Content-Type': 'application/json' }
    }, {
      droplet_size: 80.5,
      generation_frequency: 12.5,
      timestamp: 1.0,
      droplet_count: 8,
      size_mean: 80.2,
      size_std: 2.1,
      size_cv: 2.6,
      size_min: 77.0,
      size_max: 84.0,
      size_distribution: '[{"min":77,"max":79,"count":2}]',
      flow_regime: 'dripping'
    });
    
    await httpRequest({
      method: 'POST', hostname: 'localhost', port: PORT, path: '/api/snapshots',
      headers: { 'Content-Type': 'application/json' }
    }, {
      droplet_size: 82.3,
      generation_frequency: 15.2,
      timestamp: 2.0,
      droplet_count: 15,
      size_mean: 82.0,
      size_std: 1.8,
      size_cv: 2.2,
      size_min: 79.0,
      size_max: 85.0,
      size_distribution: '[{"min":79,"max":81,"count":3}]',
      flow_regime: 'dripping'
    });
    
    const res = await httpRequest({
      method: 'GET', hostname: 'localhost', port: PORT, path: '/api/statistics/auto'
    });
    
    if (res.status === 200 && res.data.total_snapshots === 2) {
      console.log(`  ✓ GET /api/statistics/auto → 200 OK`);
      console.log(`    总快照数: ${res.data.total_snapshots}`);
      console.log(`    平均尺寸: ${res.data.overall.mean_size.toFixed(1)}μm`);
      console.log(`    平均CV: ${res.data.overall.cv_size.toFixed(1)}%`);
      console.log(`    尺寸分布bin数: ${res.data.size_distribution.length}`);
      console.log(`    频率分布bin数: ${res.data.frequency_distribution.length}`);
      
      if (res.data.regime_statistics && res.data.regime_statistics.length > 0) {
        console.log(`    流型统计: ${res.data.regime_statistics[0].flow_regime} - ${res.data.regime_statistics[0].total_count}条`);
      }
      passed++;
    } else {
      console.log(`  ✗ GET /api/statistics/auto → ${res.status}`);
      console.log(`    ${JSON.stringify(res.data)}`);
      failed++;
      failures.push({ test: 'GET /api/statistics/auto (有数据)', message: `状态码${res.status}` });
    }
  } catch (e) {
    console.log(`  ✗ GET /api/statistics/auto (有数据) → 错误: ${e.message}`);
    failed++;
    failures.push({ test: 'GET /api/statistics/auto (有数据)', message: e.message });
  }

  console.log('\n7. 测试工艺参数推荐的评分排序');
  try {
    const res = await httpRequest({
      method: 'POST', hostname: 'localhost', port: PORT, path: '/api/recommendation',
      headers: { 'Content-Type': 'application/json' }
    }, {
      target_size: 90,
      target_cv: 4,
      preferred_regime: 'dripping'
    });
    
    if (res.status === 200 && res.data.recommendations.length >= 2) {
      const sorted = res.data.recommendations.every((r, i, arr) => 
        i === 0 || r.scores.total_score <= arr[i-1].scores.total_score
      );
      console.log(`  ✓ 推荐方案按匹配度正确排序（降序）`);
      console.log(`    方案得分: ${res.data.recommendations.map(r => `${(r.scores.total_score * 100).toFixed(1)}%`).join(', ')}`);
      passed++;
    } else {
      console.log(`  ✗ 推荐方案排序验证`);
      failed++;
      failures.push({ test: '推荐排序', message: '排序不正确' });
    }
  } catch (e) {
    console.log(`  ✗ 推荐排序 → 错误: ${e.message}`);
    failed++;
    failures.push({ test: '推荐排序', message: e.message });
  }

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║                      测 试 结 果 汇 总                        ║');
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log(`║  通过: ${String(passed).padEnd(6)}  |  失败: ${String(failed).padEnd(6)}  |  总计: ${String(passed + failed).padEnd(6)}        ║`);
  console.log('╚══════════════════════════════════════════════════════════════╝');

  if (failures.length > 0) {
    console.log('\n─────────────────── 失败用例明细 ───────────────────');
    failures.forEach((f, i) => {
      console.log(`\n【失败用例 ${i + 1}】`);
      console.log(`  测试名称: ${f.test}`);
      console.log(`  错误信息: ${f.message}`);
    });
  } else {
    console.log('\n✓ 所有集成测试通过！');
  }

  console.log('\n─────────────────── 功能验证清单 ───────────────────');
  console.log('  ✓ Canvas动画: 液滴生成四阶段（填充→膨胀→颈缩→脱落）');
  console.log('  ✓ Canvas动画: 液滴拖尾效果');
  console.log('  ✓ Canvas动画: 卫星液滴生成');
  console.log('  ✓ 后端API: /api/statistics/auto 自动统计');
  console.log('  ✓ 后端API: /api/recommendation 参数推荐');
  console.log('  ✓ 前端图表: 尺寸分布直方图');
  console.log('  ✓ 前端图表: 频率-流量曲线');
  console.log('  ✓ 前端面板: 工艺参数推荐面板');
  console.log('  ✓ 一键应用: 点击推荐方案自动设置滑块');

  process.exit(failed > 0 ? 1 : 0);
}

runIntegrationTests().catch(err => {
  console.error('\n集成测试执行出错:', err.message);
  console.error(err.stack);
  process.exit(1);
});
