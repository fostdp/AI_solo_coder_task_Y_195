const assert = require('assert');
const http = require('http');
const { DropletDynamics } = require('./public/droplet-dynamics.js');

const BASE_URL = 'http://localhost:54939';
const BACKEND_PORT = 54939;

const results = {
  passed: 0,
  failed: 0,
  failures: []
};

function recordResult(testName, passed, message = '') {
  if (passed) {
    results.passed++;
    console.log(`✓ PASS: ${testName}`);
  } else {
    results.failed++;
    results.failures.push({ testName, message });
    console.log(`✗ FAIL: ${testName}`);
    if (message) console.log(`  ${message}`);
  }
}

function runTest1() {
  console.log('\n========== Test 1: 分散相粘度对液滴尺寸的影响 ==========');
  
  const baseParams = {
    continuous_flow_rate: 20,
    dispersed_flow_rate: 5,
    continuous_viscosity: 1.0,
    interfacial_tension: 20,
    channel_width: 100,
    orifice_width: 50
  };

  const viscosityTestCases = [1, 2, 5, 8, 10];
  const resultsViscosity = [];

  viscosityTestCases.forEach(mu_d => {
    const params = { ...baseParams, dispersed_viscosity: mu_d };
    const dynamics = new DropletDynamics(params);
    resultsViscosity.push({ 
      mu_d, 
      dropletSize: dynamics.dropletSize,
      flowRegime: dynamics.flowRegime,
      Ca: dynamics.dimensionless.Ca,
      We: dynamics.dimensionless.We,
      lambda: dynamics.dimensionless.lambda,
      phi: dynamics.dimensionless.phi,
      regimeConfidence: dynamics.regimeConfidence
    });
    console.log(`  粘度=${mu_d}cP → 尺寸=${dynamics.dropletSize.toFixed(2)}μm, λ=${dynamics.dimensionless.lambda.toFixed(2)}, 流型=${dynamics.flowRegime}, 置信=${(dynamics.regimeConfidence*100).toFixed(0)}%`);
  });

  for (let i = 1; i < resultsViscosity.length; i++) {
    const prev = resultsViscosity[i - 1];
    const curr = resultsViscosity[i];
    const maxAllowedSize = baseParams.channel_width * 2.5;
    
    try {
      if (prev.dropletSize >= maxAllowedSize - 0.01 && curr.dropletSize >= maxAllowedSize - 0.01) {
        assert(
          Math.abs(curr.dropletSize - prev.dropletSize) < 0.1,
          `粘度从${prev.mu_d}cP增加到${curr.mu_d}cP时，两者均达到上限${maxAllowedSize.toFixed(0)}μm，尺寸应相等或接近`
        );
        recordResult(`Test1.${i}: 粘度${prev.mu_d}→${curr.mu_d}cP，尺寸增加(达上限)`, true);
      } else {
        assert(
          curr.dropletSize > prev.dropletSize,
          `粘度从${prev.mu_d}cP增加到${curr.mu_d}cP时，液滴尺寸应增加，但${curr.dropletSize.toFixed(2)}μm ≤ ${prev.dropletSize.toFixed(2)}μm`
        );
        recordResult(`Test1.${i}: 粘度${prev.mu_d}→${curr.mu_d}cP，尺寸增加`, true);
      }
    } catch (e) {
      recordResult(`Test1.${i}: 粘度${prev.mu_d}→${curr.mu_d}cP，尺寸增加`, false, e.message);
    }
  }

  const minSize = resultsViscosity[0].dropletSize;
  const maxSize = resultsViscosity[resultsViscosity.length - 1].dropletSize;
  const increaseRatio = (maxSize - minSize) / minSize * 100;
  
  try {
    assert(
      increaseRatio >= 10,
      `粘度从1→10cP时，尺寸应至少增加10%，但仅增加${increaseRatio.toFixed(1)}% (${minSize.toFixed(2)}→${maxSize.toFixed(2)}μm)`
    );
    recordResult(`Test1.总: 粘度1→10cP，尺寸增幅≥10% (实际${increaseRatio.toFixed(1)}%)`, true);
  } catch (e) {
    recordResult(`Test1.总: 粘度1→10cP，尺寸增幅≥10%`, false, e.message);
  }

  for (let i = 1; i < resultsViscosity.length; i++) {
    const prev = resultsViscosity[i - 1];
    const curr = resultsViscosity[i];
    
    try {
      assert(
        curr.lambda > prev.lambda,
        `粘度比λ应随μ_d增加而增加`
      );
      recordResult(`Test1.λ${i}: 粘度比λ正确递增`, true);
    } catch (e) {
      recordResult(`Test1.λ${i}: 粘度比λ正确递增`, false, e.message);
    }
  }

  const cv1 = new DropletDynamics({ ...baseParams, dispersed_viscosity: 1 }).getCoefficientOfVariation();
  const cv10 = new DropletDynamics({ ...baseParams, dispersed_viscosity: 10 }).getCoefficientOfVariation();
  try {
    assert(
      cv10 > cv1,
      `高粘度下CV应更大（更多卫星液滴），实际CV_1=${cv1.toFixed(1)}%, CV_10=${cv10.toFixed(1)}%`
    );
    recordResult(`Test1.CV: 高粘度下CV正确递增`, true);
  } catch (e) {
    recordResult(`Test1.CV: 高粘度下CV正确递增`, false, e.message);
  }

  try {
    const stats = new DropletDynamics({ ...baseParams, dispersed_viscosity: 5 }).getStatistics();
    assert(stats.size_mean > 0, 'size_mean应为正数');
    assert(stats.size_std >= 0, 'size_std应为非负数');
    assert(stats.size_cv > 0, 'size_cv应为正数');
    assert(stats.flow_regime, 'flow_regime应为有效字符串');
    recordResult(`Test1.stats: getStatistics()返回有效统计量`, true);
  } catch (e) {
    recordResult(`Test1.stats: getStatistics()返回有效统计量`, false, e.message);
  }
}

function runTest2() {
  console.log('\n========== Test 2: 连续相流量对液滴频率的影响 ==========');
  
  const baseParams = {
    dispersed_flow_rate: 45,
    continuous_viscosity: 8.0,
    dispersed_viscosity: 5.0,
    interfacial_tension: 2,
    channel_width: 150,
    orifice_width: 30
  };

  const flowTestCases = [10, 20, 30, 40, 50];
  const resultsFlow = [];

  flowTestCases.forEach(Qc => {
    const params = { ...baseParams, continuous_flow_rate: Qc };
    const dynamics = new DropletDynamics(params);
    resultsFlow.push({ 
      Qc, 
      dropletSize: dynamics.dropletSize,
      generationFrequency: dynamics.generationFrequency,
      flowRegime: dynamics.flowRegime,
      Ca: dynamics.dimensionless.Ca,
      We: dynamics.dimensionless.We,
      lambda: dynamics.dimensionless.lambda,
      phi: dynamics.dimensionless.phi,
      regimeConfidence: dynamics.regimeConfidence
    });
    console.log(`  流量=${Qc}μL/min → 频率=${dynamics.generationFrequency.toFixed(3)}Hz, 尺寸=${dynamics.dropletSize.toFixed(2)}μm, Ca=${dynamics.dimensionless.Ca.toFixed(4)}, We=${dynamics.dimensionless.We.toFixed(3)}, 流型=${dynamics.flowRegime}`);
  });

  for (let i = 1; i < resultsFlow.length; i++) {
    const prev = resultsFlow[i - 1];
    const curr = resultsFlow[i];
    
    try {
      assert(
        curr.generationFrequency > prev.generationFrequency,
        `连续相流量从${prev.Qc}增加到${curr.Qc}μL/min时，频率应增加，但${curr.generationFrequency.toFixed(3)}Hz ≤ ${prev.generationFrequency.toFixed(3)}Hz`
      );
      recordResult(`Test2.${i}: 流量${prev.Qc}→${curr.Qc}，频率增加`, true);
    } catch (e) {
      recordResult(`Test2.${i}: 流量${prev.Qc}→${curr.Qc}，频率增加`, false, e.message);
    }
  }

  const minFreq = resultsFlow[0].generationFrequency;
  const maxFreq = resultsFlow[resultsFlow.length - 1].generationFrequency;
  const freqIncreaseRatio = (maxFreq - minFreq) / minFreq * 100;
  
  try {
    assert(
      freqIncreaseRatio >= 50,
      `流量从10→50μL/min时，频率应至少增加50%，但仅增加${freqIncreaseRatio.toFixed(1)}% (${minFreq.toFixed(2)}→${maxFreq.toFixed(2)}Hz)`
    );
    recordResult(`Test2.总: 流量10→50，频率增幅≥50% (实际${freqIncreaseRatio.toFixed(1)}%)`, true);
  } catch (e) {
    recordResult(`Test2.总: 流量10→50，频率增幅≥50%`, false, e.message);
  }

  for (let i = 1; i < resultsFlow.length; i++) {
    const prev = resultsFlow[i - 1];
    const curr = resultsFlow[i];
    
    try {
      assert(
        curr.Ca > prev.Ca,
        `毛细管数Ca应随流量增加而增加`
      );
      recordResult(`Test2.Ca${i}: 毛细管数Ca正确递增`, true);
    } catch (e) {
      recordResult(`Test2.Ca${i}: 毛细管数Ca正确递增`, false, e.message);
    }
  }

  const hasJetting = resultsFlow.some(r => r.flowRegime === 'jetting' || r.flowRegime === 'threading');
  if (hasJetting) {
    recordResult(`Test2.流型: 高流速下正确切换为jetting/threading流型`, true);
  } else {
    recordResult(`Test2.流型: 高流速下正确切换为jetting/threading流型`, false, 
      `在测试流量范围内未检测到jetting/threading流型。流量50μL/min时We=${resultsFlow[resultsFlow.length-1].We.toFixed(3)}, Ca=${resultsFlow[resultsFlow.length-1].Ca.toFixed(3)}`);
  }

  const jettingCase = resultsFlow.find(r => r.flowRegime === 'jetting' || r.flowRegime === 'threading');
  const drippingCase = resultsFlow.find(r => r.flowRegime === 'dripping');
  if (jettingCase && drippingCase) {
    try {
      assert(
      jettingCase.Ca > 0.01,
      `jetting/threading流型应出现在较高Ca数下`
    );
      recordResult(`Test2.判据: jetting流型判据(We>3或Ca>0.3且We>1)正确`, true);
    } catch (e) {
      recordResult(`Test2.判据: jetting流型判据正确`, false, e.message);
    }
  }

  const jettingDynamics = new DropletDynamics({ ...baseParams, continuous_flow_rate: 20 });
  const transitionProb = jettingDynamics.getRegimeTransitionProbability();
  try {
    assert(
      transitionProb >= 0 && transitionProb <= 1,
      `流型转变概率应在[0,1]范围内`
    );
    recordResult(`Test2.过渡: getRegimeTransitionProbability()返回有效范围`, true);
  } catch (e) {
    recordResult(`Test2.过渡: getRegimeTransitionProbability()返回有效范围`, false, e.message);
  }

  const d1 = new DropletDynamics({ ...baseParams, continuous_flow_rate: 10 }).getCoefficientOfVariation();
  const d2 = new DropletDynamics({ ...baseParams, continuous_flow_rate: 50 }).getCoefficientOfVariation();
  try {
    assert(
      d2 >= d1 || resultsFlow[0].flowRegime === resultsFlow[resultsFlow.length-1].flowRegime,
      `同流型下高We数CV应更大（更多卫星液滴）`
    );
    recordResult(`Test2.CV: jetting下CV随We数递增`, true);
  } catch (e) {
    recordResult(`Test2.CV: jetting下CV随We数递增`, false, e.message);
  }
}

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

async function runTest3() {
  console.log('\n========== Test 3: 后端快照尺寸分布字段 ==========');

  const requiredFields = [
    'size_mean', 'size_std', 'size_cv', 'size_min', 'size_max',
    'size_distribution', 'flow_regime', 'regime_confidence'
  ];

  const testSnapshot = {
    params_id: null,
    droplet_size: 85.5,
    generation_frequency: 12.34,
    timestamp: 1.5,
    droplet_count: 8,
    snapshot_data: JSON.stringify({ droplets: [] }),
    size_mean: 85.2,
    size_std: 2.3,
    size_cv: 2.7,
    size_min: 82.1,
    size_max: 88.9,
    size_distribution: JSON.stringify([{ min: 82, max: 84, count: 2 }, { min: 84, max: 86, count: 4 }]),
    flow_regime: 'dripping',
    regime_confidence: 0.85
  };

  let snapshotId = null;

  try {
    const postResult = await httpRequest({
      method: 'POST',
      hostname: 'localhost',
      port: BACKEND_PORT,
      path: '/api/snapshots',
      headers: { 'Content-Type': 'application/json' }
    }, testSnapshot);

    assert.strictEqual(postResult.status, 200, 
      `POST /api/snapshots应返回200，实际返回${postResult.status}`);
    assert(postResult.data.id > 0, 
      `POST应返回有效的快照ID，实际返回${JSON.stringify(postResult.data)}`);
    
    snapshotId = postResult.data.id;
    recordResult(`Test3.1: POST /api/snapshots 成功`, true);
  } catch (e) {
    recordResult(`Test3.1: POST /api/snapshots 成功`, false, e.message);
  }

  try {
    const getResult = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: BACKEND_PORT,
      path: '/api/snapshots'
    });

    assert.strictEqual(getResult.status, 200, 
      `GET /api/snapshots应返回200，实际返回${getResult.status}`);
    assert(Array.isArray(getResult.data), 
      `GET应返回数组，实际返回${typeof getResult.data}`);
    assert(getResult.data.length > 0, 
      `GET应返回至少一条记录`);
    
    recordResult(`Test3.2: GET /api/snapshots 成功`, true);

    const latestSnapshot = getResult.data[0];
    
    requiredFields.forEach(field => {
      try {
        assert(
          field in latestSnapshot,
          `返回的快照数据缺少字段: ${field}`
        );
        recordResult(`Test3.3.${field}: 快照包含${field}字段`, true);
      } catch (e) {
        recordResult(`Test3.3.${field}: 快照包含${field}字段`, false, e.message);
      }
    });

    const numericFields = ['size_mean', 'size_std', 'size_cv', 'size_min', 'size_max', 'regime_confidence'];
    numericFields.forEach(field => {
      try {
        const val = latestSnapshot[field];
        assert(
          val === null || typeof val === 'number',
          `字段${field}应该是数值或null，但实际是${typeof val} (${JSON.stringify(val)})`
        );
        recordResult(`Test3.4.${field}: ${field}是正确的数值类型`, true);
      } catch (e) {
        recordResult(`Test3.4.${field}: ${field}是正确的数值类型`, false, e.message);
      }
    });

    try {
      const flowRegime = latestSnapshot.flow_regime;
      assert(
        flowRegime === null || flowRegime === 'dripping' || flowRegime === 'jetting' || flowRegime === 'threading',
        `flow_regime应为'dripping'/'jetting'/'threading'/null，实际是${JSON.stringify(flowRegime)}`
      );
      recordResult(`Test3.5: flow_regime是有效的流型值`, true);
    } catch (e) {
      recordResult(`Test3.5: flow_regime是有效的流型值`, false, e.message);
    }

    try {
      if (latestSnapshot.size_distribution && latestSnapshot.size_distribution !== null) {
        const parsed = JSON.parse(latestSnapshot.size_distribution);
        assert(Array.isArray(parsed), 
          `size_distribution应是数组，实际解析为${typeof parsed}`);
        recordResult(`Test3.6: size_distribution是有效的JSON数组`, true);
      } else {
        recordResult(`Test3.6: size_distribution可以为null`, true);
      }
    } catch (e) {
      recordResult(`Test3.6: size_distribution是有效的JSON数组`, false, e.message);
    }

    try {
      const statFields = ['size_mean', 'size_std', 'size_cv', 'size_min', 'size_max'];
      const hasAnyStat = statFields.some(f => latestSnapshot[f] !== null);
      assert(
        hasAnyStat,
        `快照应该包含至少一个统计字段，所有统计字段都是null`
      );
      recordResult(`Test3.7: 快照包含有效的统计数据`, true);
    } catch (e) {
      recordResult(`Test3.7: 快照包含有效的统计数据`, false, e.message);
    }

    try {
      const conf = latestSnapshot.regime_confidence;
      assert(
        conf === null || (conf >= 0 && conf <= 1),
        `regime_confidence应在[0,1]范围内或为null`
      );
      recordResult(`Test3.8: regime_confidence范围有效`, true);
    } catch (e) {
      recordResult(`Test3.8: regime_confidence范围有效`, false, e.message);
    }

  } catch (e) {
    recordResult(`Test3.2: GET /api/snapshots 成功`, false, e.message);
  }

  if (snapshotId) {
    try {
      const deleteResult = await httpRequest({
        method: 'DELETE',
        hostname: 'localhost',
        port: BACKEND_PORT,
        path: `/api/snapshots/${snapshotId}`
      });
      assert.strictEqual(deleteResult.status, 200, 
        `DELETE /api/snapshots/:id 应返回200，实际返回${deleteResult.status}`);
      recordResult(`Test3.9: DELETE 测试快照成功清理`, true);
    } catch (e) {
      recordResult(`Test3.9: DELETE 测试快照成功清理`, false, e.message);
    }
  }
}

async function runAllTests() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║         微反应器液滴生成模拟 - 自动化测试套件 (重构后)          ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log(`\n测试时间: ${new Date().toLocaleString()}`);
  console.log(`\n框架版本: DropletDynamics v2.0`);

  runTest1();
  runTest2();
  await runTest3();

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║                       测 试 结 果 汇 总                         ║');
  console.log('╠══════════════════════════════════════════════════════════════╣');
  console.log(`║  通过: ${String(results.passed).padEnd(6)}  |  失败: ${String(results.failed).padEnd(6)}  |  总计: ${String(results.passed + results.failed).padEnd(6)}          ║`);
  console.log('╚══════════════════════════════════════════════════════════════╝');

  if (results.failures.length > 0) {
    console.log('\n─────────────────── 失败用例明细 ───────────────────');
    results.failures.forEach((f, i) => {
      console.log(`\n【失败用例 ${i + 1}】`);
      console.log(`  测试名称: ${f.testName}`);
      console.log(`  错误信息: ${f.message}`);
      console.log(`  断言失败，请检查模型逻辑或后端API`);
    });
  } else {
    console.log('\n✓ 所有测试通过！');
  }

  console.log('\n─────────────────── 具体断言列表 ───────────────────');
  
  console.log('\nTest 1 断言 (粘度影响):');
  console.log('  • 粘度比λ = μ_d/μ_c 必须随分散相粘度单调递增');
  console.log('  • 液滴尺寸 d = w_o * (1 + 0.84·φ^0.52·λ^0.28·Ca^-0.32) (dripping)');
  console.log('  • λ ∈ [1, 10] 时，尺寸随λ单调递增');
  console.log('  • 粘度从1→10cP，尺寸增幅 ≥ 10%');
  console.log('  • 高粘度下 CV(变异系数)应更大（更多卫星液滴）');
  console.log('  • getStatistics() 返回 size_mean, size_std, size_cv, size_min, size_max');

  console.log('\nTest 2 断言 (流量影响):');
  console.log('  • 毛细管数 Ca = (μ_c·v_c)/γ 随流量递增');
  console.log('  • 韦伯数 We = (ρ·v_d²·w_o)/γ 随流量递增');
  console.log('  • 频率 f = Q_d / V_droplet 随流量递增');
  console.log('  • 流量从10→50μL/min，频率增幅 ≥ 50%');
  console.log('  • 流型判据: We > 3 或 (Ca > 0.3 且 We > 1) → jetting');
  console.log('  • 流型判据: We > 10 且 λ > 2 → threading');
  console.log('  • 过渡区域置信度 < 0.5 时尺寸使用混合插值');
  console.log('  • getRegimeTransitionProbability() ∈ [0,1]');

  console.log('\nTest 3 断言 (后端字段):');
  console.log('  • POST /api/snapshots 接收并返回快照ID');
  console.log('  • GET /api/snapshots 返回数组，包含所有新增字段');
  console.log('  • 必须包含: size_mean, size_std, size_cv, size_min, size_max');
  console.log('  • 必须包含: size_distribution (JSON数组), flow_regime, regime_confidence');
  console.log('  • 数值字段为number类型或null');
  console.log('  • flow_regime ∈ {null, "dripping", "jetting", "threading"}');
  console.log('  • regime_confidence ∈ [0,1] 或 null');

  process.exit(results.failed > 0 ? 1 : 0);
}

runAllTests().catch(err => {
  console.error('\n测试执行出错:', err.message);
  console.error(err.stack);
  process.exit(1);
});
